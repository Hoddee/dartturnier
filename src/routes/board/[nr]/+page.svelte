<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy, onMount, untrack } from 'svelte';
	import Logos from '$lib/components/Logos.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import CheckConfirm from '$lib/board/CheckConfirm.svelte';
	import Keypad from '$lib/board/Keypad.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Scoreboard, { type Moment } from '$lib/board/Scoreboard.svelte';
	import { BoardSync } from '$lib/board/sync.svelte';
	import { clearBoardKey, loadBoardKey } from '$lib/board/config';
	import { lockGestures } from '$lib/board/lock';
	import { BackendError } from '$lib/data/backend';
	import { store } from '$lib/data/store.svelte';
	import { currentMatchForBoard, koPlaceholders, nameOf, roundLabel, startedFollowUp, upcomingForBoard } from '$lib/logic/derive';
	import { BOARD_COUNT } from '$lib/logic/plans';
	import { dartScore, formatDart } from '$lib/engine/dart';
	import { applyDart } from '$lib/engine/match';
	import type { Dart, VisitRecord } from '$lib/engine/types';
	import { Fullscreen } from '$lib/fullscreen.svelte';
	import { keepAwake } from '$lib/wakelock';

	const fullscreen = new Fullscreen();

	const board = $derived(Number(page.params.nr));
	let key = $state<string | null>(null);

	onMount(() => {
		key = loadBoardKey();
		if (!key || !(Number.isInteger(board) && board >= 1 && board <= BOARD_COUNT)) void goto('/board');
		// Alle Maße hängen an der Grundschrift, und die am Bildschirm: passt so vom 7- bis zum 13-Zoll-Tablet
		document.documentElement.classList.add('tablet');
		const release = keepAwake();
		const unlock = lockGestures({ still: true });
		return () => {
			document.documentElement.classList.remove('tablet');
			fullscreen.leave();
			release();
			unlock();
		};
	});

	const players = $derived(store.view.players);
	const current = $derived(currentMatchForBoard(store.data.matches, board));
	const upcoming = $derived(upcomingForBoard(store.data.matches, board, 3));

	/** Beendetes Match bleibt sichtbar, bis "Weiter" gedrückt wird (Undo bleibt so möglich). */
	let heldId = $state<string | null>(null);
	const match = $derived(
		heldId ? (store.data.matches.find((m) => m.id === heldId) ?? current) : current
	);

	let sync = $state<BoardSync | null>(null);
	const scoring = $derived(!!match && match.first_thrower_set && match.status !== 'scheduled');

	// Eingabe-Warteschlange pro Match
	$effect(() => {
		const id = scoring && match ? match.id : null;
		const k = key;
		untrack(() => {
			if (sync && sync.matchId !== id) {
				sync.dispose();
				sync = null;
			}
			if (id && k && !sync) sync = new BoardSync(id, k, () => store.data.matches.find((m) => m.id === id));
		});
	});

	// Match von der Turnierleitung zurückgesetzt: Warteschlange neu aufbauen
	$effect(() => {
		if (sync && match && match.status === 'scheduled') {
			untrack(() => {
				sync?.dispose();
				sync = null;
			});
		}
	});

	// Sieg erkannt: Match festhalten
	$effect(() => {
		if (sync?.state.finished && match && sync.matchId === match.id && !heldId) heldId = match.id;
	});

	// Zweites Tablet an derselben Scheibe: Eingaben von dort übernehmen
	const outdated = $derived(sync?.outdated ?? false);
	$effect(() => {
		if (!outdated) return;
		const t = setInterval(() => void sync?.catchUp(), 1200);
		return () => clearInterval(t);
	});

	// Sieg zurückgenommen und gespeichert: Spiel läuft wieder normal
	$effect(() => {
		if (heldId && match?.id === heldId && match.status === 'live' && sync && !sync.state.finished && !sync.pending.length) heldId = null;
	});

	const names = $derived<[string, string]>([nameOf(players, match?.player_a), nameOf(players, match?.player_b)]);

	let busy = $state(false);
	let actionError = $state<string | null>(null);

	async function act(fn: () => Promise<unknown>) {
		if (busy) return; // Dauertippen: verspätete ältere Antworten würden den neuen Stand überschreiben
		busy = true;
		actionError = null;
		try {
			const row = await fn();
			if (row && typeof row === 'object') store.applyLocal({ kind: 'upsert', table: 'matches', row: { ...(row as object) } });
		} catch (e) {
			actionError =
				e instanceof BackendError && e.code === 'badKey'
					? 'Board-PIN ungültig. Bitte die Scheibe neu einrichten.'
					: e instanceof Error
						? e.message
						: String(e);
			await store.reload();
		} finally {
			busy = false;
		}
	}

	const ready = (slot: 0 | 1) => match && key && act(() => store.backend.boardReady(key!, match!.id, slot));
	const firstThrower = (slot: 0 | 1) =>
		match && key && act(() => store.backend.boardSetFirstThrower(key!, match!.id, slot));

	/** Rückmeldung auf der Karte des Werfers. Sie verdeckt nie die Tasten und endet mit der nächsten Eingabe dort. */
	let moment = $state.raw<Moment | null>(null);
	let undone = $state.raw<{ slot: 0 | 1; dart: number } | null>(null);
	let momentTimer: ReturnType<typeof setTimeout> | undefined;
	let undoneTimer: ReturnType<typeof setTimeout> | undefined;
	const HOLD_MS = { bust: 1700, max: 2200, leg: 2800 };
	function show(m: Moment | null) {
		clearTimeout(momentTimer);
		moment = m;
		if (m) momentTimer = setTimeout(() => (moment = null), HOLD_MS[m.kind]);
	}
	const bustReason = (v: VisitRecord) => {
		const rest = v.scoreBefore - v.darts.reduce((n, d) => n + dartScore(d), 0);
		return rest === 0 ? 'Kein Doppel' : rest === 1 ? 'Rest 1' : 'Überworfen';
	};
	onDestroy(() => {
		clearTimeout(momentTimer);
		clearTimeout(undoneTimer);
		clearTimeout(holdTimer);
	});

	// Siegerbildschirm: nach 30 Sekunden automatisch zum nächsten Spiel
	const AUTO_NEXT_S = 30;
	let countdown = $state(AUTO_NEXT_S);
	$effect(() => {
		const waiting = winnerSlot !== null && pendingCount === 0;
		if (!waiting) {
			countdown = AUTO_NEXT_S;
			return;
		}
		const started = Date.now();
		const t = setInterval(() => {
			countdown = Math.max(0, AUTO_NEXT_S - Math.floor((Date.now() - started) / 1000));
			if (countdown === 0) next();
		}, 250);
		return () => clearInterval(t);
	});

	const placeholders = $derived(koPlaceholders(store.view.groups.map((g) => g.id)));
	const pairName = (m: { id: string; player_a: string | null; player_b: string | null }) =>
		`${nameOf(players, m.player_a, placeholders[m.id]?.[0] ?? 'offen')} – ${nameOf(players, m.player_b, placeholders[m.id]?.[1] ?? 'offen')}`;

	const scorerName = $derived(match?.scorer_id ? nameOf(players, match.scorer_id) : null);

	/** Check, der noch bestätigt werden muss. Verfällt, sobald sich der Stand anderswo ändert. */
	let check = $state.raw<{ matchId: string; at: number; dart: Dart; slot: 0 | 1; wins: boolean } | null>(null);
	const asking = $derived(check && sync?.matchId === check.matchId && sync.darts.length === check.at ? check : null);

	function onDart(d: Dart) {
		if (!sync || asking) return;
		let after;
		try {
			after = applyDart(sync.state, d);
		} catch {
			return; // Spiel ist schon vorbei
		}
		const v = after.visits.length > sync.state.visits.length ? after.visits[after.visits.length - 1] : null;
		if (v?.checkout) {
			show(null);
			check = { matchId: sync.matchId, at: sync.darts.length, dart: d, slot: v.player, wins: after.finished };
		} else enter(d);
	}

	function confirmCheck() {
		const c = asking;
		check = null;
		if (c) enter(c.dart);
	}

	function enter(d: Dart) {
		if (!sync) return;
		const before = sync.state;
		if (!sync.add(d)) return;
		const after = sync.state;
		undone = null;
		const v = after.visits.length > before.visits.length ? after.visits[after.visits.length - 1] : null;
		if (after.finished) show(null);
		else if (v?.checkout) show({ kind: 'leg', slot: v.player, legs: [...after.legsWon], finish: v.points });
		else if (v?.bust) show({ kind: 'bust', slot: v.player, reason: bustReason(v) });
		else if (v?.points === 180) show({ kind: 'max', slot: v.player });
		else if (moment && (moment.kind === 'leg' || moment.slot === before.currentPlayer)) show(null);
	}

	/** Folgespiel im KO-Baum läuft schon: Sieger steht fest. */
	const locked = $derived(match?.status === 'finished' ? startedFollowUp(match, store.data.matches) : null);

	function onUndo() {
		if (locked) return;
		// Das Spiel bleibt festgehalten, bis der Server das Rückgängig bestätigt hat (siehe unten).
		// Sonst spränge das Tablet zum nächsten Spiel und ungesendete Eingaben gingen verloren.
		if (!sync?.undo()) return;
		show(null);
		undone = { slot: sync.state.currentPlayer, dart: sync.state.currentVisit.length };
		clearTimeout(undoneTimer);
		undoneTimer = setTimeout(() => (undone = null), 1200);
	}

	function next() {
		heldId = null;
	}

	let menuOpen = $state(false);
	/** Während eines Spiels öffnet das Menü nur durch Halten, damit es niemand aus Versehen antippt. */
	const HOLD_MENU_MS = 700;
	let holding = $state(false);
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	function holdStart() {
		if (!scoring) return;
		holding = true;
		clearTimeout(holdTimer);
		holdTimer = setTimeout(() => {
			holding = false;
			menuOpen = true;
		}, HOLD_MENU_MS);
	}
	function holdEnd() {
		holding = false;
		clearTimeout(holdTimer);
	}
	function leave(e: MouseEvent) {
		// detail 0: Tastatur oder Vorlesefunktion
		if (!scoring || e.detail === 0) menuOpen = true;
	}

	function resetKey() {
		clearBoardKey();
		void goto('/board');
	}

	const pendingCount = $derived(sync?.pending.length ?? 0);
	const waiting = $derived(pendingCount > 0);
	/** Erst melden, wenn das Speichern spürbar dauert, sonst flackert die Anzeige bei jedem Dart. */
	let slow = $state(false);
	$effect(() => {
		if (!waiting) return;
		const t = setTimeout(() => (slow = true), 1200);
		return () => {
			clearTimeout(t);
			slow = false;
		};
	});
	const lastDart = $derived(sync?.darts.length ? formatDart(sync.darts[sync.darts.length - 1]) : null);
	const winnerSlot = $derived(sync?.state.finished ? sync.state.winner : null);
