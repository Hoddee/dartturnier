<script lang="ts" module>
	/** Was gerade passiert ist; wird auf der Karte des Werfers gezeigt. */
	export type Moment =
		| { kind: 'bust'; slot: 0 | 1; reason: string }
		| { kind: 'max'; slot: 0 | 1 }
		| { kind: 'leg'; slot: 0 | 1; legs: [number, number]; finish: number };
</script>

<script lang="ts">
	import { fade } from 'svelte/transition';
	import { checkoutLabels } from '$lib/engine/checkout';
	import { formatDart } from '$lib/engine/dart';
	import { threeDartAverage } from '$lib/engine/match';
	import type { MatchState, PlayerSlot } from '$lib/engine/types';
	import { formatAverage } from '$lib/logic/derive';
	import Avatar from '$lib/components/Avatar.svelte';

	interface Props {
		state: MatchState;
		names: [string, string];
		ids?: [string | null, string | null];
		moment?: Moment | null;
		/** Gerade zurückgenommener Dart: Dieses Feld ist wieder dran. */
		undone?: { slot: 0 | 1; dart: number } | null;
	}
	let { state: game, names, ids = [null, null], moment = null, undone = null }: Props = $props();

	/**
	 * Kartenmaße für die Schriftgrößen. Bewusst gemessen statt mit Container-Einheiten (cqw/cqh):
	 * iPads mit iPadOS 15 kennen die nicht und zeigten den Rest winzig an.
	 */
	let scoreW = $state(0);
	let scoreH = $state(0);
	const cardW = $state([0, 0]);
	const cardH = $state([0, 0]);
	const px = (w: number, h: number) => (w && h ? `--w:${w}px;--h:${h}px` : undefined);

	function lastVisit(slot: PlayerSlot) {
		return [...game.visits].reverse().find((v) => v.player === slot && v.leg === game.currentLeg) ?? null;
	}
</script>

