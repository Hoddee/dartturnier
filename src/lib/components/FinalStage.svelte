<script lang="ts">
	/**
	 * Das Finale am Fernseher: eigene Bühne im Vollbild, nur mit den beiden Finalisten.
	 *
	 * Vor dem Anwurf wechseln Duell und die Wege ins Finale. Danach steht dauerhaft der Spielstand,
	 * mit Einblendungen für den Anwurf, hohe Aufnahmen, gewonnene Legs, Matchdarts und den Sieg.
	 * Reine Anzeige: liest nur den Turnierstand.
	 *
	 * Bewegt werden nur transform und opacity, damit auch schwache Fernseher flüssig bleiben.
	 */
	import { onDestroy, untrack } from 'svelte';
	import { store } from '$lib/data/store.svelte';
	import { formatAverage, matchState, nameOf } from '$lib/logic/derive';
	import { checkoutLabels } from '$lib/engine/checkout';
	import { formatDart } from '$lib/engine/dart';
	import { threeDartAverage } from '$lib/engine/match';
	import { KO_ROUND_LABELS, type KoRound } from '$lib/tournament/knockout';
	import type { MatchRow } from '$lib/db-types';
	import { Particles } from '$lib/fx/particles';
	import Avatar from './Avatar.svelte';
	import BoardArt from './BoardArt.svelte';
	import Logos from './Logos.svelte';
	import Roll from './Roll.svelte';
	import StatusBar from './StatusBar.svelte';

	let { match }: { match: MatchRow } = $props();

	const GOLD = ['#ffcc4d', '#fff1c2', '#ffffff', '#ff9d2e'];
	const slots = [0, 1] as const;
	type Slot = 0 | 1;

	const players = $derived(store.view.players);
	const ids = $derived([match.player_a, match.player_b] as const);
	const names = $derived(ids.map((id) => nameOf(players, id)));
	const ms = $derived(matchState(match, store.data.dartsByMatch[match.id]));
	const done = $derived(match.status === 'finished');
	const playing = $derived((match.status === 'live' && match.first_thrower_set) || done);
	const legs = $derived<[number, number]>(done ? [match.legs_a, match.legs_b] : [ms.legsWon[0], ms.legsWon[1]]);
	const winner = $derived<Slot>(match.winner_id === match.player_b ? 1 : 0);
	const decider = $derived(!done && legs[0] === match.legs_to_win - 1 && legs[1] === match.legs_to_win - 1);

	const rest = $derived(ms.remaining[ms.currentPlayer]);
	/** Mit dem nächsten Dart kann das Turnier entschieden sein */
	const matchDart = $derived(
		playing && !done && !ms.finished && legs[ms.currentPlayer] === match.legs_to_win - 1 && (rest === 50 || (rest <= 40 && rest % 2 === 0))
	);
	const route = $derived(playing && !done && rest <= 170 ? checkoutLabels(rest, 3 - ms.currentVisit.length) : null);

	function lastVisit(slot: Slot): string {
		const v = [...ms.visits].reverse().find((x) => x.player === slot && x.leg === ms.currentLeg);
		return v ? (v.bust ? 'Bust' : String(v.points)) : '';
	}

	// ---- Vor dem Anwurf: Duell, Finalist A, Finalist B im Wechsel ----
	const SCENES = [14000, 9000, 9000];
	let scene = $state(0);
	$effect(() => {
		if (playing) {
			scene = 0;
			return;
		}
		const t = setTimeout(() => (scene = (scene + 1) % SCENES.length), SCENES[scene]);
		return () => clearTimeout(t);
	});

	function road(id: string | null) {
		return store.data.matches
			.filter((m) => m.id !== match.id && m.status === 'finished' && (m.player_a === id || m.player_b === id))
			.sort((a, b) => (a.finished_at ?? '').localeCompare(b.finished_at ?? ''))
			.map((m) => {
				const home = m.player_a === id;
				return {
					id: m.id,
					round: m.stage === 'group' ? `Gruppe ${m.group_id}` : KO_ROUND_LABELS[m.round as KoRound],
					rival: nameOf(players, home ? m.player_b : m.player_a),
					score: home ? `${m.legs_a}:${m.legs_b}` : `${m.legs_b}:${m.legs_a}`,
					won: m.winner_id === id
				};
			});
	}
	function facts(id: string | null) {
		const t = id ? store.view.totals[id] : undefined;
		if (!t) return [];
		return [
			{ label: 'Average', value: formatAverage(t.average) },
			{ label: '180er', value: String(t.stats.count180) },
			{ label: 'High Finish', value: t.stats.highestFinish ? String(t.stats.highestFinish) : '–' }
		];
	}

	// ---- Einblendungen ----
	type Splash = { key: number; kind: 'start' | 'leg' | 'win'; slot: Slot };
	let splash = $state.raw<Splash | null>(null);
	/** Aufnahme ab 100 oder Bust, auf der Seite des Werfers */
	let call = $state.raw<{ key: number; slot: Slot; text: string; bust: boolean } | null>(null);
	let canvas = $state<HTMLCanvasElement>();
	let fx: Particles | null = null;
	let n = 0;
	let splashTimer: ReturnType<typeof setTimeout> | undefined;
	let callTimer: ReturnType<typeof setTimeout> | undefined;
	let shots: ReturnType<typeof setTimeout>[] = [];

	const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const shoot = (ms: number, fn: (p: Particles) => void) => shots.push(setTimeout(() => fx && fn(fx), ms));

	function show(kind: Splash['kind'], slot: Slot, time: number) {
		clearTimeout(splashTimer);
		shots.forEach(clearTimeout);
		shots = [];
		splash = { key: ++n, kind, slot };
		// Der Sieg bleibt stehen, bis die Siegerehrung übernimmt
		if (kind !== 'win') splashTimer = setTimeout(() => (splash = null), time);
		if (!canvas || calm()) return;
		fx?.stop();
		fx = new Particles(canvas);
		shoot(350, (p) => p.burst(0.5, 0.5, 120, GOLD));
		if (kind === 'start') return;
		shoot(500, (p) => (p.cannon(0, 1, -58, 45, GOLD), p.cannon(1, 1, -122, 45, GOLD)));
		if (kind !== 'win') return;
		for (let i = 0; i < 6; i++) {
			shoot(1300 + i * 1000, (p) => p.burst(0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.35, 60, GOLD, 0.55));
			shoot(1700 + i * 1000, (p) => (p.cannon(0, 1, -64, 22, GOLD), p.cannon(1, 1, -116, 22, GOLD)));
		}
	}

	type Seen = { playing: boolean; done: boolean; legs: [number, number]; visits: number };
	let seen: Seen | null = null;
	$effect(() => {
		const now: Seen = { playing, done, legs, visits: ms.visits.length };
		untrack(() => {
			const before = seen;
			seen = now;
			if (!before) return;
			// Rückgängig gemacht: Einblendung zum zurückgenommenen Wurf sofort weg
			if (now.visits < before.visits || (before.done && !now.done)) {
				clearTimeout(splashTimer);
				shots.forEach(clearTimeout);
				splash = null;
				call = null;
				return;
			}
			if (now.done && !before.done) return show('win', winner, 0);
			if (now.playing && !before.playing && now.visits === 0) return show('start', 0, 3200);
			if (ms.finished) return; // gleich folgt der Sieg
			if (now.legs[0] > before.legs[0]) return show('leg', 0, 3800);
			if (now.legs[1] > before.legs[1]) return show('leg', 1, 3800);
			const v = ms.visits[ms.visits.length - 1];
			if (now.visits === before.visits + 1 && v && (v.bust || (v.points >= 100 && v.points < 180))) {
				call = { key: ++n, slot: v.player, text: v.bust ? 'Bust' : String(v.points), bust: v.bust };
				clearTimeout(callTimer);
				callTimer = setTimeout(() => (call = null), 2200);
			}
		});
	});

	onDestroy(() => {
		clearTimeout(splashTimer);
		clearTimeout(callTimer);
		shots.forEach(clearTimeout);
		fx?.stop();
	});

	const embers = Array.from({ length: 22 }, (_, i) => ({
		x: (i * 37 + 11) % 100,
		s: 0.25 + ((i * 13) % 7) * 0.07,
		d: 9 + ((i * 5) % 9),
		w: -((i * 7) % 17)
	}));

	/** Lange Namen kleiner, damit nichts abgeschnitten wird */
	const nameSize = (s: string, max: number, width: number) => Math.min(max, width / Math.max(1, s.length));