</script>

<svelte:head><title>Scheibe {board}</title></svelte:head>
<svelte:window onclick={fullscreen.enter} />

<main class="app">
	<StatusBar />
	<header class="bar">
		<Logos size={2.4} />
		<div class="where">
			<strong>Scheibe {board}</strong>
			{#if match}<span class="muted">{roundLabel(match)} · First to {match.legs_to_win}</span>{/if}
		</div>
		{#if match}
			<div class="scorer" class:open={!scorerName}>
				<span class="muted">Zähler</span>
				<strong>{scorerName ?? 'offen'}</strong>
			</div>
		{/if}
		<div class="sync" aria-live="polite" data-pending={pendingCount}>
			{#if sync?.fatal}
				<button class="btn small danger" onclick={resetKey}>Neu einrichten</button>
			{:else if sync}
				{#if slow}<span class="pending">{pendingCount} {pendingCount === 1 ? 'Eingabe wartet' : 'Eingaben warten'}</span>{/if}
				<span class="dot" class:waiting role="img" aria-label={waiting ? 'Wird gespeichert' : 'Gespeichert'}></span>
			{/if}
		</div>
		<button
			class="exit"
			class:holding
			onclick={leave}
			onpointerdown={holdStart}
			onpointerup={holdEnd}
			onpointerleave={holdEnd}
			onpointercancel={holdEnd}
			aria-label="Menü öffnen"
			aria-expanded={menuOpen}>⋯</button
		>
	</header>

	{#if menuOpen}
		<div class="menu-backdrop" role="presentation" onclick={() => (menuOpen = false)}></div>
		<div class="menu" role="dialog" aria-label="Menü">
			<p class="muted">Scheibe {board}</p>
			{#if pendingCount}
				<p class="warn">Noch {pendingCount} Eingabe(n) nicht gesendet. Bitte kurz warten.</p>
			{/if}
			<a class="btn" href="/">Zur Live-Seite</a>
			<a class="btn" href="/board">Andere Scheibe wählen</a>
			{#if fullscreen.available}
				<button class="btn" onclick={(e) => (e.stopPropagation(), fullscreen.toggle())}>Vollbild {fullscreen.wanted ? 'aus' : 'an'}</button>
			{/if}
			<button class="btn" onclick={resetKey}>Board-PIN neu eingeben</button>
			<button class="btn primary" onclick={() => (menuOpen = false)}>Zurück zum Spiel</button>
		</div>
	{/if}

	{#if scoring}<h1 class="sr-only">Scheibe {board} – Punkte eintragen</h1>{/if}

	{#if sync?.problem}
		<p class="problem" role="status">{sync.problem}</p>
	{/if}
	{#if actionError}
		<p class="problem" role="alert">{actionError}</p>
	{/if}

	<main>
		{#if store.status !== 'ready'}
			<div class="center muted">Lade Spiele …</div>
		{:else if !match}
			<div class="center">
				<h1>Gerade kein Spiel</h1>
				{#if upcoming.length}
					<p class="muted">Danach:</p>
					<ul class="queue">
						{#each upcoming as m (m.id)}
							<li>{roundLabel(m)}: {pairName(m)}</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Alle Spiele gespielt</p>
				{/if}
			</div>
		{:else if match.status === 'scheduled'}
			<div class="ready">
				<p class="muted lead">Nächstes Spiel</p>
				<div class="duo">
					{#each [0, 1] as const as slot (slot)}
						{@const isReady = slot === 0 ? match.ready_a : match.ready_b}
						{@const pid = slot === 0 ? match.player_a : match.player_b}
						<div class="who" class:isReady>
							<Avatar playerId={pid} size={6.5} ring={isReady} />
							<h2>{names[slot]}</h2>
							<button class="btn readybtn" class:primary={!isReady} disabled={isReady || busy} onclick={() => ready(slot)}>
								{isReady ? 'Bereit ✓' : 'Bereit'}
							</button>
						</div>
						{#if slot === 0}<span class="vs muted">gegen</span>{/if}
					{/each}
				</div>
				<p class="scorer-note">Zähler: <strong>{scorerName ?? 'offen'}</strong></p>
				{#if upcoming.length}
					<p class="muted after">Danach: {pairName(upcoming[0])}</p>
				{/if}
			</div>
		{:else if !match.first_thrower_set}
			<div class="ready">
				<h1>Ausbullen</h1>
				<p class="muted lead">Wer fängt an?</p>
				<div class="duo">
					{#each [0, 1] as const as slot (slot)}
						<button class="btn primary bigpick" disabled={busy} onclick={() => firstThrower(slot)}>{names[slot]}</button>
						{#if slot === 0}<span class="vs muted">oder</span>{/if}
					{/each}
				</div>
			</div>
		{:else if sync}
			<div class="play">
				<div class="left">
					<Scoreboard state={sync.state} {names} ids={[match.player_a, match.player_b]} {moment} {undone} />
					<div class="info">
						<div><span class="muted">Leg</span> <strong class="num">{sync.state.currentLeg + 1}</strong></div>
						<div>
							<span class="muted">Anwurf</span>
							<strong>{names[(match.first_thrower + sync.state.currentLeg) % 2]}</strong>
						</div>
						{#if upcoming[0]}
							<div class="next">
								<span class="muted">Danach</span>
								<strong>{pairName(upcoming[0])}</strong>
							</div>
						{/if}
					</div>
				</div>
				<div class="pad">
					<Keypad onDart={onDart} onUndo={onUndo} last={lastDart} disabled={sync.state.finished || sync.fatal || !!asking} />
					{#if asking}
						<CheckConfirm
							name={names[asking.slot]}
							dart={formatDart(asking.dart)}
							wins={asking.wins}
							onYes={confirmCheck}
							onNo={() => (check = null)}
						/>
					{/if}
				</div>
			</div>

			{#if winnerSlot !== null}
				<div class="overlay" role="dialog" aria-modal="true" aria-label="Spiel beendet">
					<div class="win">
						<Avatar playerId={winnerSlot === 0 ? match.player_a : match.player_b} size={7} ring />
						<h1>{names[winnerSlot]} gewinnt</h1>
						<p class="result num">{sync.state.legsWon[0]} : {sync.state.legsWon[1]}</p>
						<div class="actions">
							<button class="btn" onclick={onUndo} disabled={!!locked}>Letzten Dart rückgängig</button>
							<button class="btn primary" onclick={next} disabled={pendingCount > 0}>
								{pendingCount > 0 ? 'Wird gespeichert …' : `Weiter zum nächsten Spiel (${countdown})`}
							</button>
						</div>
						<div class="countdown" aria-hidden="true"><span style="width: {(countdown / AUTO_NEXT_S) * 100}%"></span></div>
					</div>
				</div>
			{/if}
		{/if}
	</main>
</main>

<style>
	:global(html.tablet) {
		font-size: clamp(12px, min(2.1vw, 1.55vh), 22px);
	}
	@media (orientation: landscape) {
		:global(html.tablet) {
			font-size: clamp(12px, min(1.4vw, 2.15vh), 22px);
		}
	}
	.app {
		height: 100dvh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding-bottom: env(safe-area-inset-bottom);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 0.9rem;
		padding-top: max(0.5rem, env(safe-area-inset-top));
	}
	.where {
		display: flex;
		flex-direction: column;
		line-height: 1.2;
		flex: 1;
		min-width: 0;
	}
	.where .muted {
		font-size: 0.9rem;
	}
	.sync {
		font-size: 0.9rem;
		font-weight: 600;
	}
	.sync {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.dot {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		background: var(--green);
		transition: background 0.3s;
	}
	.dot.waiting {
		background: var(--gold);
	}
	.pending {
		color: var(--gold);
	}
	.exit {
		background: none;
		border: 1px solid var(--line);
		color: var(--muted);
		border-radius: var(--r-md);
		width: 2.6rem;
		height: 2.6rem;
		font-size: 1.4rem;
		cursor: pointer;
		padding: 0;
	}
	.exit.holding {
		color: var(--text);
		box-shadow: inset 0 0 0 3rem var(--navy-700);
		transition: box-shadow 0.7s linear;
	}
	.problem {
		margin: 0;
		padding: 0.5rem 1rem;
		background: rgba(255, 204, 77, 0.15);
		color: var(--gold);
		text-align: center;
	}
	main {
		flex: 1;
		min-height: 0;
		position: relative;
		padding: 0.6rem;
	}
	.center {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}
	.queue {
		list-style: none;
		padding: 0;
		color: var(--text-2);
	}
	.ready {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 0.5rem;
	}
	.lead {
		font-size: 1.15rem;
	}
	.duo {
		display: flex;
		align-items: stretch;
		gap: clamp(0.5rem, 2vw, 1.5rem);
		margin: clamp(0.4rem, 2.5vh, 1.5rem) 0;
		justify-content: center;
	}
	.vs {
		align-self: center;
		font-size: 1.2rem;
	}
	.who {
		width: min(22rem, 38vw);
		padding: clamp(0.6rem, 2.5vh, 1.5rem);
		border-radius: var(--r-lg);
		background: var(--navy-850);
		transition: background 0.25s;
	}
	.who.isReady {
		background: #0f4a30;
	}
	.who h2 {
		font-size: clamp(1.3rem, 4.4vw, 2.3rem);
		font-weight: 850;
		margin-bottom: 1rem;
		overflow-wrap: anywhere;
	}
	.readybtn {
		width: 100%;
		margin-top: auto;
		padding: 1.1rem;
		font-size: 1.5rem;
	}
	.who.isReady .readybtn {
		color: #6be7a6;
		opacity: 1;
	}
	.bigpick {
		width: min(24rem, 38vw);
		overflow-wrap: anywhere;
		padding: 1.5rem 1.25rem;
		font-size: 1.8rem;
	}
	.after {
		margin-top: 0.5rem;
	}
	.play {
		height: 100%;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 0.6rem;
	}
	.pad {
		position: relative;
		min-width: 0;
		min-height: 0;
	}
	.left {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-height: 0;
	}
	.info {
		display: none;
	}
	@media (orientation: landscape) {
		.play {
			grid-template-rows: none;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
		}
		.play :global(.score) {
			flex: 1;
			height: auto;
			min-height: 0;
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: repeat(2, minmax(0, 1fr));
		}
		.info {
			display: grid;
			grid-template-columns: auto 1fr;
			gap: 0.3rem 1.5rem;
			padding: 0.6rem 1.2rem;
			border-radius: var(--r-lg);
			background: var(--navy-850);
			font-size: 0.95rem;
		}
		.info div {
			display: flex;
			flex-direction: column;
			min-width: 0;
		}
		.info strong {
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		.info .next {
			grid-column: 1 / -1;
		}
	}
	@media (orientation: landscape) and (max-height: 600px) {
		.info .next {
			display: none;
		}
	}
	@media (orientation: landscape) and (max-height: 440px) {
		.info,
		.after {
			display: none;
		}
	}
	.menu-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(5, 10, 21, 0.6);
		z-index: 40;
	}
	.menu {
		position: fixed;
		top: 4rem;
		right: 0.9rem;
		z-index: 41;
		width: min(20rem, calc(100vw - 1.8rem));
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 1rem;
		border-radius: var(--r-lg);
		background: var(--navy-850);
		box-shadow: 0 16px 50px rgba(0, 0, 0, 0.5);
	}
	.menu p {
		margin: 0 0 0.25rem;
	}
	.menu .btn {
		padding: 0.85rem;
	}
	.menu .warn {
		color: var(--gold);
		font-size: 0.9rem;
	}
	.scorer {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		line-height: 1.15;
		font-size: 0.95rem;
	}
	.scorer .muted {
		font-size: 0.75rem;
	}
	.scorer.open strong {
		color: var(--gold);
	}
	.scorer-note {
		margin: 0.25rem 0 0;
		font-size: 1.1rem;
		color: var(--text-2);
	}
	.who {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.who h2 {
		margin-top: 0.75rem;
	}
	.countdown {
		margin: 1.25rem auto 0;
		width: min(26rem, 80%);
		height: 0.4rem;
		border-radius: 99px;
		background: var(--navy-800);
		overflow: hidden;
	}
	.countdown span {
		display: block;
		height: 100%;
		background: var(--blue);
		transition: width 0.25s linear;
	}
	.overlay {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgba(5, 10, 21, 0.92);
		animation: fade 0.25s ease both;
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(1.2rem);
		}
	}
	.win > * {
		animation: rise 0.45s var(--ease) both;
	}
	.win > :nth-child(3) {
		animation-delay: 0.08s;
	}
	.win > :nth-child(n + 4) {
		animation-delay: 0.16s;
	}
	.win {
		text-align: center;
		padding: 2rem;
	}
	.win h1 {
		font-size: clamp(2.4rem, 6vw, 4.5rem);
		font-weight: 880;
		font-stretch: var(--w-title);
		letter-spacing: -0.03em;
		color: var(--gold);
		margin: 0.25rem 0;
	}
	.result {
		font-size: 4rem;
		font-weight: 800;
		margin: 0;
	}
	.actions {
		display: flex;
		gap: 1rem;
		justify-content: center;
		margin-top: 1.5rem;
		flex-wrap: wrap;
	}
	.actions .btn {
		padding: 1rem 1.5rem;
		font-size: 1.15rem;
	}
</style>