<div class="score" bind:clientWidth={scoreW} bind:clientHeight={scoreH}>
	{#each [0, 1] as const as slot (slot)}
		{@const active = !game.finished && game.currentPlayer === slot}
		{@const rest = game.remaining[slot]}
		{@const co = active ? checkoutLabels(rest, 3 - game.currentVisit.length) : null}
		{@const lv = lastVisit(slot)}
		<section
			class="p"
			class:active
			class:on-blue={active}
			class:wide={cardW[slot] >= cardH[slot] * 1.66}
			style={px(cardW[slot], cardH[slot])}
			bind:clientWidth={cardW[slot]}
			bind:clientHeight={cardH[slot]}
		>
			<div class="in">
			<div class="top">
				{#if ids[slot]}<Avatar playerId={ids[slot]} size={2.4} />{/if}
				<h2>{names[slot]}</h2>
				<span class="legs num" title="Gewonnene Legs">{game.legsWon[slot]}</span>
			</div>
			{#key rest}<div class="rest num">{rest}</div>{/key}
			<div class="visit">
				{#if active}
					{#each [0, 1, 2] as i (i)}
						<span
							class="slot num"
							class:filled={game.currentVisit[i]}
							class:undone={undone?.slot === slot && undone.dart === i}
						>
							{game.currentVisit[i] ? formatDart(game.currentVisit[i]) : ''}
						</span>
					{/each}
				{:else if lv}
					{#each [0, 1, 2] as i (i)}
						<span class="slot num" class:old={lv.darts[i]}>{lv.darts[i] ? formatDart(lv.darts[i]) : ''}</span>
					{/each}
					<strong class="sum num" class:bust={lv.bust}>{lv.bust ? 'Bust' : lv.points}</strong>
				{/if}
			</div>
			<div class="foot">
				<span class="num">Ø {formatAverage(threeDartAverage(game.stats[slot]))}</span>
				{#if co}<span class="co num">{co.join(' · ')}</span>{/if}
			</div>
			</div>
			{#if moment && moment.kind !== 'leg' && moment.slot === slot}
				<div class="moment {moment.kind}" role="status" out:fade={{ duration: 200 }}>
					{#if moment.kind === 'max'}
						<span class="big num" aria-label="180">{#each '180' as c, i (i)}<i style="--i:{i}">{c}</i>{/each}</span>
					{:else}
						<span class="big">Bust</span>
						<span class="why">{moment.reason}</span>
					{/if}
				</div>
			{/if}
		</section>
	{/each}
	{#if moment?.kind === 'leg'}
		<div class="moment leg" role="status" style={px(scoreW, scoreH)} out:fade={{ duration: 200 }}>
			<Avatar playerId={ids[moment.slot]} size={3.6} />
			<span class="who">{names[moment.slot]}</span>
			<span class="big num">{moment.legs[0]} : {moment.legs[1]}</span>
			<span class="why">Leg gewonnen{moment.finish >= 100 ? ` · ${moment.finish} Finish` : ''}</span>
		</div>
	{/if}
</div>

<style>
	.score {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-template-rows: minmax(0, 1fr);
		gap: 0.6rem;
		position: relative;
		height: 30dvh;
	}
	.p {
		position: relative;
		overflow: hidden;
		background: var(--navy-850);
		border-radius: var(--r-lg);
		padding: 0.7rem 1rem;
		min-width: 0;
		min-height: 0;
		transition: background 0.25s;
	}
	.p.active {
		background: var(--blue-strong);
	}
	.in {
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	h2 {
		margin: 0;
		flex: 1;
		font-size: 1.35rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.legs {
		font-size: 2rem;
		font-weight: 700;
		line-height: 1;
		padding: 0.15rem 0.6rem;
		border-radius: var(--r-sm);
		background: rgba(5, 10, 21, 0.4);
	}
	.p:not(.active) .rest {
		color: var(--text-2);
	}
	.rest {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		/* so groß, wie die Karte es hergibt */
		font-size: min(var(--h, 30vh) - 10.4rem, (var(--w, 40vw) - 2rem) * 0.42, 11rem);
		font-weight: 850;
		letter-spacing: -0.02em;
		line-height: 0.95;
		transform-origin: left center;
		animation: tick 0.22s var(--ease);
	}
	@keyframes tick {
		from {
			opacity: 0.35;
			transform: translateY(0.12em);
		}
	}
	.visit {
		display: flex;
		gap: 0.4rem;
		height: 2.5rem;
		align-items: center;
	}
	.slot {
		flex: 1;
		max-width: 5.5rem;
		height: 2.5rem;
		display: grid;
		place-items: center;
		border-radius: var(--r-sm);
		background: rgba(5, 10, 21, 0.28);
		font-size: 1.4rem;
		font-weight: 700;
	}
	.slot.filled {
		background: #fff;
		color: var(--blue-deep);
		animation: land 0.2s var(--ease);
	}
	@keyframes land {
		from {
			transform: scale(1.18);
		}
	}
	.slot.old {
		background: var(--navy-800);
		color: var(--text-2);
	}
	.slot.undone {
		box-shadow: inset 0 0 0 3px var(--gold);
	}
	.sum {
		margin-left: auto;
		font-size: 1.9rem;
		font-weight: 800;
		line-height: 1;
	}

	/* ---------- Bust, 180 und Leggewinn ---------- */
	.moment {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		text-align: center;
		pointer-events: none;
		border-radius: var(--r-lg);
		animation: wipe 0.32s var(--ease) both;
	}
	@keyframes wipe {
		from {
			clip-path: inset(0 100% 0 0 round 20px);
		}
		to {
			clip-path: inset(0 0 0 0 round 20px);
		}
	}
	.moment .big {
		font-size: min(var(--h, 30vh) * 0.46, var(--w, 40vw) * 0.32);
		font-weight: 880;
		line-height: 0.95;
		letter-spacing: -0.02em;
	}
	.moment .why {
		font-size: 1.25rem;
		font-weight: 650;
	}
	.moment.bust {
		background: #c81f2b;
		color: #fff;
	}
	.moment.max {
		background: var(--gold);
		color: #1d1500;
	}
	.moment.max .big {
		font-size: min(var(--h, 30vh) * 0.78, var(--w, 40vw) * 0.52);
	}
	.moment.max i {
		display: inline-block;
		font-style: normal;
		animation: stamp 0.35s var(--ease) calc(0.12s + var(--i) * 0.11s) both;
	}
	@keyframes stamp {
		from {
			opacity: 0;
			transform: scale(1.7);
		}
	}
	.moment.leg {
		background: #14703f;
	}
	.moment.leg .big {
		font-size: min(var(--h, 30vh) * 0.34, var(--w, 40vw) * 0.3);
	}
	.moment .who {
		font-size: 1.7rem;
		font-weight: 800;
		max-width: 92%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sum.bust {
		color: #ff8a91;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.3rem;
		color: var(--text-2);
		font-size: 1.05rem;
	}
	.co {
		padding: 0.1rem 0.55rem;
		border-radius: var(--r-sm);
		background: #0c5c37;
		color: #d6ffe8;
		font-weight: 700;
		font-size: 1.25rem;
	}

	/* Breite Karte (Tablet quer): Rest groß links, Darts und Schnitt rechts daneben */
	.wide .in {
		display: grid;
		grid-template: auto minmax(0, 1fr) auto / auto minmax(0, 1fr);
		column-gap: 1.2rem;
	}
	.wide .top {
		grid-column: 1 / -1;
	}
	.wide .rest {
		grid-area: 2 / 1 / 4 / 2;
		min-width: 1.45em;
		font-size: min(var(--h, 30vh) - 5rem, (var(--w, 40vw) - 2rem) * 0.31, 13rem);
	}
	.wide .visit {
		align-self: end;
	}
</style>
