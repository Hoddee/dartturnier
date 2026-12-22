<script lang="ts">
	import { holds } from '$lib/data/holds.svelte';
	import { store } from '$lib/data/store.svelte';
	import { currentMatchForBoard, formatTime, matchState, nameOf, plannedStart, roundLabel, upcomingForBoard, formatAverage } from '$lib/logic/derive';
	import { checkoutLabels } from '$lib/engine/checkout';
	import { formatDart } from '$lib/engine/dart';
	import { threeDartAverage } from '$lib/engine/match';
	import { onDestroy } from 'svelte';
	import Avatar from './Avatar.svelte';
	import Roll from './Roll.svelte';

	interface Props {
		board: number;
		/** Große Darstellung für den Fernseher */
		large?: boolean;
	}
	let { board, large = false }: Props = $props();

	const current = $derived(currentMatchForBoard(store.data.matches, board));

	const heldId = $derived(holds.byBoard[board] ?? null);
	onDestroy(() => clearTimeout(legTimer));

	const held = $derived(heldId ? (store.data.matches.find((m) => m.id === heldId) ?? null) : null);
	const match = $derived(held ?? current);
	const finishedHold = $derived(!!held && held.status === 'finished');
	const next = $derived(upcomingForBoard(store.data.matches, board, 1)[0] ?? null);
	const ms = $derived(match ? matchState(match, store.data.dartsByMatch[match.id]) : null);
	const players = $derived(store.view.players);
	const placeholders = $derived(store.view.placeholders);
	const live = $derived(match?.status === 'live' && match.first_thrower_set);

	// Leg gewonnen: Spielerfeld kurz aufleuchten lassen
	let legFlash = $state<0 | 1 | null>(null);
	let legTimer: ReturnType<typeof setTimeout> | undefined;
	let lastLegs: { id: string; legs: [number, number] } | null = null;
	$effect(() => {
		if (!match || !ms) return;
		const legs: [number, number] = [ms.legsWon[0], ms.legsWon[1]];
		if (lastLegs && lastLegs.id === match.id) {
			const slot = legs[0] > lastLegs.legs[0] ? 0 : legs[1] > lastLegs.legs[1] ? 1 : null;
			if (slot !== null && !ms.finished) {
				legFlash = slot;
				clearTimeout(legTimer);
				legTimer = setTimeout(() => (legFlash = null), 2600);
			}
		}
		lastLegs = { id: match.id, legs };
	});

	function lastVisitText(slot: 0 | 1): string {
		if (!ms) return '';
		const v = [...ms.visits].reverse().find((x) => x.player === slot && x.leg === ms!.currentLeg);
		if (!v) return '';
		return v.bust ? 'Bust' : String(v.points);
	}
</script>

