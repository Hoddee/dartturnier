<script lang="ts">
	import { onMount } from 'svelte';
	import BoardArt from '$lib/components/BoardArt.svelte';
	import SlideDots from '$lib/components/SlideDots.svelte';
	import BoardStrip from '$lib/components/BoardStrip.svelte';
	import BoardLive from '$lib/components/BoardLive.svelte';
	import Bracket from '$lib/components/Bracket.svelte';
	import Leaders from '$lib/components/Leaders.svelte';
	import Logos from '$lib/components/Logos.svelte';
	import StandingsTable from '$lib/components/StandingsTable.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import HighlightOverlay from '$lib/components/HighlightOverlay.svelte';
	import FinalStage from '$lib/components/FinalStage.svelte';
	import Ceremony from '$lib/components/Ceremony.svelte';
	import UpNext from '$lib/components/UpNext.svelte';
	import { upcomingForBoard } from '$lib/logic/derive';
	import { keepAwake } from '$lib/wakelock';
	import { holds } from '$lib/data/holds.svelte';
	import { store } from '$lib/data/store.svelte';
	import { BOARD_COUNT } from '$lib/logic/plans';
	import { currentMatchForBoard } from '$lib/logic/derive';

	/** Anzeigedauer je Seite: die Live-Spiele bleiben am längsten stehen. */
	const DURATION: Record<string, number> = { focus: 30000, groups: 20000, ko: 20000, next: 15000, stats: 12000 };

	type Slide = { key: string; title: string; groups?: number[] };

	const boards = Array.from({ length: BOARD_COUNT }, (_, i) => i + 1);
	const koStarted = $derived(store.data.matches.some((m) => m.stage === 'ko' && (m.player_a || m.player_b)));
	const groupCount = $derived(store.view.standings.length);
	const champion = $derived(store.data.matches.some((m) => m.id === 'F-1' && m.status === 'finished' && m.winner_id));

	const current = $derived(boards.map((b) => ({ board: b, match: currentMatchForBoard(store.data.matches, b) })));
	const liveBoards = $derived(current.filter((c) => c.match?.status === 'live' || holds.byBoard[c.board]).map((c) => c.board));

	/**
	 * Bühne je nach Turnierphase:
	 * - normal: alle vier Scheiben als Leiste + wechselnde Tabellen, dazwischen Live-Fokus
	 * - semi: Halbfinale / Spiel um Platz 3 – nur die Scheiben mit Spiel, groß
	 * - final: eigene Vollbild-Bühne, nur mit den beiden Finalisten
	 */
	const finalMatch = $derived(store.data.matches.find((m) => m.id === 'F-1'));
	const stage = $derived.by((): 'normal' | 'semi' | 'final' => {
		const rounds = current.filter((c) => c.match?.stage === 'ko').map((c) => c.match!.round);
		if (finalMatch?.status === 'live') return 'final';
		// Finale allein auf der Bühne, sobald sonst nichts mehr läuft und das letzte Ergebnis gezeigt wurde
		if (rounds.includes('F') && !rounds.includes('P3') && !rounds.includes('SF'))
			return Object.keys(holds.byBoard).length ? 'semi' : 'final';
		if (rounds.includes('SF') || rounds.includes('P3')) return 'semi';
		return 'normal';
	});
	const stageBoards = $derived(current.filter((c) => c.match || holds.byBoard[c.board]).map((c) => c.board));

	// Gerade gewonnen: der Sieger bleibt kurz groß stehen, dann übernimmt die Siegerehrung
	const WIN_MS = 9000;
	const finalStatus = $derived(finalMatch?.status);
	let sawFinal = $state(false);
	$effect(() => {
		if (finalStatus === 'live') sawFinal = true;
		if (finalStatus !== 'finished') return;
		const t = setTimeout(() => (sawFinal = false), WIN_MS);
		return () => clearTimeout(t);
	});
	const finalStage = $derived(!!finalMatch && (finalStatus === 'finished' ? sawFinal : stage === 'final'));

	// Nur die laufende Phase zeigen: in der Gruppenphase alle Tabellen auf einmal (kein KO-Baum),
	// sobald die KO-Runde begonnen hat nur noch den Turnierbaum (keine Gruppentabellen).
	const slides = $derived.by((): Slide[] => {
		const main: Slide | null = koStarted
			? { key: 'ko', title: 'KO-Runde' }
			: groupCount
				? { key: 'groups', title: 'Gruppenphase', groups: [...Array(groupCount).keys()] }
				: null;
		const stats: Slide = { key: 'stats', title: 'Bestwerte' };
		const focus: Slide = { key: 'focus', title: 'Live' };
		if (stage === 'semi') return [{ key: 'ko', title: 'Weg ins Finale' }, stats];
		const out: Slide[] = [];
		const hasLive = liveBoards.length > 0;
		if (hasLive) out.push(focus);
		if (main) out.push(main);
		if (hasLive) out.push({ ...focus, key: 'focus2' });
		if (boards.some((b) => upcomingForBoard(store.data.matches, b, 1).length > 0))
			out.push({ key: 'next', title: 'Nächste Spiele' });
		out.push(stats);
		return out;
	});

	// Inhalt der unteren Fläche automatisch so skalieren, dass er immer ganz hineinpasst
	let availH = $state(0);
	let innerH = $state(0);
	const fitScale = $derived(innerH > availH && availH > 0 ? availH / innerH : 1);

	let index = $state(0);
	let now = $state(new Date());
	const slide = $derived(slides[index % Math.max(1, slides.length)]);
	const focusMode = $derived(stage === 'normal' && !!slide?.key.startsWith('focus') && liveBoards.length > 0);
	const focusZoom = $derived([2.1, 1.55, 1.3, 1.3][Math.min(liveBoards.length, 4) - 1] ?? 1);

	const slideMs = $derived(DURATION[(slide?.key ?? '').replace(/\d+$/, '')] ?? 15000);
	const played = $derived(store.data.matches.filter((m) => m.status === 'finished').length);
	const running = $derived(store.data.matches.filter((m) => m.status === 'live').length);

	$effect(() => {
		const t = setTimeout(() => (index = (index + 1) % Math.max(1, slides.length)), slideMs);
		return () => clearTimeout(t);
	});

	// Die Ansicht ist für 1920 × 1080 gebaut und wird auf jede Bildschirmgröße skaliert,
	// damit sie auf jedem Fernseher/Beamer gleich aussieht.
	const STAGE_W = 1920;
	const STAGE_H = 1080;
	let scale = $state(1);
	function fit() {
		scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
	}

	onMount(() => {
		fit();
		window.addEventListener('resize', fit);
		const release = keepAwake();
		const clock = setInterval(() => (now = new Date()), 1000 * 15);
		return () => {
			window.removeEventListener('resize', fit);
			release();
			clearInterval(clock);
		};
	});

	function fullscreen() {
		void document.documentElement.requestFullscreen?.();
	}
