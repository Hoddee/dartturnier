<script lang="ts">
	/**
	 * Einblendung für 180er und High Finishes.
	 *
	 * Ablauf am Fernseher ('stage'): Die Scheibe dreht sich herein, die wirklich geworfenen Darts
	 * schlagen nacheinander in ihren Feldern ein und der Zähler läuft mit (180: hoch, Finish: der Rest
	 * herunter auf 0). Dann schlägt die Zahl ein, mit Druckwelle, Lichtstrahlen, Funken und Konfetti.
	 * Am Handy ('toast') läuft dieselbe Idee klein als Karte, die nichts verdeckt.
	 *
	 * Zum Ansehen: ?test=180 oder ?test=finish an die Adresse hängen (/tv oder Startseite).
	 */
	import { onDestroy, untrack } from 'svelte';
	import Avatar from './Avatar.svelte';
	import { store } from '$lib/data/store.svelte';
	import { allHighlights, type Highlight } from '$lib/logic/highlights';
	import { nameOf } from '$lib/logic/derive';
	import { dartScore, formatDart } from '$lib/engine/dart';
	import DartboardFx from '$lib/fx/DartboardFx.svelte';
	import { Particles } from '$lib/fx/particles';

	interface Props {
		variant?: 'stage' | 'toast';
	}
	let { variant = 'stage' }: Props = $props();

	/** Ältere Einblendungen verfallen, damit sich bei vielen 180ern nichts ewig staut */
	const MAX_AGE_MS = 25000;
	const T = $derived(
		variant === 'stage'
			? { first: 850, gap: 620, slam: 650, hold: 4600, out: 500 }
			: { first: 350, gap: 330, slam: 380, hold: 4200, out: 300 }
	);
	const COLORS = {
		'180': ['#ffd76a', '#ff4f5a', '#ffffff', '#ec2330'],
		finish: ['#5ee6a0', '#ffffff', '#ffd76a', '#22a865']
	};

	let seen: Set<string> | null = null;
	let queue = $state.raw<(Highlight & { at: number })[]>([]);
	let current = $state.raw<Highlight | null>(null);
	/** So viele Darts stecken schon */
	let landed = $state(0);
	let slam = $state(false);
	let leaving = $state(false);
	let canvas = $state<HTMLCanvasElement>();
	let fx: Particles | null = null;
	let timers: ReturnType<typeof setTimeout>[] = [];

	const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	function testHighlight(): Highlight | null {
		const t = new URLSearchParams(location.search).get('test');
		if (t !== '180' && t !== 'finish') return null;
		const t20 = { segment: 20, multiplier: 3 } as const;
		return {
			key: 'test',
			kind: t,
			value: t === '180' ? 180 : 141,
			playerId: store.data.players[0]?.id ?? '',
			matchId: '',
			board: 1,
			darts: t === '180' ? [t20, t20, t20] : [t20, { segment: 19, multiplier: 3 }, { segment: 12, multiplier: 2 }]
		};
	}

	// Neue Höhepunkte erkennen; beim ersten Laden alles Bestehende als "schon gesehen" merken
	$effect(() => {
		if (store.status !== 'ready') return;
		const found = allHighlights(store.data);
		untrack(() => {
			if (!seen) {
				seen = new Set(found.map((h) => h.key));
				const test = testHighlight();
				if (test) queue = [{ ...test, at: Date.now() }];
				return;
			}
			const now = new Set(found.map((h) => h.key));
			const fresh = found.filter((h) => !seen!.has(h.key));
			// Rückgängig gemacht: vergessen und nicht mehr zeigen, damit ein echter Treffer danach wieder zählt
			queue = [...queue.filter((h) => h.key === 'test' || now.has(h.key)), ...fresh.map((h) => ({ ...h, at: Date.now() }))];
			seen = now;
		});
	});

	$effect(() => {
		if (current || queue.length === 0) return;
		const valid = queue.filter((h) => Date.now() - h.at < MAX_AGE_MS);
		queue = valid.slice(1);
		if (valid.length) play(valid[0]);
	});

	const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

	function play(h: Highlight) {
		timers.forEach(clearTimeout);
		timers = [];
		current = h;
		leaving = false;
		const calm = reduced();
		landed = calm ? h.darts.length : 0;
		slam = calm;
		const slamAt = calm ? 0 : T.first + (h.darts.length - 1) * T.gap + T.slam;
		if (!calm) {
			h.darts.forEach((_, i) => after(T.first + i * T.gap, () => (landed = i + 1)));
			after(slamAt, () => {
				slam = true;
				celebrate(h);
			});
		}
		after(slamAt + T.hold, () => (leaving = true));
		after(slamAt + T.hold + T.out, () => {
			fx?.stop();
			fx = null;
			current = null;
		});
	}

	function celebrate(h: Highlight) {
		if (!canvas) return;
		const c = COLORS[h.kind];
		fx = new Particles(canvas);
		if (variant === 'toast') {
			fx.burst(0.75, 0.45, 36, c, 0.8);
			return;
		}
		fx.burst(0.5, 0.45, 130, c);
		after(260, () => {
			fx?.cannon(0, 1, -58, 55, c);
			fx?.cannon(1, 1, -122, 55, c);
		});
		after(1300, () => {
			fx?.cannon(0, 1, -66, 35, c);
			fx?.cannon(1, 1, -114, 35, c);
		});
	}

	onDestroy(() => {
		timers.forEach(clearTimeout);
		fx?.stop();
	});

	const players = $derived(store.view.players);
	const thrown = $derived(current ? current.darts.slice(0, landed).reduce((n, d) => n + dartScore(d), 0) : 0);
	/** 180: Punkte zählen hoch. Finish: Rest zählt herunter. */
	const counter = $derived(current?.kind === 'finish' ? current.value - thrown : thrown);
