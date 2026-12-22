<script lang="ts">
	import { flip } from 'svelte/animate';
	import { scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { store } from '$lib/data/store.svelte';
	import { groupMatchRows, koMatchRows } from '$lib/logic/plans';
	import Avatar from '$lib/components/Avatar.svelte';
	import { ui } from './ui.svelte';

	const GROUP_SIZE = 4;
	const POOL = 'pool';

	const players = $derived(store.data.players);
	const names = $derived(store.view.players);
	const started = $derived(store.data.matches.some((m) => m.stage === 'group' && m.status !== 'scheduled'));
	const hasSchedule = $derived(store.data.matches.some((m) => m.stage === 'group'));
	const groupCount = $derived(Math.max(8, Math.ceil(players.length / GROUP_SIZE)));
	const groupIds = $derived(Array.from({ length: groupCount }, (_, i) => String.fromCharCode(65 + i)));

	// ---------- Entwurf (wird sofort angezeigt, im Hintergrund gespeichert) ----------
	let draft = $state<Record<string, string[]>>({});
	let saving = 0;

	function fromStore(): Record<string, string[]> {
		const known = new Set(players.map((p) => p.id));
		const out: Record<string, string[]> = {};
		for (const id of groupIds) out[id] = [];
		for (const g of store.view.groups) out[g.id] = g.playerIds.filter((p) => known.has(p));
		return out;
	}

	$effect(() => {
		// bei Änderungen von außen (Realtime, anderes Gerät) übernehmen – aber nicht mitten im Ziehen/Speichern
		const next = fromStore();
		if (!drag && saving === 0) draft = next;
	});

	const assigned = $derived(new Set(Object.values(draft).flat()));
	const pool = $derived(players.filter((p) => !assigned.has(p.id)).map((p) => p.id));
	const complete = $derived(
		pool.length === 0 && players.length > 0 && groupIds.every((g) => (draft[g]?.length ?? 0) === GROUP_SIZE)
	);
	const filled = $derived(groupIds.filter((g) => (draft[g]?.length ?? 0) === GROUP_SIZE).length);

	function list(zone: string): string[] {
		return zone === POOL ? pool : (draft[zone] ?? []);
	}
	function zoneOf(pid: string): string {
		for (const g of groupIds) if (draft[g]?.includes(pid)) return g;
		return POOL;
	}
	function boardOf(g: string) {
		return ((g.charCodeAt(0) - 65) % 4) + 1;
	}

	async function persist(next: Record<string, string[]>, msg: string) {
		draft = next;
		saving++;
		const groups = groupIds.map((id) => ({ id, playerIds: next[id] ?? [] })).filter((g) => g.playerIds.length);
		const full = groupIds.every((g) => (next[g]?.length ?? 0) === GROUP_SIZE) && groups.length === groupIds.length;
		await ui.run(async () => {
			await store.backend.saveGroups(groups);
			if (hasSchedule) {
				const settings = store.data.settings;
				await store.backend.replaceMatches('ko', []);
				if (full) {
					await store.backend.replaceMatches('group', groupMatchRows(groups, settings));
					if (groups.length === 8) await store.backend.replaceMatches('ko', koMatchRows(groupIds, settings));
				} else {
					await store.backend.replaceMatches('group', []);
				}
			}
		}, msg);
		saving--;
		if (saving === 0 && !drag) draft = fromStore();
	}

	/** Verschiebt einen Spieler; auf einen anderen Spieler fallen gelassen = tauschen. */
	function move(pid: string, to: string, onto: string | null) {
		if (started) return;
		const from = zoneOf(pid);
		const next: Record<string, string[]> = {};
		for (const g of groupIds) next[g] = [...(draft[g] ?? [])];
		const take = (zone: string, id: string) => {
			if (zone !== POOL) next[zone] = next[zone].filter((x) => x !== id);
		};

		if (onto && onto !== pid) {
			// Tauschen: beide wechseln die Plätze (ein Spieler aus dem Pool landet dabei wieder im Pool)
			if (from === POOL && zoneOf(onto) === POOL) return;
			for (const g of groupIds) next[g] = next[g].map((x) => (x === pid ? onto : x === onto ? pid : x));
			const a = names[pid]?.name ?? '';
			const b = names[onto]?.name ?? '';
			void persist(next, `${a} ↔ ${b} getauscht`);
			return;
		}
		if (to === from) return;
		if (to !== POOL && next[to].length >= GROUP_SIZE) return;
		take(from, pid);
		if (to !== POOL) next[to] = [...next[to], pid];
		void persist(next, to === POOL ? `${names[pid]?.name} zurückgelegt` : `${names[pid]?.name} → Gruppe ${to}`);
	}

	function shuffle<T>(a: T[]): T[] {
		const r = [...a];
		for (let i = r.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[r[i], r[j]] = [r[j], r[i]];
		}
		return r;
	}

	function fillRandom() {
		const rest = shuffle(pool);
		const next: Record<string, string[]> = {};
		for (const g of groupIds) next[g] = [...(draft[g] ?? [])];
		for (const g of shuffle(groupIds)) while (next[g].length < GROUP_SIZE && rest.length) next[g].push(rest.pop()!);
		void persist(next, 'Freie Plätze zufällig aufgefüllt');
	}

	let confirmClear = $state(false);
	function clearAll() {
		if (!confirmClear) {
			confirmClear = true;
			setTimeout(() => (confirmClear = false), 3500);
			return;
		}
		confirmClear = false;
		const next: Record<string, string[]> = {};
		for (const g of groupIds) next[g] = [];
		void persist(next, 'Alle Spieler zurückgelegt');
	}

	// ---------- Ziehen (Pointer Events: Maus, Stift und Touch) ----------
	interface Drag {
		pid: string;
		from: string;
		x: number;
		y: number;
		dx: number;
		dy: number;
		w: number;
		over: string | null;
		onto: string | null;
	}
	let drag = $state<Drag | null>(null);
	let pending: { pid: string; x: number; y: number; el: HTMLElement; pointerId: number } | null = null;
	let selected = $state<string | null>(null);
	let scrollRaf = 0;
	let lastY = 0;

	function onDown(e: PointerEvent, pid: string) {
		if (started || e.button !== 0) return;
		pending = { pid, x: e.clientX, y: e.clientY, el: e.currentTarget as HTMLElement, pointerId: e.pointerId };
	}

	function hit(x: number, y: number): { over: string | null; onto: string | null } {
		const el = document.elementFromPoint(x, y) as HTMLElement | null;
		const zone = el?.closest<HTMLElement>('[data-zone]')?.dataset.zone ?? null;
		const onto = el?.closest<HTMLElement>('[data-pid]')?.dataset.pid ?? null;
		return { over: zone, onto };
	}

	function onMove(e: PointerEvent) {
		if (pending && !drag) {
			if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) < 6) return;
			const r = pending.el.getBoundingClientRect();
			pending.el.setPointerCapture?.(pending.pointerId);
			drag = {
				pid: pending.pid,
				from: zoneOf(pending.pid),
				x: e.clientX,
				y: e.clientY,
				dx: pending.x - r.left,
				dy: pending.y - r.top,
				w: r.width,
				over: null,
				onto: null
			};
			selected = null;
			startAutoScroll();
		}
		if (!drag) return;
		drag.x = e.clientX;
		drag.y = e.clientY;
		lastY = e.clientY;
		const h = hit(e.clientX, e.clientY);
		drag.over = h.over;
		drag.onto = h.onto && h.onto !== drag.pid ? h.onto : null;
	}

	function onUp(e: PointerEvent) {
		const p = pending;
		pending = null;
		if (!drag) {
			// kein Ziehen: Antippen zum Auswählen
			if (p && e.type === 'pointerup') tap(p.pid);
			return;
		}
		const d = drag;
		drag = null;
		cancelAnimationFrame(scrollRaf);
		if (e.type === 'pointercancel' || !d.over) return;
		const st = dropState(d.over, d.onto, d);
		if (st === 'drop' || st === 'swap') move(d.pid, d.over, swapTarget(d.over, d.onto, d.from));
	}

	function startAutoScroll() {
		const step = () => {
			if (!drag) return;
			const edge = 70;
			if (lastY < edge) window.scrollBy(0, -Math.ceil((edge - lastY) / 4));
			else if (lastY > window.innerHeight - edge) window.scrollBy(0, Math.ceil((lastY - (window.innerHeight - edge)) / 4));
			scrollRaf = requestAnimationFrame(step);
		};
		scrollRaf = requestAnimationFrame(step);
	}

	/**
	 * Auf einen Spieler gezogen wird nur getauscht, wenn die Zielgruppe voll ist
	 * (oder innerhalb derselben Gruppe). Sonst wird einfach auf einen freien Platz gelegt.
	 */
	function swapTarget(zone: string, onto: string | null, from: string): string | null {
		if (!onto || zoneOf(onto) !== zone || zone === POOL) return null;
		if (zone === from || list(zone).length >= GROUP_SIZE) return onto;
		return null;
	}

	/** Wie ein Ziel beim Ziehen reagiert: ablegen, tauschen oder gesperrt (Gruppe voll). */
	function dropState(zone: string, onto: string | null, d: Drag | null = drag): 'none' | 'drop' | 'swap' | 'blocked' {
		if (!d || d.over !== zone) return 'none';
		if (swapTarget(zone, onto, d.from)) return 'swap';
		if (zone === d.from) return 'none';
		if (zone !== POOL && list(zone).length >= GROUP_SIZE) return 'blocked';
		return 'drop';
	}

	function tap(pid: string) {
		if (started) return;
		if (!selected) selected = pid;
		else if (selected === pid) selected = null;
		else {
			const a = selected;
			const zone = zoneOf(pid);
			if (zone === POOL && zoneOf(a) === POOL) {
				selected = pid;
				return;
			}
			selected = null;
			const swap = swapTarget(zone, pid, zoneOf(a));
			if (!swap && zone !== POOL && list(zone).length >= GROUP_SIZE) return;
			move(a, zone, swap);
		}
	}

	function tapZone(e: MouseEvent, zone: string) {
		if (!selected || (e.target as HTMLElement).closest('[data-pid]')) return;
		const pid = selected;
		if (zone !== POOL && list(zone).length >= GROUP_SIZE) return;
		selected = null;
		move(pid, zone, null);
	}

	/**
	 * Ansicht für den Livestream: alles auf einem Bildschirm, rechts bleibt eine Spalte für QR-Code und Kamera frei.
	 * Die Grundschriftgröße richtet sich dabei nach dem Fenster (Klasse am <html>).
	 */
	let stream = $state(false);
	$effect(() => {
		document.documentElement.classList.toggle('stream', stream);
		return () => document.documentElement.classList.remove('stream');
	});

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (!selected && !drag) stream = false;
			selected = null;
			if (drag) {
				drag = null;
				pending = null;
				cancelAnimationFrame(scrollRaf);
			}
		}
	}

	const flipOpts = { duration: 260, easing: cubicOut };
