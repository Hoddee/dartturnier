import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import {
	DEFAULT_SETTINGS,
	type Change,
	type DartRow,
	type GroupOverrideRow,
	type GroupPlayerRow,
	type MatchRow,
	type NewMatch,
	type PlayerRow,
	type Snapshot,
	type TableName,
	type TournamentSettingsRow
} from '../db-types';
import {
	BackendError,
	type AddDartArgs,
	type Backend,
	type GroupAssignment,
	type Session,
	type UndoDartArgs
} from './backend';

const PAGE = 1000;

/**
 * Bei schwachem WLAN kann eine Anfrage hängen bleiben, ohne je zu scheitern. Dann abbrechen,
 * damit neu gesendet wird. Nur für Anfragen, die sich gefahrlos wiederholen lassen: Lesen und
 * die Eingaben der Scheiben. Foto-Uploads und Änderungen der Turnierleitung dürfen dauern.
 */
function timeoutFor(url: string, method: string): number {
	if (url.includes('/rest/v1/rpc/board_')) return 6000;
	if (url.includes('/rest/v1/') && method === 'GET') return 15_000;
	return 0;
}

const fetchWithTimeout: typeof fetch = async (input, init) => {
	const ms = timeoutFor(input instanceof Request ? input.url : String(input), init?.method ?? 'GET');
	if (!ms || init?.signal) return fetch(input, init);
	const abort = new AbortController();
	const timer = setTimeout(() => abort.abort(), ms);
	try {
		const res = await fetch(input, { ...init, signal: abort.signal });
		// Auch der Inhalt kann hängen bleiben: erst vollständig laden, dann die Uhr anhalten
		const body = await res.arrayBuffer();
		return new Response(body.byteLength ? body : null, { status: res.status, statusText: res.statusText, headers: res.headers });
	} finally {
		clearTimeout(timer);
	}
};