</script>

{#if current}
	{@const h = current}
	{@const title = h.kind === '180' ? 'Maximum' : 'High Finish'}
	{#key h}
		{#if variant === 'stage'}
			<div class="stage k-{h.kind}" class:slam class:leaving>
				<p class="sr-only" role="status">{title} {h.value}: {nameOf(players, h.playerId)}</p>
				<div class="scene" aria-hidden="true">
					<div class="rays"></div>
					<!-- zwei gleiche Animationen im Wechsel, damit der Ruck bei jedem Dart neu startet -->
					<div class="camera" class:impact-a={landed % 2 === 1} class:impact-b={landed > 0 && landed % 2 === 0}>
						<div class="board-in">
							<div class="disc"><DartboardFx darts={h.darts} {landed} /></div>
						</div>
					</div>

					<div class="tally">
						<span class="lbl">{h.kind === 'finish' ? 'Rest' : 'Aufnahme'}</span>
						{#key counter}<span class="count num">{counter}</span>{/key}
						<span class="chips num">
							{#each h.darts as d, i (i)}<span class:on={i < landed}>{formatDart(d)}</span>{/each}
						</span>
					</div>

					{#if slam}
						<div class="flash"></div>
						<div class="ring"></div>
						<div class="ring two"></div>
						<div class="ring three"></div>
						<div class="big">
							<p class="kind">{title}</p>
							<p class="value num">
								{#each String(h.value).split('') as z, i (i)}<span style="--i: {i}" data-z={z}>{z}</span>{/each}
							</p>
							<div class="who">
								<div class="face"><Avatar playerId={h.playerId} size={5} ring /></div>
								<div>
									<p class="name">{nameOf(players, h.playerId)}</p>
									<p class="sub num">
										{h.darts.map(formatDart).join('  ')}{#if h.board}<span>Scheibe {h.board}</span>{/if}
									</p>
								</div>
							</div>
						</div>
					{/if}
					<canvas bind:this={canvas}></canvas>
				</div>
			</div>
		{:else}
			<a class="toast k-{h.kind}" class:slam class:leaving href={h.matchId ? `/spiel/${h.matchId}` : undefined} aria-live="polite">
				<span class="shine" aria-hidden="true"></span>
				<Avatar playerId={h.playerId} size={2.9} />
				<span class="t-txt">
					<strong>{nameOf(players, h.playerId)}</strong>
					<span class="t-chips num" aria-hidden="true">
						{#each h.darts as d, i (i)}<span class:on={i < landed}>{formatDart(d)}</span>{/each}
					</span>
					<span class="t-sub">{title}{#if h.board}{" "}auf Scheibe {h.board}{/if}</span>
				</span>
				{#key slam ? 'slam' : counter}
					<span class="t-val num" class:done={slam}>{slam ? h.value : counter}</span>
				{/key}
				<canvas bind:this={canvas} aria-hidden="true"></canvas>
			</a>
		{/if}
	{/key}
{/if}

<style>
	.k-180 {
		--a1: #ec2330;
		--a2: #ffd76a;
		--glow: rgba(236, 35, 48, 0.55);
		--fill: linear-gradient(180deg, #fff6d8 8%, #ffd76a 40%, #ff7a3c 62%, #d3131f 92%);
	}
	.k-finish {
		--a1: #22a865;
		--a2: #5ee6a0;
		--glow: rgba(34, 168, 101, 0.5);
		--fill: linear-gradient(180deg, #ffffff 8%, #b9ffd9 38%, #3fd58b 64%, #0f7d47 94%);
	}

	/* ---------- Fernseher ---------- */
	.stage {
		/* 1u = 1/100 eines 16:9-Bilds: sieht auf jeder Auflösung gleich aus */
		--u: min(1vw, 1.7778vh);
		position: fixed;
		inset: 0;
		z-index: 50;
		overflow: hidden;
		background: radial-gradient(circle at 50% 45%, #12305d 0%, #050d1b 62%);
		animation: fade 0.3s ease-out;
		transition: opacity 0.5s ease-in;
	}
	.stage.leaving {
		opacity: 0;
	}
	.stage.leaving .big {
		transform: scale(1.25);
	}
	.scene,
	.scene > * {
		position: absolute;
		inset: 0;
	}
	.stage.slam .scene {
		animation: shake 0.5s linear;
	}
	canvas {
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	/* Scheibe */
	.camera {
		display: grid;
		place-items: center;
		perspective: calc(90 * var(--u));
	}
	.camera.impact-a {
		animation: knock 0.32s 0.22s ease-out;
	}
	.camera.impact-b {
		animation: knock-b 0.32s 0.22s ease-out;
	}
	.board-in {
		animation: board-in 0.8s cubic-bezier(0.15, 0.9, 0.25, 1);
	}
	.disc {
		width: calc(47 * var(--u));
		height: calc(47 * var(--u));
		translate: calc(-14 * var(--u)) 0;
		filter: drop-shadow(0 calc(1.5 * var(--u)) calc(2 * var(--u)) rgba(0, 0, 0, 0.6));
		transition:
			translate 0.55s cubic-bezier(0.2, 0.9, 0.2, 1),
			scale 0.55s cubic-bezier(0.2, 0.9, 0.2, 1),
			opacity 0.55s;
	}
	.slam .disc {
		translate: 0 0;
		scale: 2.1;
		opacity: 0.17;
	}

	/* Zähler rechts neben der Scheibe */
	.scene > .tally {
		inset: 50% auto auto 62%;
		translate: 0 -50%;
		display: grid;
		justify-items: start;
		transition: opacity 0.18s;
	}
	.slam .tally {
		opacity: 0;
	}
	.lbl {
		font-size: calc(2.4 * var(--u));
		font-weight: 600;
		color: var(--text-2);
	}
	.count {
		font-size: calc(17 * var(--u));
		line-height: 0.95;
		font-weight: 800;
		animation: tick 0.3s 0.2s cubic-bezier(0.2, 1.7, 0.4, 1) backwards;
	}
	.chips {
		display: flex;
		gap: calc(0.8 * var(--u));
		margin-top: calc(1 * var(--u));
		font-size: calc(2.8 * var(--u));
		font-weight: 700;
	}
	.chips span {
		padding: calc(0.2 * var(--u)) calc(1.3 * var(--u));
		border-radius: calc(0.7 * var(--u));
		background: rgba(255, 255, 255, 0.08);
		color: transparent;
	}
	.chips .on {
		background: var(--a1);
		color: #fff;
		animation: tick 0.3s 0.2s cubic-bezier(0.2, 1.7, 0.4, 1) backwards;
	}

	/* Einschlag */
	.scene > .rays {
		inset: 50% auto auto 50%;
		width: calc(150 * var(--u));
		height: calc(150 * var(--u));
		margin: calc(-75 * var(--u)) 0 0 calc(-75 * var(--u));
		background: repeating-conic-gradient(var(--glow) 0deg 7deg, transparent 7deg 20deg);
		mask-image: radial-gradient(circle, #000 5%, transparent 62%);
		-webkit-mask-image: radial-gradient(circle, #000 5%, transparent 62%);
		opacity: 0;
		transition: opacity 0.35s;
	}
	.slam .rays {
		opacity: 0.75;
		animation: spin 26s linear infinite;
	}
	.flash {
		background: #fff;
		opacity: 0;
		animation: flash 0.45s ease-out;
	}
	.scene > .ring {
		inset: 47% auto auto 50%;
		width: calc(30 * var(--u));
		height: calc(30 * var(--u));
		margin: calc(-15 * var(--u)) 0 0 calc(-15 * var(--u));
		border-radius: 50%;
		border: calc(1.2 * var(--u)) solid var(--a2);
		opacity: 0;
		animation: ring 0.95s cubic-bezier(0.1, 0.7, 0.3, 1);
	}
	.scene > .ring.two {
		border-color: #fff;
		border-width: calc(0.4 * var(--u));
		animation-delay: 0.1s;
	}
	.scene > .ring.three {
		border-color: var(--a1);
		animation-delay: 0.22s;
	}
	.big {
		display: grid;
		align-content: center;
		justify-items: center;
		transition: transform 0.5s ease-in;
	}
	.big p {
		margin: 0;
	}
	.kind {
		font-size: calc(4.4 * var(--u));
		line-height: 1;
		font-weight: 700;
		color: #fff;
		animation: drop 0.5s 0.25s cubic-bezier(0.2, 1.3, 0.4, 1) backwards;
	}
	.value {
		display: flex;
		font-size: calc(31 * var(--u));
		line-height: 0.88;
		font-weight: 800;
		filter: drop-shadow(0 0 calc(2.2 * var(--u)) var(--glow));
	}
	.value span {
		position: relative;
		background: var(--fill);
		background-clip: text;
		-webkit-background-clip: text;
		color: transparent;
		padding: 0 calc(0.4 * var(--u));
		animation:
			digit 0.5s calc(var(--i) * 0.09s) cubic-bezier(0.15, 1.25, 0.35, 1) backwards,
			breathe 1.6s calc(0.9s + var(--i) * 0.12s) ease-in-out infinite;
	}
	/* Glanz, der über die Ziffern läuft */
	.value span::after {
		content: attr(data-z);
		position: absolute;
		inset: 0;
		padding: inherit;
		background: linear-gradient(110deg, transparent 42%, #fff 50%, transparent 58%) 160% 0 / 260% 100% no-repeat;
		background-clip: text;
		-webkit-background-clip: text;
		animation: sheen 2.1s calc(0.6s + var(--i) * 0.11s) ease-in-out infinite;
	}
	.who {
		display: flex;
		align-items: center;
		gap: calc(1.6 * var(--u));
		margin-top: calc(1.6 * var(--u));
		padding: calc(1 * var(--u)) calc(3.2 * var(--u)) calc(1 * var(--u)) calc(1.2 * var(--u));
		border-radius: 99em;
		background: rgba(5, 13, 27, 0.82);
		border: calc(0.2 * var(--u)) solid var(--a2);
		animation: bar-in 0.6s 0.45s cubic-bezier(0.15, 1, 0.3, 1) backwards;
	}
	.face :global(.avatar) {
		--s: calc(8 * var(--u)) !important;
	}
	.face {
		line-height: 0;
	}
	.name {
		font-size: calc(4 * var(--u));
		line-height: 1.1;
		font-weight: 700;
	}
	.sub {
		display: flex;
		gap: calc(1.6 * var(--u));
		font-size: calc(2.1 * var(--u));
		font-weight: 600;
		color: var(--a2);
		white-space: pre;
	}
	.sub span {
		color: var(--text-2);
	}

	/* ---------- Handy ---------- */
	.toast {
		position: fixed;
		z-index: 60;
		right: 1rem;
		bottom: 1rem;
		width: min(25rem, calc(100vw - 1.5rem));
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.75rem 1rem;
		overflow: hidden;
		border-radius: var(--r-lg);
		border: 2px solid var(--a2);
		background: linear-gradient(100deg, var(--navy-900) 35%, color-mix(in srgb, var(--a1) 55%, var(--navy-900)));
		box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
		color: var(--text);
		text-decoration: none;
		animation: toast-in 0.45s cubic-bezier(0.2, 1.3, 0.4, 1);
		transition:
			transform 0.3s ease-in,
			opacity 0.3s;
	}
	.toast.leaving {
		transform: translateY(130%);
		opacity: 0;
	}
	@media (max-width: 760px) {
		.toast {
			right: 0.75rem;
			bottom: calc(4.4rem + env(safe-area-inset-bottom));
		}
	}
	.toast canvas {
		position: absolute;
		inset: 0;
	}
	.shine {
		position: absolute;
		inset: 0;
		background: linear-gradient(110deg, transparent 40%, rgba(255, 255, 255, 0.45) 50%, transparent 60%);
		transform: translateX(-110%);
	}
	.slam .shine {
		animation: shine 0.9s ease-out;
	}
	.t-txt {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0.2rem;
		line-height: 1.2;
	}
	.t-txt strong {
		font-size: 1.1rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.t-sub {
		font-size: 0.85rem;
		color: var(--text-2);
	}
	.t-chips {
		display: flex;
		gap: 0.3rem;
		font-weight: 700;
	}
	.t-chips span {
		padding: 0 0.45rem;
		border-radius: var(--r-sm);
		background: rgba(255, 255, 255, 0.1);
		color: transparent;
	}
	.t-chips .on {
		background: var(--a1);
		color: #fff;
		animation: tick 0.3s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.t-val {
		font-size: 2.6rem;
		font-weight: 800;
		line-height: 1;
		animation: tick 0.28s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.t-val.done {
		font-size: 3.6rem;
		background: var(--fill);
		background-clip: text;
		-webkit-background-clip: text;
		color: transparent;
		animation: digit 0.5s cubic-bezier(0.15, 1.25, 0.35, 1);
	}

	/* ---------- Bewegungen (Grundzustand = fertig sichtbar, falls Animationen aus sind) ---------- */
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes board-in {
		from {
			transform: translateZ(calc(-60 * var(--u))) rotateY(-100deg) rotateZ(-70deg);
			opacity: 0;
		}
	}
	@keyframes knock {
		0% {
			transform: none;
		}
		25% {
			transform: translate(calc(-0.5 * var(--u)), calc(-0.9 * var(--u))) scale(0.978) rotate(-0.6deg);
		}
		60% {
			transform: translate(calc(0.2 * var(--u)), calc(0.3 * var(--u))) scale(1.006);
		}
	}
	@keyframes knock-b {
		0% {
			transform: none;
		}
		25% {
			transform: translate(calc(-0.5 * var(--u)), calc(-0.9 * var(--u))) scale(0.978) rotate(-0.6deg);
		}
		60% {
			transform: translate(calc(0.2 * var(--u)), calc(0.3 * var(--u))) scale(1.006);
		}
	}
	@keyframes tick {
		from {
			transform: scale(0.5);
			opacity: 0;
		}
	}
	@keyframes shake {
		0%,
		100% {
			transform: none;
		}
		15% {
			transform: translate(calc(-1.1 * var(--u)), calc(0.8 * var(--u))) rotate(-0.5deg);
		}
		30% {
			transform: translate(calc(1 * var(--u)), calc(-0.7 * var(--u))) rotate(0.4deg);
		}
		50% {
			transform: translate(calc(-0.6 * var(--u)), calc(-0.4 * var(--u)));
		}
		70% {
			transform: translate(calc(0.4 * var(--u)), calc(0.3 * var(--u)));
		}
	}
	@keyframes flash {
		from {
			opacity: 0.85;
		}
		to {
			opacity: 0;
		}
	}
	@keyframes ring {
		from {
			opacity: 1;
			transform: scale(0.2);
		}
		to {
			opacity: 0;
			transform: scale(4.4);
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes digit {
		from {
			transform: scale(4.5) rotate(-14deg);
			opacity: 0;
		}
		45% {
			opacity: 1;
		}
	}
	@keyframes breathe {
		50% {
			transform: translateY(-2%) scale(1.03);
		}
	}
	@keyframes sheen {
		45%,
		100% {
			background-position: -60% 0;
		}
	}
	@keyframes drop {
		from {
			transform: translateY(-160%);
			opacity: 0;
		}
	}
	@keyframes bar-in {
		from {
			clip-path: inset(0 50% 0 50% round 99em);
			transform: translateY(40%);
			opacity: 0;
		}
		to {
			clip-path: inset(0 0 0 0 round 99em);
		}
	}
	@keyframes toast-in {
		from {
			transform: translateY(140%) scale(0.9);
			opacity: 0;
		}
	}
	@keyframes shine {
		to {
			transform: translateX(110%);
		}
	}
</style>