</script>

{#if finalStage && finalMatch}
<FinalStage match={finalMatch} />
{:else}
<main class="viewport">
<div class="tv" style="transform: translate(-50%, -50%) scale({scale})">
	<div class="art" aria-hidden="true"><BoardArt total={store.data.matches.length} done={played} live={running} /></div>
	<StatusBar />
	<header>
		<Logos size={4} />
		<h1>{store.data.settings.name}</h1>
		{#if store.data.matches.length}<span class="count num">{played} / {store.data.matches.length} Spiele</span>{/if}
		<div class="right">
			<a class="btn small fs" href="/">Zurück</a>
			<button class="btn small fs" onclick={fullscreen}>Vollbild</button>
			<span class="clock num">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
		</div>
	</header>

	{#if champion}
		<Ceremony />
	{:else if stage === 'semi'}
		<section class="semi" style="--n: {Math.max(1, stageBoards.length)}">
			{#each stageBoards as b (b)}
				<div class="zoom" style="zoom: {stageBoards.length > 1 ? 1.45 : 1.6}"><BoardLive board={b} large /></div>
			{/each}
		</section>
	{:else if focusMode}
		<section class="focus" class:two-rows={liveBoards.length > 2} style="--n: {Math.min(2, liveBoards.length)}">
			{#each liveBoards as b (b)}
				<div class="zoom" style="zoom: {focusZoom}"><BoardLive board={b} large /></div>
			{/each}
		</section>
	{:else}
		<BoardStrip />
	{/if}

	{#if champion}
		<!-- Die Siegerehrung hat die Bühne für sich -->
	{:else if !focusMode}
		<section class="rotator">
			{#if slide}
				<div class="slide-head">
					<h2>{slide.title}</h2>
					{#key index}<SlideDots count={slides.length} index={index % slides.length} ms={slideMs} />{/key}
				</div>
				{#key slide.key}
					<div class="slide" bind:clientHeight={availH}>
					<div class="fit-inner" bind:offsetHeight={innerH} style="width: {100 / fitScale}%; transform: translate(-50%, -50%) scale({fitScale})">
						{#if slide.groups}
							<div class="groups">
								{#each slide.groups as gi (gi)}
									<StandingsTable standings={store.view.standings[gi]} compact />
								{/each}
							</div>
						{:else if slide.key === 'next'}
							<div class="next-big"><UpNext perBoard={3} stacked /></div>
						{:else if slide.key === 'ko'}
							{#if stage === 'semi'}
								<div class="mini-bracket"><Bracket compact rounds={['SF', 'F']} /></div>
							{:else}
								<Bracket compact />
							{/if}
						{:else}
							<div class:stats-big={stage === 'normal'}><Leaders limit={stage === 'normal' ? 5 : 3} /></div>
						{/if}
					</div>
					</div>
				{/key}
			{/if}
		</section>
	{:else}
		<div class="focus-dots" aria-hidden="true">
			{#key index}<SlideDots count={slides.length} index={index % slides.length} ms={slideMs} />{/key}
		</div>
	{/if}
</div>
</main>
{/if}

<HighlightOverlay variant="stage" />

<style>
	.viewport {
		position: fixed;
		inset: 0;
		overflow: hidden;
	}
	.tv {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 1920px;
		height: 1080px;
		transform-origin: center;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 0 2rem 1.4rem;
		font-size: 1.1rem;
	}
	/* Logos links, Titel mittig, Uhr rechts */
	header {
		position: relative;
		display: flex;
		align-items: center;
		gap: 1.5rem;
		padding-top: 1.1rem;
	}
	.right {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-left: auto;
	}
	h1 {
		margin: 0;
		font-size: 2.7rem;
		font-weight: 880;
		font-stretch: var(--w-title);
		letter-spacing: -0.03em;
	}
	.count {
		font-size: 1.7rem;
		font-weight: 600;
		color: var(--text-2);
	}
	/* Motiv: große Scheibe, unten rechts angeschnitten. Steht still, damit der Fernseher nichts rechnen muss. */
	.art {
		position: absolute;
		width: 1500px;
		height: 1500px;
		right: -520px;
		top: -330px;
		color: #2c4fae;
		opacity: 0.26;
	}
	.focus,
	.semi,
	.rotator {
		position: relative;
	}
	.clock {
		font-size: 3.2rem;
		line-height: 1;
		font-weight: 750;
	}
	:global(:fullscreen) .fs {
		display: none;
	}
	/* Live-Fokus: nur laufende Spiele, so groß wie möglich */
	.focus,
	.semi {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: 1.25rem;
		align-content: center;
		animation: swap 0.7s var(--ease);
	}
	/* 3–4 Live-Spiele: 2 × 2, ein einzelnes drittes Spiel mittig */
	.focus.two-rows {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
	}
	.focus.two-rows .zoom {
		width: calc(50% - 0.625rem);
	}
	.semi {
		flex: 0 0 auto;
	}
	.semi[style*='--n: 1'] {
		grid-template-columns: minmax(0, 78%);
		justify-content: center;
	}
	.mini-bracket {
		max-width: 1300px;
		zoom: 1.25;
		margin: 0 auto;
	}
	.zoom {
		min-width: 0;
		display: flex;
	}
	/* gleich hohe Scheiben-Kacheln pro Reihe */
	.zoom > :global(.board) {
		flex: 1;
		min-width: 0;
	}
	.focus-dots {
		display: flex;
		justify-content: center;
		padding-bottom: 0.2rem;
	}
	.rotator {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.slide {
		flex: 1;
		position: relative;
		overflow: hidden;
	}
	.fit-inner {
		position: absolute;
		left: 50%;
		top: 50%;
	}
	/* Bestwerte füllen die Fläche statt oben zu kleben */
	.stats-big {
		zoom: 1.45;
	}
	/* feste Spalten: sonst schaukeln sich Umbruch und Einpassen gegenseitig auf */
	.stats-big :global(.leaders) {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}
	.next-big {
		zoom: 1.6;
	}
	.slide-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0.4rem 0 0.7rem;
	}
	.slide-head h2 {
		margin: 0;
		font-size: 2rem;
		font-weight: 850;
		font-stretch: var(--w-title);
		letter-spacing: -0.025em;
	}
	.slide {
		animation: swap 0.7s var(--ease);
	}
	@keyframes swap {
		from {
			opacity: 0;
			transform: translateX(60px);
		}
	}
	.groups {
		zoom: 1.12;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1rem;
	}
	.groups :global(table.data) {
		font-size: 1.35rem;
	}
	/* 8 Gruppen in zwei Reihen: etwas enger, damit alles auf einen Bildschirm passt */
	.groups :global(table.data td),
	.groups :global(table.data th) {
		padding-top: 0.3rem;
		padding-bottom: 0.3rem;
	}
</style>