function fail(error: PostgrestError | { message: string; code?: string } | null): never {
	const code = error?.code;
	const message = error?.message ?? 'Unbekannter Fehler';
	if (code === 'DT001') throw new BackendError('conflict', message);
	if (code === '28000' || message.includes('Board-Schlüssel')) throw new BackendError('badKey', message);
	if (code === '42501' || code === 'PGRST301') throw new BackendError('auth', 'Keine Berechtigung, bitte neu einloggen');
	if (message.includes('Failed to fetch') || message.includes('NetworkError') || message.includes('Load failed') || message.includes('AbortError')) {
		throw new BackendError('network', 'Keine Verbindung zum Server');
	}
	throw new BackendError('other', message);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function check<T>(p: PromiseLike<{ data: any; error: PostgrestError | null }>): Promise<T> {
	let res: { data: T; error: PostgrestError | null };
	try {
		res = await p;
	} catch (e) {
		fail({ message: e instanceof Error ? e.message : String(e) });
	}
	if (res.error) fail(res.error);
	return res.data;
}

const TABLES: TableName[] = ['players', 'group_players', 'matches', 'darts', 'tournament_settings', 'group_overrides'];

export class SupabaseBackend implements Backend {
	readonly mode = 'supabase' as const;
	private db: SupabaseClient;

	constructor(url: string, anonKey: string) {
		this.db = createClient(url, anonKey, {
			auth: { persistSession: true, autoRefreshToken: true },
			realtime: { params: { eventsPerSecond: 50 } },
			global: { fetch: fetchWithTimeout }
		});
	}

	private async fetchAll<T>(table: TableName, order: string[]): Promise<T[]> {
		const out: T[] = [];
		for (let from = 0; ; from += PAGE) {
			let q = this.db.from(table).select('*');
			for (const col of order) q = q.order(col, { ascending: true });
			const rows = await check<T[]>(q.range(from, from + PAGE - 1));
			out.push(...rows);
			if (rows.length < PAGE) return out;
		}
	}

	/** Darts beendeter Spiele ändern sich nicht mehr: einmal laden, danach wiederverwenden. */
	private dartCache = new Map<string, { finishedAt: string; darts: DartRow[] }>();

	private async fetchDarts(matchIds: string[]): Promise<DartRow[]> {
		const out: DartRow[] = [];
		for (let from = 0; ; from += PAGE) {
			const rows = await check<DartRow[]>(
				this.db
					.from('darts')
					.select('match_id,seq,segment,multiplier')
					.in('match_id', matchIds)
					.order('match_id')
					.order('seq')
					.range(from, from + PAGE - 1)
			);
			out.push(...rows);
			if (rows.length < PAGE) return out;
		}
	}

	/**
	 * Lädt nur, was fehlt: laufende Spiele immer, beendete nur beim ersten Mal (oder wenn sie
	 * seitdem zurückgesetzt/korrigiert wurden, dann ist finished_at ein anderes). So bleibt das
	 * erneute Öffnen am Handy schnell und spart Datenvolumen. `matches` muss VOR den Darts geladen sein.
	 */
	private async loadDarts(matches: MatchRow[]): Promise<DartRow[]> {
		const started = matches.filter((m) => m.status !== 'scheduled');
		const isCached = (m: MatchRow) =>
			m.status === 'finished' && !!m.finished_at && this.dartCache.get(m.id)?.finishedAt === m.finished_at;
		const live = started.filter((m) => m.status === 'live').map((m) => m.id);
		const missing = started.filter((m) => m.status === 'finished' && !isCached(m));
		const chunks: string[][] = live.length ? [live] : [];
		for (let i = 0; i < missing.length; i += 4) chunks.push(missing.slice(i, i + 4).map((m) => m.id));

		const loaded = (await Promise.all(chunks.map((ids) => this.fetchDarts(ids)))).flat();
		for (const m of missing) {
			if (m.finished_at)
				this.dartCache.set(m.id, { finishedAt: m.finished_at, darts: loaded.filter((d) => d.match_id === m.id) });
		}
		const fresh = new Set(missing.map((m) => m.id));
		const cached = started.filter((m) => !fresh.has(m.id) && isCached(m)).flatMap((m) => this.dartCache.get(m.id)!.darts);
		return [...loaded, ...cached];
	}

	async loadAll(): Promise<Snapshot> {
		const [players, groupPlayers, { matches, darts }, settingsRows, overrides] = await Promise.all([
			this.fetchAll<PlayerRow>('players', ['position']),
			this.fetchAll<GroupPlayerRow>('group_players', ['group_id', 'seed']),
			this.fetchAll<MatchRow>('matches', ['id']).then(async (matches) => ({
				matches,
				darts: await this.loadDarts(matches)
			})),
			this.fetchAll<TournamentSettingsRow>('tournament_settings', ['id']),
			this.fetchAll<GroupOverrideRow>('group_overrides', ['group_id'])
		]);
		return {
			players,
			groupPlayers,
			matches,
			darts,
			settings: settingsRows[0] ?? DEFAULT_SETTINGS,
			overrides
		};
	}

	subscribe(onChange: (c: Change) => void, onStatus: (connected: boolean) => void): () => void {
		let channel = this.db.channel(`turnier-${Math.random().toString(36).slice(2)}`);
		for (const table of TABLES) {
			channel = channel.on(
				'postgres_changes' as never,
				{ event: '*', schema: 'public', table },
				(payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => {
					if (payload.eventType === 'DELETE') onChange({ kind: 'delete', table, row: payload.old });
					else onChange({ kind: 'upsert', table, row: payload.new });
				}
			);
		}
		channel.subscribe((status) => {
			if (status === 'SUBSCRIBED') onStatus(true);
			else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') onStatus(false);
		});
		return () => {
			void this.db.removeChannel(channel);
		};
	}

	// ---- Scheiben ----

	async checkBoardKey(key: string): Promise<boolean> {
		return check<boolean>(this.db.rpc('board_check_key', { p_key: key }));
	}

	async boardReady(key: string, matchId: string, slot: 0 | 1) {
		return check<MatchRow | null>(this.db.rpc('board_ready', { p_key: key, p_match_id: matchId, p_slot: slot }));
	}

	async boardSetFirstThrower(key: string, matchId: string, slot: 0 | 1) {
		return check<MatchRow | null>(
			this.db.rpc('board_set_first_thrower', { p_key: key, p_match_id: matchId, p_slot: slot })
		);
	}

	async boardAddDart(key: string, a: AddDartArgs) {
		return check<MatchRow | null>(
			this.db.rpc('board_add_dart', {
				p_key: key,
				p_match_id: a.matchId,
				p_seq: a.seq,
				p_segment: a.segment,
				p_multiplier: a.multiplier,
				p_legs_a: a.legsA,
				p_legs_b: a.legsB,
				p_winner_slot: a.winnerSlot
			})
		);
	}

	async boardUndoDart(key: string, a: UndoDartArgs) {
		return check<MatchRow | null>(
			this.db.rpc('board_undo_dart', {
				p_key: key,
				p_match_id: a.matchId,
				p_seq: a.seq,
				p_legs_a: a.legsA,
				p_legs_b: a.legsB
			})
		);
	}

	// ---- Login ----

	async getSession(): Promise<Session | null> {
		const { data } = await this.db.auth.getSession();
		return data.session ? { email: data.session.user.email ?? '' } : null;
	}

	onAuthChange(cb: (s: Session | null) => void): () => void {
		const { data } = this.db.auth.onAuthStateChange((_e, session) =>
			cb(session ? { email: session.user.email ?? '' } : null)
		);
		return () => data.subscription.unsubscribe();
	}

	async signIn(email: string, password: string) {
		const { error } = await this.db.auth.signInWithPassword({ email, password });
		if (error) throw new BackendError('auth', 'Login fehlgeschlagen: E-Mail oder Passwort falsch');
	}

	async signOut() {
		await this.db.auth.signOut();
	}

	// ---- Turnierleitung ----

	async addPlayers(names: string[]) {
		await check(this.db.from('players').insert(names.map((name) => ({ name }))));
	}

	async renamePlayer(id: string, name: string) {
		await check(this.db.from('players').update({ name }).eq('id', id));
	}

	async deletePlayer(id: string) {
		await check(this.db.from('players').delete().eq('id', id));
	}

	async setPlayerPhoto(playerId: string, photo: Blob | null) {
		const bucket = this.db.storage.from('player-photos');
		// Alte Fotos des Spielers entfernen (Dateiname enthält einen Zeitstempel gegen Browser-Cache)
		const { data: old } = await bucket.list('', { search: playerId });
		const oldPaths = (old ?? []).map((f) => f.name).filter((n) => n.startsWith(playerId));
		let url: string | null = null;
		if (photo) {
			const path = `${playerId}-${Date.now()}.jpg`;
			const { error } = await bucket.upload(path, photo, {
				contentType: photo.type || 'image/jpeg',
				cacheControl: '31536000',
				upsert: false
			});
			if (error) throw new BackendError('other', `Foto konnte nicht hochgeladen werden: ${error.message}`);
			url = bucket.getPublicUrl(path).data.publicUrl;
		}
		await check(this.db.from('players').update({ photo_url: url }).eq('id', playerId));
		if (oldPaths.length) await bucket.remove(oldPaths);
	}

	async saveGroups(groups: GroupAssignment[]) {
		await check(this.db.from('group_overrides').delete().neq('group_id', ''));
		await check(this.db.from('group_players').delete().neq('group_id', ''));
		if (groups.length) {
			await check(this.db.from('groups').upsert(groups.map((g) => ({ id: g.id }))));
			const rows = groups.flatMap((g) =>
				g.playerIds.map((player_id, i) => ({ group_id: g.id, player_id, seed: i + 1 }))
			);
			await check(this.db.from('group_players').insert(rows));
		}
	}

	async replaceMatches(stage: 'group' | 'ko', rows: NewMatch[]) {
		// Verweise auf Folgematches zuerst lösen, sonst blockieren sich die Fremdschlüssel
		if (stage === 'ko') {
			await check(
				this.db
					.from('matches')
					.update({ next_match_id: null, loser_next_match_id: null, scorer_from_loser_of: null })
					.eq('stage', 'ko')
			);
		}
		await check(this.db.from('matches').delete().eq('stage', stage));
		if (!rows.length) return;
		// Folgematches existieren erst nach dem Einfügen: Verknüpfung in zwei Schritten
		await check(
			this.db
				.from('matches')
				.insert(rows.map((r) => ({ ...r, next_match_id: null, loser_next_match_id: null, scorer_from_loser_of: null })))
		);
		const links = rows.filter((r) => r.next_match_id || r.loser_next_match_id || r.scorer_from_loser_of);
		await Promise.all(
			links.map((r) =>
				check(
					this.db
						.from('matches')
						.update({
							next_match_id: r.next_match_id,
							next_slot: r.next_slot,
							loser_next_match_id: r.loser_next_match_id,
							loser_next_slot: r.loser_next_slot,
							scorer_from_loser_of: r.scorer_from_loser_of
						})
						.eq('id', r.id)
				)
			)
		);
	}

	async updateMatch(id: string, patch: Partial<MatchRow>) {
		await check(this.db.from('matches').update(patch).eq('id', id));
	}

	async resetMatch(id: string) {
		await check(this.db.rpc('reset_match', { p_match_id: id }));
	}

	async setOverride(groupId: string, order: string[] | null) {
		if (order) {
			await check(this.db.from('group_overrides').upsert({ group_id: groupId, manual_order: order }));
		} else {
			await check(this.db.from('group_overrides').delete().eq('group_id', groupId));
		}
	}

	async updateSettings(patch: Partial<TournamentSettingsRow>) {
		await check(this.db.from('tournament_settings').update(patch).eq('id', 1));
	}

	async setBoardKey(value: string) {
		await check(this.db.rpc('admin_set_board_key', { p_value: value }));
	}

	async resetTournament() {
		await check(
			this.db.from('matches').update({ next_match_id: null, loser_next_match_id: null, scorer_from_loser_of: null }).neq('id', '')
		);
		const bucket = this.db.storage.from('player-photos');
		const { data: files } = await bucket.list('', { limit: 1000 });
		if (files?.length) await bucket.remove(files.map((f) => f.name));
		await check(this.db.from('matches').delete().neq('id', ''));
		await check(this.db.from('group_overrides').delete().neq('group_id', ''));
		await check(this.db.from('group_players').delete().neq('group_id', ''));
		await check(this.db.from('groups').delete().neq('id', ''));
		await check(this.db.from('players').delete().neq('name', ''));
	}
}