</script>

<svelte:window onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp} onkeydown={onKey} />

{#snippet chip(pid: string, zone: string)}
	<div
		class="chip"
		class:ghosted={drag?.pid === pid}
		class:sel={selected === pid}
		class:swap={drag?.onto === pid && dropState(zone, pid) === 'swap'}
		class:locked={started}
		data-pid={pid}
		role="button"
		tabindex="0"
		aria-pressed={selected === pid}
		onpointerdown={(e) => onDown(e, pid)}
		onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), tap(pid))}
	>
		<Avatar playerId={pid} size={1.6} />
		<span class="name">{names[pid]?.name ?? '–'}</span>
		{#if !started}<span class="grip" aria-hidden="true">⠿</span>{/if}
	</div>
{/snippet}

<div class="wrap" class:stream>
<section class="panel head">
	<div>
		<h2>{stream ? 'Auslosung' : 'Gruppen einteilen'}</h2>
		{#if started}<p class="muted">Gesperrt, die Gruppenphase läuft.</p>{/if}
	</div>
	<div class="status">
		<div class="meter" aria-label="{filled} von {groupIds.length} Gruppen voll">
			{#each groupIds as g (g)}<span class:on={(draft[g]?.length ?? 0) === GROUP_SIZE}></span>{/each}
		</div>
		<span class="count"><strong>{players.length - pool.length}</strong> / {players.length} eingeteilt</span>
	</div>
	<div class="row">
		{#if !started}
			<button class="btn primary" disabled={!pool.length || ui.busy} onclick={fillRandom}>
				{assigned.size ? 'Rest zufällig auslosen' : 'Alle zufällig auslosen'}
			</button>
			<button class="btn" class:danger={confirmClear} disabled={!assigned.size || ui.busy} onclick={clearAll}>
				{confirmClear ? 'Wirklich alle zurücklegen?' : 'Alle zurücklegen'}
			</button>
		{/if}
		<button class="btn" onclick={() => (stream = !stream)}>{stream ? 'Beenden' : 'Stream-Ansicht'}</button>
	</div>
	{#if players.length !== 32}
		<p class="warn">{players.length} von 32 Spielern. Der KO-Baum braucht genau 32.</p>
	{/if}
	{#if complete && !hasSchedule}
		<p class="ok">Alle Gruppen voll. Weiter mit „Spielplan“.</p>
	{/if}
</section>

<div class="board" class:dragging={!!drag}>
	<section
		class="pool zone"
		data-zone={POOL}
		class:drop={dropState(POOL, null) === 'drop'}
		class:armed={selected && zoneOf(selected) !== POOL}
		onclick={(e) => tapZone(e, POOL)}
		role="presentation"
	>
		<header>
			<h3>Spieler</h3>
			<span class="badge">{pool.length}</span>
		</header>
		{#if pool.length}
			<div class="pool-list" style="--rows:{Math.max(7, Math.ceil(pool.length / 5))}">
				{#each pool as pid (pid)}
					<div class="cell" animate:flip={flipOpts} in:scale={{ start: 0.85, duration: 180 }}>
						{@render chip(pid, POOL)}
					</div>
				{/each}
			</div>
		{:else}
			<p class="empty">{players.length ? 'Alle Spieler sind eingeteilt.' : 'Noch keine Spieler angelegt.'}</p>
		{/if}
	</section>

	<div class="groups">
		{#each groupIds as g (g)}
			{@const members = draft[g] ?? []}
			{@const st = dropState(g, drag?.onto ?? null)}
			<section
				class="group zone"
				data-zone={g}
				class:drop={st === 'drop'}
				class:blocked={st === 'blocked'}
				class:full={members.length === GROUP_SIZE}
				class:armed={selected && members.length < GROUP_SIZE && !members.includes(selected)}
				onclick={(e) => tapZone(e, g)}
				role="presentation"
			>
				<header>
					<h3>Gruppe <span class="letter">{g}</span></h3>
					<span class="meta">Scheibe {boardOf(g)} · {members.length}/{GROUP_SIZE}</span>
				</header>
				<div class="slots">
					{#each members as pid (pid)}
						<div class="cell" animate:flip={flipOpts} in:scale={{ start: 0.85, duration: 180 }}>
							{@render chip(pid, g)}
						</div>
					{/each}
					{#each Array(Math.max(0, GROUP_SIZE - members.length)) as _, i (i)}
						<div class="slot-empty" class:next={i === 0 && st === 'drop'}>frei</div>
					{/each}
				</div>
				{#if st === 'blocked'}<p class="full-hint">Gruppe voll – auf einen Spieler ziehen zum Tauschen</p>{/if}
			</section>
		{/each}
	</div>
</div>
</div>

{#if drag}
	<div
		class="ghost"
		style="left:{drag.x - drag.dx}px; top:{drag.y - drag.dy}px; width:{drag.w}px"
		aria-hidden="true"
	>
		<Avatar playerId={drag.pid} size={1.6} />
		<span class="name">{names[drag.pid]?.name ?? ''}</span>
	</div>
{/if}

<style>
	.head {
		display: grid;
		gap: 0.75rem;
	}
	.head p {
		margin: 0;
	}
	.row {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.status {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		flex-wrap: wrap;
	}
	.meter {
		display: flex;
		gap: 4px;
	}
	.meter span {
		width: 1.4rem;
		height: 0.45rem;
		border-radius: 99px;
		background: var(--navy-700);
		transition: background 0.25s;
	}
	.meter span.on {
		background: var(--green);
	}
	.count {
		color: var(--text-2);
		font-size: 0.95rem;
	}
	.count strong {
		color: var(--text);
		font-family: var(--font-num);
		font-stretch: var(--w-num);
		font-size: 1.15rem;
	}
	.warn {
		color: var(--gold);
	}
	.ok {
		color: #6be7a6;
	}
	.btn.danger {
		background: var(--red);
		border-color: var(--red);
		color: #fff;
	}

	/* ---------- Layout ---------- */
	.board {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1rem;
		margin-top: 1rem;
		align-items: start;
	}
	.board.dragging {
		user-select: none;
		-webkit-user-select: none;
		cursor: grabbing;
	}
	.zone {
		border-radius: var(--r-md);
		padding: 0.75rem;
		border: 2px solid transparent;
		background: var(--navy-850);
		transition:
			border-color 0.15s,
			background 0.15s,
			box-shadow 0.15s;
	}
	.zone header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.6rem;
	}
	.cell {
		min-width: 0;
	}
	.zone h3 {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		white-space: nowrap;
		margin: 0;
		font-size: 1rem;
		color: var(--text);
	}
	.pool-list {
		display: grid;
		gap: 0.35rem;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
	}
	.badge {
		font-family: var(--font-num);
		font-stretch: var(--w-num);
		font-weight: 700;
		min-width: 1.8rem;
		text-align: center;
		padding: 0.05rem 0.5rem;
		border-radius: 99px;
		background: var(--blue-strong);
		color: #fff;
	}
	.empty {
		color: var(--muted);
		margin: 0.25rem 0;
		font-size: 0.9rem;
	}
	.groups {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.75rem;
	}
	@media (max-width: 900px) {
		.groups {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 460px) {
		.groups {
			grid-template-columns: 1fr;
		}
	}
	.group {
		background: var(--navy-850);
	}
	.group.full {
		border-color: transparent;
	}
	.letter {
		display: inline-grid;
		place-items: center;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 6px;
		background: var(--blue-strong);
		color: #fff;
		font-family: var(--font-num);
		font-stretch: var(--w-num);
		font-size: 1.05rem;
	}
	.meta {
		color: var(--text-2);
		font-size: 0.8rem;
		white-space: nowrap;
	}
	.slots {
		display: grid;
		gap: 0.35rem;
	}

	/* Zustände beim Ziehen / Auswählen */
	.zone.drop,
	.zone.armed {
		border-color: var(--blue);
		background: #12306180;
		box-shadow: 0 0 0 4px rgba(54, 112, 255, 0.18);
	}
	.zone.armed {
		cursor: pointer;
	}
	.zone.blocked {
		border-color: var(--red);
		box-shadow: 0 0 0 4px rgba(255, 51, 68, 0.15);
	}
	.full-hint {
		margin: 0.5rem 0 0;
		color: #ff8a92;
		font-size: 0.8rem;
	}

	/* ---------- Spieler-Kärtchen ---------- */
	.chip,
	.ghost {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		min-height: 2.6rem;
		padding: 0.35rem 0.55rem 0.35rem 0.4rem;
		border-radius: var(--r-sm);
		background: var(--navy-800);
		border: 1px solid transparent;
		color: var(--text);
		font-weight: 600;
	}
	.chip {
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition:
			opacity 0.15s,
			border-color 0.15s,
			background 0.15s,
			transform 0.15s;
	}
	.chip:hover {
		background: var(--navy-700);
	}
	.chip:focus-visible {
		outline: 2px solid var(--gold);
		outline-offset: 2px;
	}
	.chip.locked {
		cursor: default;
	}
	.chip.locked:hover {
		background: var(--navy-800);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.grip {
		color: var(--muted);
		font-size: 1rem;
		line-height: 1;
	}
	.chip.sel {
		border-color: var(--gold);
		background: #3d3415;
		box-shadow: 0 0 0 3px rgba(255, 204, 77, 0.25);
	}
	.chip.ghosted {
		opacity: 0.3;
		border-style: dashed;
	}
	.chip.swap {
		border-color: var(--gold);
		background: #3d3415;
		transform: scale(1.03);
	}
	.slot-empty {
		min-height: 2.6rem;
		display: grid;
		place-items: center;
		border-radius: var(--r-sm);
		border: 1.5px dashed var(--line-strong);
		color: var(--muted);
		font-size: 0.8rem;
		transition:
			border-color 0.15s,
			background 0.15s;
	}
	.slot-empty.next {
		border-color: var(--blue);
		background: rgba(54, 112, 255, 0.12);
		color: var(--text-2);
	}
	.ghost {
		position: fixed;
		z-index: 1000;
		pointer-events: none;
		background: var(--navy-600);
		border-color: var(--blue);
		box-shadow:
			0 14px 30px rgba(0, 0, 0, 0.5),
			0 0 0 2px rgba(54, 112, 255, 0.35);
		transform: rotate(-2deg) scale(1.04);
		cursor: grabbing;
	}

	/* ---------- Stream-Ansicht: alles links, die rechte Spalte (36 %) bleibt frei für QR-Code und Kamera ---------- */
	:global(html.stream) {
		font-size: min(0.84vw, 1.58vh);
		overflow: hidden;
	}
	.stream {
		position: fixed;
		inset: 0;
		z-index: 50;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto auto minmax(0, 1fr);
		gap: 0.8rem;
		padding: 0.8rem 36.8vw 0.8rem 0.8rem;
		background: var(--navy-900);
		font-size: 1rem;
	}
	.stream .head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.2rem;
		margin: 0;
		padding: 0.6rem 1rem;
	}
	.stream .head h2 {
		margin: 0;
		font-size: 1.6rem;
	}
	.stream .count strong {
		font-size: 1.5rem;
	}
	.stream .row {
		margin-left: auto;
	}
	.stream .row .btn {
		font-size: 0.95rem;
		padding: 0.4rem 0.9rem;
		min-height: 0;
	}
	.stream .ok,
	.stream .full-hint,
	.stream .grip {
		display: none;
	}
	.stream .board {
		display: contents;
	}
	.stream .zone {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.stream .pool:has(.pool-list) {
		height: 31vh;
	}
	.stream .pool:not(:has(.pool-list)) header {
		margin: 0;
	}
	.stream .pool .empty {
		display: none;
	}
	.stream .pool-list {
		flex: 1;
		min-height: 0;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
	}
	.stream .groups {
		grid-template-columns: repeat(4, minmax(0, 1fr));
		grid-template-rows: repeat(2, minmax(0, 1fr));
	}
	.stream .group h3 {
		font-size: 1.5rem;
	}
	.stream .letter {
		width: 2.2rem;
		height: 2.2rem;
		font-size: 1.5rem;
	}
	.stream .slots {
		flex: 1;
		min-height: 0;
		gap: 0.5rem;
		grid-template-rows: repeat(4, minmax(0, 1fr));
	}
	.stream .chip,
	.stream .slot-empty {
		height: 100%;
		min-height: 0;
	}
	.stream .pool .chip {
		padding-block: 0;
	}
	.stream .slots .chip {
		font-size: 1.35rem;
	}
	.stream .name {
		white-space: normal;
		line-height: 1.15;
		overflow-wrap: break-word;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.stream .pool .name {
		font-size: 0.95rem;
		line-height: 1.05;
	}
	@media (prefers-reduced-motion: reduce) {
		.ghost {
			transform: none;
		}
	}
</style>