</script>

<main class="final" class:hot={matchDart} class:playing>
	<div class="bg" aria-hidden="true">
		<div class="beams"></div>
		<div class="disc"><BoardArt /></div>
		<div class="pulse"></div>
		{#each embers as e, i (i)}<i style="left:{e.x}%; --s:{e.s}; animation-duration:{e.d}s; animation-delay:{e.w}s"></i>{/each}
	</div>

	{#if !playing}
		{#key scene}
			{#if scene === 0}
				<section class="duel">
					<p class="title"><span>Das</span> <span>Finale</span></p>
					<div class="faces">
						{#each slots as s (s)}
							<div class="fighter f{s}">
								<div class="photo"><Avatar playerId={ids[s]} size={0} /></div>
								<p class="name" style="--fs:{nameSize(names[s], 5, 66)}">{names[s]}</p>
							</div>
						{/each}
						<p class="vs">VS</p>
					</div>
					<p class="sub">{match.status === 'live' ? (match.ready_a && match.ready_b ? 'Ausbullen' : 'Gleich geht es los') : `First to ${match.legs_to_win}`}</p>
				</section>
			{:else}
				{@const s = (scene - 1) as Slot}
				<section class="solo f{s}">
					<div class="left">
						<div class="photo big"><Avatar playerId={ids[s]} size={0} /></div>
						<p class="name" style="--fs:{nameSize(names[s], 5.4, 66)}">{names[s]}</p>
					</div>
					<div class="road">
						<h2>Weg ins Finale</h2>
						<ol>
							{#each road(ids[s]) as r, i (r.id)}
								<li style="--i:{i}" class:lost={!r.won}><span class="rd">{r.round}</span><span class="rv">{r.rival}</span><b class="num">{r.score}</b></li>
							{/each}
						</ol>
						<dl>
							{#each facts(ids[s]) as f (f.label)}<div><dd class="num">{f.value}</dd><dt>{f.label}</dt></div>{/each}
						</dl>
					</div>
				</section>
			{/if}
		{/key}
	{:else}
		<section class="game">
			<header>
				<p class="mark">Finale</p>
				<p class="legs num">
					{#key legs[0]}<b>{legs[0]}</b>{/key}<span>:</span>{#key legs[1]}<b>{legs[1]}</b>{/key}
				</p>
				<p class="info">{decider ? 'Entscheidungsleg' : `First to ${match.legs_to_win}`}</p>
			</header>
			<div class="sides">
				{#each slots as s (s)}
					{@const active = !done && !ms.finished && ms.currentPlayer === s}
					<div class="side" class:active class:match={active && matchDart}>
						<div class="lit" aria-hidden="true"></div>
						<div class="who">
							<div class="photo small"><Avatar playerId={ids[s]} size={0} /></div>
							<p class="name" style="--fs:{nameSize(names[s], 3.5, 48)}">{names[s]}</p>
						</div>
						<div class="pips" aria-hidden="true">{#each { length: match.legs_to_win } as _, i (i)}<i class:on={i < legs[s]}></i>{/each}</div>
						<div class="rest num"><Roll value={ms.remaining[s]} /></div>
						<div class="line num">
							{#if active}
								{#each [0, 1, 2] as i (i)}
									{@const d = ms.currentVisit[i]}
									<span class="dart" class:on={!!d}>{d ? formatDart(d) : ''}</span>
								{/each}
							{:else if lastVisit(s)}
								<span class="last">{lastVisit(s)}</span>
							{/if}
						</div>
						<div class="foot num">
							{#if active && route}<span class="route">{route.join('  ')}</span>
							{:else}<span class="avg">Ø {formatAverage(threeDartAverage(ms.stats[s]))}</span>{/if}
						</div>
						{#if call?.slot === s}
							{#key call.key}<p class="call num" class:bust={call.bust}>{call.text}</p>{/key}
						{/if}
					</div>
				{/each}
			</div>
			{#if matchDart}<p class="matchdart"><span>Matchdart</span></p>{/if}
		</section>
	{/if}

	{#if !playing}<div class="logos"><Logos size={3} /></div>{/if}

	{#if splash}
		{#key splash.key}
			<div class="splash {splash.kind}" role="status">
				<div class="rays" aria-hidden="true"></div>
				<div class="ring" aria-hidden="true"></div>
				<div class="ring two" aria-hidden="true"></div>
				{#if splash.kind === 'start'}
					<p class="huge">Game on</p>
				{:else}
					<div class="photo big"><Avatar playerId={ids[splash.slot]} size={0} /></div>
					<p class="huge" style="--fs:{nameSize(names[splash.slot], 9, 118)}">{names[splash.slot]}</p>
					<p class="under">
						{splash.kind === 'win' ? 'gewinnt das Finale' : 'holt das Leg'} <b class="num">{legs[splash.slot]}:{legs[splash.slot === 0 ? 1 : 0]}</b>
					</p>
				{/if}
			</div>
		{/key}
	{/if}
	<canvas bind:this={canvas} aria-hidden="true"></canvas>

	{#if !store.demo}<div class="net"><StatusBar /></div>{/if}
	<button class="btn small full" onclick={() => void document.documentElement.requestFullscreen?.()}>Vollbild</button>
</main>

<style>
	.final {
		/* 1u = 1/100 eines 16:9-Bilds: sieht auf jeder Auflösung gleich aus */
		--u: min(1vw, 1.7778vh);
		position: fixed;
		inset: 0;
		overflow: hidden;
		background: radial-gradient(circle at 50% 42%, #2b2008 0%, #0d0a05 48%, #050403 100%);
		animation: fade 1.2s ease-out;
	}
	p,
	h2,
	ol,
	dl,
	dd {
		margin: 0;
		padding: 0;
	}

	/* ---------- Hintergrund ---------- */
	.bg,
	.bg > div,
	section,
	canvas,
	.splash,
	.splash > div:not(.photo) {
		position: absolute;
		inset: 0;
	}
	canvas {
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 4;
	}
	.bg .beams {
		inset: calc(-45 * var(--u));
		background: repeating-conic-gradient(rgba(255, 204, 77, 0.075) 0 9deg, transparent 9deg 30deg);
		mask-image: radial-gradient(circle, #000 10%, transparent 62%);
		-webkit-mask-image: radial-gradient(circle, #000 10%, transparent 62%);
		will-change: transform;
		animation: spin 90s linear infinite;
	}
	/* Im Spiel stehen die Strahlen still: schont schwache Fernseher */
	.playing .beams {
		animation-play-state: paused;
	}
	.bg .disc {
		inset: auto;
		left: calc(50% - 42 * var(--u));
		top: calc(50% - 42 * var(--u));
		width: calc(84 * var(--u));
		height: calc(84 * var(--u));
		color: var(--gold);
		opacity: 0.13;
		will-change: transform;
		animation: spin 160s linear infinite reverse;
	}
	.bg .pulse {
		background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(255, 45, 45, 0.6) 100%);
		opacity: 0;
	}
	.hot .pulse {
		animation: heart 1.1s ease-in-out infinite;
	}
	.bg i {
		position: absolute;
		bottom: -2%;
		width: calc(var(--s) * var(--u));
		height: calc(var(--s) * var(--u));
		border-radius: 50%;
		background: #ffd36a;
		opacity: 0;
		animation: ember linear infinite;
	}

	/* ---------- Fotos ---------- */
	.photo {
		--d: 21;
		position: relative;
		width: calc(var(--d) * var(--u));
		height: calc(var(--d) * var(--u));
		border-radius: 50%;
		box-shadow:
			0 0 0 calc(0.45 * var(--u)) var(--gold),
			0 0 calc(6 * var(--u)) rgba(255, 190, 60, 0.45);
	}
	.photo.big {
		--d: 24;
	}
	.photo.small {
		--d: 6;
		flex: none;
		box-shadow: 0 0 0 calc(0.22 * var(--u)) var(--gold);
	}
	.photo :global(.avatar) {
		--s: calc(var(--d) * var(--u)) !important;
	}
	.name {
		font-size: calc(var(--fs) * var(--u));
		line-height: 1.05;
		font-weight: 900;
		font-stretch: var(--w-title);
		letter-spacing: -0.035em;
		white-space: nowrap;
	}

	/* ---------- Duell ---------- */
	.duel {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(2.2 * var(--u));
	}
	.title {
		font-size: calc(8.6 * var(--u));
		line-height: 0.95;
		font-weight: 900;
		font-stretch: 125%;
		letter-spacing: -0.045em;
		color: var(--gold);
	}
	.title span {
		display: inline-block;
		animation: slam 0.8s cubic-bezier(0.2, 1.3, 0.4, 1) both;
	}
	.title span + span {
		animation-delay: 0.35s;
	}
	.faces {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 1fr;
		width: calc(92 * var(--u));
	}
	.fighter {
		display: grid;
		justify-items: center;
		gap: calc(1.8 * var(--u));
		animation: from-left 0.9s 0.7s var(--ease) both;
	}
	.fighter.f1 {
		animation-name: from-right;
	}
	.vs {
		position: absolute;
		left: 50%;
		top: calc(10.5 * var(--u));
		translate: -50% -50%;
		font-size: calc(9 * var(--u));
		line-height: 1;
		font-weight: 900;
		font-stretch: 125%;
		letter-spacing: -0.06em;
		animation: slam 0.7s 1.4s cubic-bezier(0.2, 1.5, 0.4, 1) both;
	}
	.sub {
		font-size: calc(2.6 * var(--u));
		font-weight: 650;
		color: var(--text-2);
		animation: fade 0.8s 1.9s both;
	}

	/* ---------- Finalist ---------- */
	.solo {
		display: grid;
		grid-template-columns: calc(44 * var(--u)) calc(42 * var(--u));
		justify-content: center;
		align-items: center;
		gap: calc(4 * var(--u));
	}
	.left {
		display: grid;
		justify-items: center;
		gap: calc(2.4 * var(--u));
		animation: from-left 0.8s var(--ease) both;
	}
	.road h2 {
		font-size: calc(3 * var(--u));
		font-weight: 850;
		font-stretch: var(--w-title);
		color: var(--gold);
		margin-bottom: calc(1.2 * var(--u));
	}
	.road ol {
		list-style: none;
	}
	.road li {
		display: grid;
		grid-template-columns: calc(12 * var(--u)) 1fr auto;
		align-items: baseline;
		gap: calc(1 * var(--u));
		padding: calc(0.75 * var(--u)) 0;
		border-bottom: 1px solid rgba(255, 204, 77, 0.2);
		font-size: calc(2.1 * var(--u));
		font-weight: 650;
		animation: from-right 0.6s calc(0.3s + var(--i) * 0.14s) var(--ease) both;
	}
	.rd {
		font-size: calc(1.6 * var(--u));
		color: var(--muted);
	}
	.rv {
		white-space: nowrap;
	}
	.road li b {
		font-size: calc(2.7 * var(--u));
		color: var(--gold);
	}
	.road li.lost b {
		color: var(--muted);
	}
	dl {
		display: flex;
		gap: calc(4 * var(--u));
		margin-top: calc(2 * var(--u));
		animation: fade 0.8s 1.3s both;
	}
	dd {
		font-size: calc(4.4 * var(--u));
		line-height: 1;
		font-weight: 800;
	}
	dt {
		font-size: calc(1.5 * var(--u));
		color: var(--muted);
	}

	/* ---------- Spiel ---------- */
	.game {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(1.6 * var(--u));
		animation: fade 0.8s both;
	}
	header {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		width: calc(94 * var(--u));
	}
	.mark {
		font-size: calc(5 * var(--u));
		line-height: 1;
		font-weight: 900;
		font-stretch: 125%;
		letter-spacing: -0.045em;
		color: var(--gold);
	}
	.legs {
		display: flex;
		align-items: center;
		gap: calc(1.6 * var(--u));
		font-size: calc(9 * var(--u));
		line-height: 0.95;
		font-weight: 850;
	}
	.legs b {
		font-weight: inherit;
		animation: slam 0.7s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.legs span {
		color: var(--gold);
	}
	.info {
		justify-self: end;
		font-size: calc(2.2 * var(--u));
		font-weight: 650;
		color: var(--text-2);
	}
	.sides {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: calc(1.4 * var(--u));
		width: calc(94 * var(--u));
	}
	.side {
		position: relative;
		overflow: hidden;
		padding: calc(1.8 * var(--u)) calc(2.2 * var(--u));
		border-radius: calc(1.8 * var(--u));
		background: rgba(20, 16, 8, 0.82);
		box-shadow: inset 0 0 0 calc(0.12 * var(--u)) rgba(255, 204, 77, 0.16);
	}
	/* Licht wandert zum Werfer */
	.lit {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: radial-gradient(ellipse at 50% 115%, rgba(255, 176, 46, 0.62), rgba(120, 74, 8, 0.4) 55%, rgba(60, 38, 6, 0.3));
		box-shadow: inset 0 0 0 calc(0.35 * var(--u)) var(--gold);
		opacity: 0;
		transition: opacity 0.45s;
	}
	.active .lit {
		opacity: 1;
	}
	.match .lit {
		animation: glow 1.1s ease-in-out infinite;
	}
	.side > :not(.lit):not(.call) {
		position: relative;
	}
	.who {
		display: flex;
		align-items: center;
		gap: calc(1.4 * var(--u));
	}
	.pips {
		display: flex;
		gap: calc(0.6 * var(--u));
		margin-top: calc(1.4 * var(--u));
	}
	.pips i {
		flex: 1;
		height: calc(0.75 * var(--u));
		border-radius: calc(0.4 * var(--u));
		background: rgba(255, 255, 255, 0.14);
		transition: background 0.5s;
	}
	.pips .on {
		background: var(--gold);
	}
	.rest {
		font-size: calc(18.5 * var(--u));
		line-height: 0.95;
		font-weight: 850;
		letter-spacing: -0.02em;
		text-align: center;
		margin-top: calc(1 * var(--u));
		color: rgba(245, 247, 252, 0.55);
		transition: color 0.4s;
	}
	.active .rest {
		color: #fff;
	}
	.line {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: calc(0.9 * var(--u));
		height: calc(4.4 * var(--u));
		font-size: calc(2.6 * var(--u));
		font-weight: 750;
	}
	.dart {
		display: grid;
		place-items: center;
		width: calc(8 * var(--u));
		height: 100%;
		border-radius: calc(0.8 * var(--u));
		background: rgba(0, 0, 0, 0.35);
	}
	.dart.on {
		background: #fff;
		color: #2a1c02;
		animation: slam 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.last {
		color: var(--text-2);
	}
	.foot {
		display: grid;
		place-items: center;
		height: calc(5 * var(--u));
		margin-top: calc(0.6 * var(--u));
	}
	.route {
		padding: calc(0.3 * var(--u)) calc(2 * var(--u));
		border-radius: calc(0.8 * var(--u));
		background: #0c7a45;
		font-size: calc(3 * var(--u));
		line-height: 1.3;
		font-weight: 800;
		white-space: pre;
	}
	.avg {
		font-size: calc(2.1 * var(--u));
		font-weight: 600;
		color: var(--text-2);
	}
	.call {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgba(10, 7, 2, 0.88);
		font-size: calc(21 * var(--u));
		line-height: 1;
		font-weight: 900;
		color: var(--gold);
		animation: call 2.2s both;
	}
	.call.bust {
		font-size: calc(13 * var(--u));
		color: #ff5a66;
	}
	.matchdart {
		position: absolute;
		left: 50%;
		bottom: calc(50% - 27.2 * var(--u));
		translate: -50% 0;
	}
	.matchdart span {
		display: block;
		padding: calc(0.2 * var(--u)) calc(2.4 * var(--u));
		border-radius: calc(0.9 * var(--u));
		background: var(--red);
		font-size: calc(2.8 * var(--u));
		font-weight: 900;
		font-stretch: var(--w-title);
		animation: beat 1.1s ease-in-out infinite;
	}
	.logos {
		position: absolute;
		left: calc(50% - 47 * var(--u));
		bottom: calc(50% - 27.2 * var(--u));
		opacity: 0.85;
	}

	/* ---------- Einblendungen ---------- */
	.splash {
		z-index: 3;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(1.8 * var(--u));
		background: radial-gradient(circle at 50% 45%, #7a4d05 0%, #221503 55%, #080502 100%);
		animation: splash 3.8s both;
	}
	.splash.start {
		animation-duration: 3.2s;
	}
	.splash.win {
		animation: fade 0.35s both;
	}
	.splash > .rays {
		inset: calc(-45 * var(--u));
		background: repeating-conic-gradient(rgba(255, 220, 120, 0.2) 0 8deg, transparent 8deg 24deg);
		mask-image: radial-gradient(circle, #000 5%, transparent 60%);
		-webkit-mask-image: radial-gradient(circle, #000 5%, transparent 60%);
		animation: spin 24s linear infinite;
	}
	.splash > .ring {
		inset: auto;
		left: calc(50% - 20 * var(--u));
		top: calc(50% - 20 * var(--u));
		width: calc(40 * var(--u));
		height: calc(40 * var(--u));
		border-radius: 50%;
		border: calc(0.8 * var(--u)) solid var(--gold);
		animation: wave 1.1s 0.3s ease-out both;
	}
	.splash > .ring.two {
		animation-delay: 0.55s;
	}
	.splash > p,
	.splash > .photo {
		z-index: 1;
		animation: slam 0.7s 0.15s cubic-bezier(0.2, 1.3, 0.4, 1) both;
	}
	.huge {
		font-size: calc(var(--fs, 15) * var(--u));
		line-height: 1;
		font-weight: 900;
		font-stretch: 125%;
		letter-spacing: -0.05em;
		white-space: nowrap;
	}
	.splash > .under {
		font-size: calc(3.6 * var(--u));
		font-weight: 750;
		color: var(--gold);
		animation-delay: 0.45s;
	}
	.under b {
		margin-left: 0.4em;
		color: #fff;
		font-size: 1.35em;
	}

	.net {
		position: absolute;
		inset: 0 0 auto;
		z-index: 5;
	}
	.full {
		position: absolute;
		right: 1rem;
		top: 1rem;
		z-index: 5;
		opacity: 0.5;
	}
	:global(:fullscreen) .full {
		display: none;
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes slam {
		from {
			opacity: 0;
			transform: scale(2.4);
		}
	}
	@keyframes from-left {
		from {
			opacity: 0;
			transform: translateX(calc(-30 * var(--u)));
		}
	}
	@keyframes from-right {
		from {
			opacity: 0;
			transform: translateX(calc(30 * var(--u)));
		}
	}
	@keyframes ember {
		10% {
			opacity: 0.7;
		}
		80% {
			opacity: 0.35;
		}
		to {
			opacity: 0;
			transform: translate(calc(4 * var(--u)), calc(-62 * var(--u)));
		}
	}
	@keyframes heart {
		20% {
			opacity: 0.75;
		}
		35% {
			opacity: 0.3;
		}
		50% {
			opacity: 0.65;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes glow {
		50% {
			opacity: 0.55;
		}
	}
	@keyframes beat {
		20%,
		50% {
			transform: scale(1.1);
		}
		35% {
			transform: scale(1.02);
		}
	}
	@keyframes call {
		0% {
			opacity: 0;
			transform: scale(1.8);
		}
		12%,
		82% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes splash {
		0% {
			opacity: 0;
		}
		8%,
		88% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes wave {
		from {
			opacity: 1;
			transform: scale(0.2);
		}
		to {
			opacity: 0;
			transform: scale(3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.final :global(*) {
			animation: none !important;
		}
		.bg i {
			display: none;
		}
	}
</style>