<article class="board" class:large class:live>
	{#if match && !large}
		<a class="open" href="/spiel/{match.id}" aria-label="Spiel öffnen: {nameOf(players, match.player_a)} gegen {nameOf(players, match.player_b)}"></a>
	{/if}
	<header>
		<span class="label">Scheibe {board}</span>
		{#if match}
			<span class="round">{roundLabel(match)}</span>
			{#if finishedHold}
				<span class="status done">Beendet</span>
			{:else if live}
				<span class="status"><span class="live-dot"></span> Live</span>
			{:else if match.status === 'live'}
				<span class="status muted">Ausbullen</span>
			{:else}
				<span class="status muted">Als Nächstes{#if plannedStart(match, store.data.settings, store.data.matches)}, {formatTime(plannedStart(match, store.data.settings, store.data.matches))}{/if}</span>
			{/if}
		{/if}
	</header>

	{#if match && ms}
		{@const turn = finishedHold ? (match.winner_id === match.player_b ? 1 : 0) : ms.currentPlayer}
		<div class="players">
			<!-- blaue Fläche wandert zum Werfer, nach dem Spiel golden zum Sieger -->
			{#if live || finishedHold}<span class="turn" class:right={turn === 1} class:gold={finishedHold} aria-hidden="true"></span>{/if}
			{#each [0, 1] as const as slot (slot)}
				{@const pid = slot === 0 ? match.player_a : match.player_b}
				{@const active = live && !ms.finished && ms.currentPlayer === slot}
				{@const rest = ms.remaining[slot]}
				{@const co = active && rest <= 170 ? checkoutLabels(rest, 3 - ms.currentVisit.length) : null}
				{@const won = finishedHold && match.winner_id === pid}
				<div class="player" class:active class:on-blue={active} class:legwon={legFlash === slot} class:won class:lost={finishedHold && !won}>
					<div class="name-row">
						<Avatar playerId={pid} size={large ? 3 : 2.2} />
						<span class="name">{nameOf(players, pid)}</span>
						<span class="legs num" aria-label="Legs">{finishedHold ? (slot === 0 ? match.legs_a : match.legs_b) : ms.legsWon[slot]}</span>
					</div>
					{#if finishedHold}
						<div class="rest num result">{won ? 'Sieg' : ''}</div>
					{:else if !live}
						{@const ready = slot === 0 ? match.ready_a : match.ready_b}
						<div class="waiting" class:ready>{ready ? 'Bereit' : 'Noch nicht bereit'}</div>
					{:else}
						<div class="rest num"><Roll value={rest} /></div>
					{/if}
					{#if legFlash === slot}<div class="legbadge num">Leg gewonnen</div>{/if}
					<div class="meta" class:hidden={!live && !finishedHold}>
						<span class="num">Ø {formatAverage(threeDartAverage(ms.stats[slot]))}</span>
						{#if active && ms.currentVisit.length}
							<span class="visit num">
								{#each ms.currentVisit as d, i (i)}<span>{formatDart(d)}</span>{/each}
							</span>
						{:else if lastVisitText(slot)}
							<span class="muted">zuletzt {lastVisitText(slot)}</span>
						{/if}
					</div>
					{#if co}
						<div class="checkout num">{co.join(' · ')}</div>
					{/if}
				</div>
			{/each}
		</div>
		<footer class="muted">
			<span>First to {match.legs_to_win}{#if !finishedHold}{" "}· Leg {ms.currentLeg + 1}{/if}</span>
			<span class="scorer">Zähler: {match.scorer_id ? nameOf(players, match.scorer_id) : 'offen'}</span>
		</footer>
	{:else}
		<div class="idle">
			{#if next}
				<p class="muted">Als Nächstes</p>
				<p class="next">
					{nameOf(players, next.player_a, placeholders[next.id]?.[0] ?? 'offen')} <span class="muted">gegen</span>
					{nameOf(players, next.player_b, placeholders[next.id]?.[1] ?? 'offen')}
				</p>
			{:else}
				<p class="muted">Keine Spiele mehr auf dieser Scheibe</p>
			{/if}
		</div>
	{/if}
</article>

<style>
	.open {
		position: absolute;
		inset: 0;
		z-index: 2;
		border-radius: inherit;
		-webkit-tap-highlight-color: transparent;
	}
	.open:active {
		background: rgba(127, 176, 255, 0.08);
	}
	.board {
		position: relative;
		display: flex;
		flex-direction: column;
		background: var(--navy-850);
		border-radius: var(--r-lg);
		overflow: hidden;
		min-height: 15rem;
	}
	@media (max-width: 600px) {
		.board {
			min-height: 0;
		}
	}
	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		padding: 0.8rem 1.1rem 0.7rem;
		font-size: 0.9rem;
	}
	.label {
		font-weight: 800;
		font-stretch: 108%;
		font-size: 1.08em;
		white-space: nowrap;
	}
	.round {
		color: var(--text-2);
		white-space: nowrap;
	}
	.status {
		margin-left: auto;
		white-space: nowrap;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		font-weight: 600;
	}
	.players {
		position: relative;
		overflow: hidden;
		display: grid;
		grid-template-columns: 1fr 1fr;
		flex: 1;
		background: var(--navy-800);
	}
	/* schräg geschnitten wie ein Feld der Dartscheibe */
	.turn {
		position: absolute;
		inset-block: 0;
		left: -10%;
		width: 60%;
		background: var(--blue-strong);
		transform: skewX(-7deg);
		transition: transform 0.55s var(--ease);
	}
	.turn.right {
		transform: translateX(100%) skewX(-7deg);
	}
	.turn.gold {
		background: var(--gold);
	}
	.player {
		position: relative;
		min-width: 0;
		padding: 1rem 1.1rem 0.9rem;
	}
	.player + .player {
		padding-left: 1.5rem;
	}
	.name-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.player.legwon {
		animation: legglow 2.6s ease-out;
	}
	.player.legwon .legs {
		animation: legpop 0.7s cubic-bezier(0.2, 1.6, 0.4, 1);
		background: var(--gold);
		color: var(--navy-950);
	}
	.legbadge {
		position: absolute;
		right: 0.8rem;
		bottom: 0.7rem;
		padding: 0.15rem 0.6rem;
		border-radius: var(--r-sm);
		background: var(--gold);
		color: var(--navy-950);
		font-weight: 700;
		animation: legpop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes legglow {
		0% {
			box-shadow: inset 0 0 0 3px var(--gold), inset 0 0 60px rgba(255, 204, 77, 0.5);
		}
		100% {
			box-shadow: inset 0 0 0 0 transparent;
		}
	}
	@keyframes legpop {
		0% {
			transform: scale(0.3);
		}
		60% {
			transform: scale(1.35);
		}
		100% {
			transform: scale(1);
		}
	}
	.player.won {
		--text: #1d1500;
		--text-2: #4d3c05;
		--muted: #4d3c05;
		color: var(--text);
	}
	.player.won .legs {
		background: #1d1500;
		color: var(--gold);
	}
	.player.lost {
		opacity: 0.55;
	}
	.result {
		min-height: 1em;
	}
	.status.done {
		color: var(--gold);
	}
	.waiting {
		margin: 0.9rem 0 0.4rem;
		font-size: 1.05rem;
		color: var(--muted);
	}
	.waiting.ready {
		color: #6be7a6;
		font-weight: 600;
	}
	.large .waiting {
		font-size: 1.35rem;
	}
	.meta.hidden {
		display: none;
	}
	@media (max-width: 480px) {
		.name-row :global(.avatar) {
			display: none;
		}
	}
	.name {
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		flex: 1;
	}
	.legs {
		font-size: 1.6rem;
		font-weight: 700;
		line-height: 1;
		min-width: 1.6rem;
		text-align: center;
		padding: 0.1rem 0.35rem;
		border-radius: var(--r-sm);
		background: rgba(5, 10, 21, 0.45);
	}
	.rest {
		font-size: 5rem;
		font-weight: 800;
		line-height: 0.95;
		margin: 0.5rem 0 0.35rem;
		letter-spacing: -0.02em;
	}
	.player:not(.active) .rest {
		color: var(--muted);
	}
	.player.won .rest {
		color: var(--text);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		font-size: 0.95rem;
		color: var(--text-2);
	}
	.visit {
		display: inline-flex;
		gap: 0.35rem;
		font-weight: 600;
		color: var(--text);
	}
	.checkout {
		margin-top: 0.45rem;
		display: inline-block;
		padding: 0.15rem 0.55rem;
		border-radius: var(--r-sm);
		background: #0c5c37;
		color: #d6ffe8;
		font-weight: 600;
		font-size: 1.05rem;
	}
	footer {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
		padding: 0.6rem 1.1rem 0.7rem;
		font-size: 0.85rem;
	}
	.idle {
		flex: 1;
		display: grid;
		place-content: center;
		text-align: center;
		padding: 1rem;
	}
	.idle p {
		margin: 0.15rem 0;
	}
	.next {
		font-size: 1.15rem;
		font-weight: 600;
	}

	.large .rest {
		font-size: 7.2rem;
	}
	.large .name {
		font-size: 1.5rem;
	}
	.large .legs {
		font-size: 2.2rem;
	}
	.large .meta {
		font-size: 1.15rem;
	}
	.large header {
		font-size: 1.1rem;
	}
	.large .checkout {
		font-size: 1.35rem;
	}

	@media (max-width: 480px) {
		.rest {
			font-size: 4.4rem;
		}
		.player {
			padding: 0.8rem 0.9rem;
		}
		.player + .player {
			padding-left: 1.25rem;
		}
	}
</style>
