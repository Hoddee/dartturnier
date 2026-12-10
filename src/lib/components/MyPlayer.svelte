<script lang="ts">
	import { onMount } from 'svelte';
	import { store } from '$lib/data/store.svelte';
	import {
		formatAverage,
		formatTime,
		koPlaceholders,
		matchState,
		nameOf,
		plannedStart,
		roundLabel
	} from '$lib/logic/derive';
	import type { MatchRow } from '$lib/db-types';
	import Avatar from './Avatar.svelte';

	/** „Mein Spieler“: Zuschauer wählen einen Spieler und sehen sofort, wann und wo er dran ist. */
	const KEY = 'dt-fav-player';
	let fav = $state<string>('');
	onMount(() => {
		try {
			fav = localStorage.getItem(KEY) ?? '';
		} catch {
			/* privater Modus */
		}
	});
	function choose(id: string) {
		fav = id;
		try {
			if (id) localStorage.setItem(KEY, id);
			else localStorage.removeItem(KEY);
		} catch {
			/* egal */
		}
	}

	const players = $derived(store.view.players);
	const sorted = $derived([...store.data.players].sort((a, b) => a.name.localeCompare(b.name, 'de')));
	const valid = $derived(!!fav && !!players[fav]);
	const placeholders = $derived(koPlaceholders(store.view.groups.map((g) => g.id)));

	const mine = $derived(
		valid ? store.data.matches.filter((m) => m.player_a === fav || m.player_b === fav) : []
	);
	const live = $derived(mine.find((m) => m.status === 'live'));
	const next = $derived(
		mine
			.filter((m) => m.status === 'scheduled')
			.sort(
				(a, b) =>
					(plannedStart(a, store.data.settings, store.data.matches)?.getTime() ?? 0) -
					(plannedStart(b, store.data.settings, store.data.matches)?.getTime() ?? 0)
			)[0]
	);
	const scoring = $derived(
		valid
			? store.data.matches
					.filter((m) => m.scorer_id === fav && m.status !== 'finished')
					.sort(
						(a, b) =>
							(plannedStart(a, store.data.settings, store.data.matches)?.getTime() ?? 0) -
							(plannedStart(b, store.data.settings, store.data.matches)?.getTime() ?? 0)
					)[0]
			: undefined
	);
	const lastKo = $derived(
		mine.filter((m) => m.stage === 'ko' && m.status === 'finished').sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))[0]
	);
	const out = $derived.by(() => {
		if (!valid || live || next) return '';
		if (lastKo && lastKo.winner_id && lastKo.winner_id !== fav) {
			if (lastKo.round === 'F') return 'Zweiter Platz – Glückwunsch!';
			if (lastKo.round === 'P3') return 'Vierter Platz';
			return `Ausgeschieden im ${roundLabel(lastKo)}`;
		}
		if (lastKo?.winner_id === fav && lastKo.round === 'F') return 'Turniersieger! 🏆';
		if (lastKo?.winner_id === fav && lastKo.round === 'P3') return 'Dritter Platz!';
		return '';
	});
	const group = $derived(store.view.standings.find((s) => s.rows.some((r) => r.playerId === fav)));
	const row = $derived(group?.rows.find((r) => r.playerId === fav));
	const total = $derived(valid ? store.view.totals[fav] : undefined);

	function opponent(m: MatchRow): string {
		const isA = m.player_a === fav;
		const id = isA ? m.player_b : m.player_a;
		return id ? nameOf(players, id) : (placeholders[m.id]?.[isA ? 1 : 0] ?? 'offen');
	}
	function when(m: MatchRow): string {
		const t = formatTime(plannedStart(m, store.data.settings, store.data.matches));
		return t ? `${t} Uhr` : '';
	}
	const liveState = $derived(live ? matchState(live, store.view.dartsByMatch[live.id]) : null);
	const liveSlot = $derived(live?.player_a === fav ? 0 : 1);
</script>

<section class="my panel" class:has={valid}>
	<div class="pick">
		<label for="fav">Mein Spieler</label>
		<select id="fav" value={valid ? fav : ''} onchange={(e) => choose((e.target as HTMLSelectElement).value)}>
			<option value="">– Spieler wählen –</option>
			{#each sorted as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
		</select>
	</div>

	{#if valid}
		<div class="card">
			<a class="me" href="/spieler/{fav}">
				<Avatar playerId={fav} size={3.2} />
				<span class="name">{nameOf(players, fav)}</span>
			</a>
			<div class="info">
				{#if live && liveState}
					<p class="now"><span class="dot"></span> Spielt gerade auf <strong>Scheibe {live.board}</strong></p>
					<p class="detail">
						gegen {opponent(live)} · Legs
						<strong class="num">{liveState.legsWon[liveSlot]}:{liveState.legsWon[liveSlot === 0 ? 1 : 0]}</strong>
						· noch <strong class="num">{liveState.remaining[liveSlot]}</strong>
					</p>
				{:else if next}
					<p class="now">
						Als Nächstes{#if when(next)}{' '}um <strong>{when(next)}</strong>{/if}{#if next.board}{' '}auf <strong>Scheibe {next.board}</strong>{/if}
					</p>
					<p class="detail">gegen {opponent(next)} · {roundLabel(next)}</p>
				{:else if out}
					<p class="now">{out}</p>
				{:else}
					<p class="now muted">Gerade kein Spiel geplant.</p>
				{/if}
				{#if scoring && scoring.status === 'scheduled'}
					<p class="detail scorer">
						{`Zählt${when(scoring) ? ' um ' + when(scoring) : ''} auf Scheibe ${scoring.board}: ${nameOf(players, scoring.player_a, '?')} – ${nameOf(players, scoring.player_b, '?')}`}
					</p>
				{/if}
				<p class="stats muted">
					{[
						group && row ? `Gruppe ${group.group.id}: Platz ${row.rank} · ${row.points} Pkt` : '',
						total && total.stats.dartsThrown > 0 ? `Ø ${formatAverage(total.average)}` : ''
					]
						.filter(Boolean)
						.join(' · ')}
				</p>
			</div>
		</div>
	{/if}
</section>

<style>
	.my {
		margin-bottom: 1rem;
		display: grid;
		gap: 0.75rem;
	}
	.pick {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
	}
	.pick label {
		font-weight: 700;
	}
	.pick select {
		flex: 1;
		min-width: 12rem;
		max-width: 22rem;
	}
	.card {
		display: flex;
		gap: 1rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.me {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		color: var(--text);
		text-decoration: none;
	}
	.name {
		font-size: 1.4rem;
		font-weight: 700;
	}
	.info {
		flex: 1;
		min-width: 14rem;
	}
	.info p {
		margin: 0.1rem 0;
	}
	.now {
		font-size: 1.15rem;
	}
	.now strong {
		color: var(--gold);
	}
	.detail {
		color: var(--text-2);
	}
	.scorer {
		font-size: 0.9rem;
	}
	.stats {
		font-size: 0.9rem;
	}
	.dot {
		display: inline-block;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--red);
		margin-right: 0.2rem;
		animation: pulse 1.4s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.35;
		}
	}
</style>
