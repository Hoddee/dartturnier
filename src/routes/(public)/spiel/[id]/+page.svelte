<script lang="ts">
	/** Ein Spiel im Detail: Live-Stand, Verlauf Leg für Leg, Statistik im Vergleich. */
	import { page } from '$app/state';
	import Avatar from '$lib/components/Avatar.svelte';
	import BackLink from '$lib/components/BackLink.svelte';
	import Roll from '$lib/components/Roll.svelte';
	import Chips from '$lib/components/Chips.svelte';
	import { store } from '$lib/data/store.svelte';
	import {
		beforeText,
		formatAverage,
		formatPercent,
		formatTime,
		matchesBefore,
		matchState,
		nameOf,
		plannedStart,
		roundLabel,
		slotName
	} from '$lib/logic/derive';
	import { checkoutLabels } from '$lib/engine/checkout';
	import { formatDart } from '$lib/engine/dart';
	import { checkoutRate, first9Average, threeDartAverage } from '$lib/engine/match';
	import type { PlayerStats, VisitRecord } from '$lib/engine/types';

	const SLOTS = [0, 1] as const;
	const id = $derived(page.params.id ?? '');
	const m = $derived(store.data.matches.find((x) => x.id === id));
	const ms = $derived(m ? matchState(m, store.data.dartsByMatch[id]) : null);
	const pids = $derived([m?.player_a ?? null, m?.player_b ?? null]);
	const names = $derived(m ? SLOTS.map((s) => slotName(m, s, store.view.players, store.view.placeholders)) : ['', '']);
	/** Wohin die Farbfläche zeigt: zum Werfer, nach dem Spiel zum Sieger */
	const turn = $derived(m?.winner_id ? (m.winner_id === m.player_b ? 1 : 0) : (ms?.currentPlayer ?? 0));
	const running = $derived(m?.status === 'live' && m.first_thrower_set);
	const hasDarts = $derived(!!ms && (ms.visits.length > 0 || ms.currentVisit.length > 0));
	const time = $derived(m ? formatTime(plannedStart(m, store.data.settings, store.data.matches)) : '');
	const queue = $derived(m?.player_a && m.player_b ? beforeText(matchesBefore(m, store.data.matches)) : '');

	// ---- Verlauf ----
	/** Gewähltes Leg; null = immer das aktuelle (läuft live mit) */
	let pickedLeg = $state<{ match: string; leg: number } | null>(null);
	const lastLeg = $derived(ms ? (ms.finished ? ms.legResults.length - 1 : ms.currentLeg) : 0);
	const leg = $derived(pickedLeg?.match === id ? Math.min(pickedLeg.leg, lastLeg) : lastLeg);
	const legResult = $derived(ms?.legResults[leg]);
	const starter = $derived(m ? (((m.first_thrower + leg) % 2) as 0 | 1) : 0);
	/** Je Zeile eine Aufnahme beider Spieler; im laufenden Leg die neueste oben. */
	const rounds = $derived.by(() => {
		if (!ms) return [];
		const by = SLOTS.map((s) => ms.visits.filter((v) => v.leg === leg && v.player === s));
		const rows = Array.from({ length: Math.max(by[0].length, by[1].length) }, (_, i) => ({
			nr: i + 1,
			v: [by[0][i], by[1][i]] as [VisitRecord | undefined, VisitRecord | undefined]
		}));
		return running && leg === ms.currentLeg ? rows.reverse() : rows;
	});
	const tone = (v: VisitRecord) =>
		v.checkout ? 'out' : v.bust ? 'bust' : v.points === 180 ? 'max' : v.points >= 100 ? 'ton' : '';

	// ---- Vergleich ----
	/** Vor dem Spiel: bisherige Turnierwerte. Sonst die Werte aus diesem Spiel. */
	const stats = $derived<(PlayerStats | undefined)[]>(
		hasDarts && ms ? ms.stats : pids.map((p) => (p ? store.view.totals[p]?.stats : undefined))
	);
	const rows = $derived.by(() => {
		const [a, b] = stats;
		if (!a?.dartsThrown && !b?.dartsThrown) return [];
		const row = (label: string, get: (s: PlayerStats) => number | null, fmt: (n: number) => string = String, low = false) => {
			const v = [a, b].map((s) => (s ? get(s) : null)) as [number | null, number | null];
			const best = v[0] === v[1] ? null : v[0] === null ? 1 : v[1] === null ? 0 : v[0] > v[1] !== low ? 0 : 1;
			const max = Math.max(v[0] ?? 0, v[1] ?? 0) || 1;
			return { label, best, text: v.map((x) => (x === null ? '–' : fmt(x))), part: v.map((x) => ((x ?? 0) / max) * 100) };
		};
		const orNull = (n: number) => n || null;
		return [
			row('Average', (s) => orNull(threeDartAverage(s)), formatAverage),
			row('First 9 Average', (s) => orNull(first9Average(s)), formatAverage),
			row('Checkout-Quote', checkoutRate, formatPercent),
			row('Höchste Aufnahme', (s) => orNull(s.highestVisit)),
			row('Höchstes Finish', (s) => orNull(s.highestFinish)),
			row('180er', (s) => s.count180),
			row('140+', (s) => s.count140Plus),
			row('100+', (s) => s.count100Plus),
			row('Bestes Leg (Darts)', (s) => s.bestLegDarts, String, true)
		];
	});
</script>

<BackLink fallback="/spielplan" />

{#if !m || !ms}
	<p class="muted">Dieses Spiel gibt es nicht. <a href="/spielplan">Zum Spielplan</a></p>
{:else}
	<section class="score" class:running>
		<header>
			<h2>{roundLabel(m)}</h2>
			<span class="where">
				{#if m.board}Scheibe {m.board}{/if}
				{#if m.status === 'live'}<span class="tag"><span class="live-dot"></span> {running ? 'Live' : 'Ausbullen'}</span>
				{:else if m.status === 'finished'}<span class="tag done">Beendet</span>{/if}
			</span>
		</header>
		<div class="duel">
			{#if running || m.winner_id}<span class="turn" class:right={turn === 1} class:gold={!!m.winner_id} aria-hidden="true"></span>{/if}
			{#each SLOTS as s (s)}
				{@const pid = pids[s]}
				{@const active = running && !ms.finished && ms.currentPlayer === s}
				<svelte:element
					this={pid ? 'a' : 'div'}
					href={pid ? `/spieler/${pid}` : undefined}
					class="side"
					class:active
					class:on-blue={active}
					class:won={!!m.winner_id && m.winner_id === pid}
				>
					<Avatar playerId={pid} size={3.4} ring={active} />
					<span class="name">{names[s]}</span>
					{#if running}<span class="rest num"><Roll value={ms.remaining[s]} /></span>{/if}
				</svelte:element>
			{/each}
			<div class="mid">
				{#if m.status === 'scheduled'}
					<span class="time num">{time || 'offen'}</span>
				{:else}
					<span class="legs num">{m.legs_a}<i>:</i>{m.legs_b}</span>
					<span class="lbl">Legs</span>
				{/if}
			</div>
		</div>
		{#if running && !ms.finished}
			{@const co = checkoutLabels(ms.remaining[ms.currentPlayer], 3 - ms.currentVisit.length)}
			<div class="throw">
				<span class="who">{names[ms.currentPlayer]} wirft</span>
				<span class="darts num">
					{#each [0, 1, 2] as i (i)}
						<span class:set={!!ms.currentVisit[i]}>{ms.currentVisit[i] ? formatDart(ms.currentVisit[i]) : ''}</span>
					{/each}
				</span>
				{#if co}<span class="co num">{co.join(' · ')}</span>{/if}
			</div>
		{/if}
		<p class="facts">
			{[
				`First to ${m.legs_to_win}`,
				m.status === 'scheduled' ? queue : '',
				m.scorer_id ? `Zähler: ${nameOf(store.view.players, m.scorer_id)}` : m.status === 'scheduled' ? 'Zähler offen' : ''
			]
				.filter(Boolean)
				.join(' · ')}
		</p>
	</section>

	<div class="cols">
		{#if hasDarts}
			<section>
				<h3>Verlauf</h3>
				<Chips
					label="Leg"
					value={String(leg)}
					onselect={(v) => (pickedLeg = Number(v) === lastLeg ? null : { match: id, leg: Number(v) })}
					items={Array.from({ length: lastLeg + 1 }, (_, i) => ({
						value: String(i),
						label: `Leg ${i + 1}`,
						live: running && i === ms.currentLeg
					}))}
				/>
				<p class="leginfo">
					{names[starter]} hat angeworfen.
					{#if legResult}<strong>{names[legResult.winner]}</strong> gewinnt mit {legResult.winnerDarts} Darts.{/if}
				</p>
				<div class="sheet">
					<div class="r h"><span>{names[0]}</span><span></span><span>{names[1]}</span></div>
					{#each rounds as r (r.nr)}
						<div class="r">
							{#each SLOTS as s (s)}
								{@const v = r.v[s]}
								<div class="v s{s}">
									{#if v}
										<span class="pts num {tone(v)}">{v.bust ? 'Bust' : v.points}</span>
										<span class="after num">{v.scoreAfter}</span>
										<span class="d num">{v.darts.map(formatDart).join(' ')}</span>
									{/if}
								</div>
								{#if s === 0}<span class="nr num">{r.nr}</span>{/if}
							{/each}
						</div>
					{:else}
						<p class="muted empty">Die erste Aufnahme läuft.</p>
					{/each}
				</div>
			</section>
		{:else if m.status === 'finished'}
			<p class="muted">Von Hand eingetragen, kein Verlauf</p>
		{/if}

		{#if rows.length}
			<section>
				<h3>{hasDarts ? 'Vergleich' : 'Bisher im Turnier'}</h3>
				<div class="cmp">
					{#each rows as r (r.label)}
						<div class="c">
							<span class="num" class:best={r.best === 0}>{r.text[0]}</span>
							<span class="lbl">{r.label}</span>
							<span class="num right" class:best={r.best === 1}>{r.text[1]}</span>
							<span class="bars" aria-hidden="true">
								<i class:best={r.best === 0} style="width: {r.part[0]}%"></i>
								<i class:best={r.best === 1} style="width: {r.part[1]}%"></i>
							</span>
						</div>
					{/each}
				</div>
			</section>
		{/if}
	</div>
{/if}

<style>
	.score {
		margin-top: 0.25rem;
		background: var(--navy-850);
		border-radius: var(--r-lg);
		overflow: hidden;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.9rem 1.1rem 0.8rem;
	}
	header h2 {
		margin: 0;
		font-size: 1rem;
	}
	.where {
		display: inline-flex;
		gap: 0.75rem;
		font-size: 0.9rem;
		color: var(--text-2);
		white-space: nowrap;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		font-weight: 700;
		color: var(--text);
	}
	.tag.done {
		color: var(--text-2);
	}
	.duel {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: stretch;
		position: relative;
		overflow: hidden;
		background: var(--navy-800);
	}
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
	.side {
		position: relative;
		grid-row: 1;
		grid-column: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		padding: 1.4rem 0.5rem 1.2rem;
		text-align: center;
		color: var(--text);
		text-decoration: none;
	}
	.side ~ .side {
		grid-column: 3;
	}
	.name {
		max-width: 100%;
		font-weight: 700;
		font-size: 1.08rem;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.won .name {
		color: #1d1500;
	}
	.rest {
		font-size: clamp(4rem, 21vw, 7.5rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 0.95;
		color: var(--muted);
	}
	.active .rest {
		color: var(--text);
	}
	.mid {
		grid-row: 1;
		grid-column: 2;
		align-self: center;
		display: grid;
		justify-items: center;
		position: relative;
		min-width: 4.5rem;
		padding: 0.5rem 0.75rem 0.45rem;
		border-radius: 14px;
		background: var(--navy-900);
	}
	.legs {
		font-size: 2.6rem;
		font-weight: 700;
		line-height: 1;
	}
	.legs i {
		font-style: normal;
		color: var(--muted);
		margin: 0 0.12em;
	}
	.time {
		font-size: 2.2rem;
		font-weight: 750;
	}
	.lbl {
		font-size: 0.85rem;
		color: var(--text-2);
	}
	.throw {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem 0.9rem;
		padding: 0.7rem 1rem;
	}
	.who {
		font-weight: 600;
	}
	.darts {
		display: inline-flex;
		gap: 0.35rem;
	}
	.darts span {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 2rem;
		border: 1px dashed var(--line-strong);
		border-radius: var(--r-sm);
		font-size: 1.2rem;
		font-weight: 700;
	}
	.darts .set {
		border: none;
		background: var(--blue-strong);
	}
	.co {
		padding: 0.15rem 0.6rem;
		border-radius: var(--r-sm);
		background: #0c5c37;
		color: #d6ffe8;
		font-weight: 600;
		font-size: 1.1rem;
	}
	.facts {
		margin: 0;
		padding: 0.6rem 1rem 0.75rem;
		text-align: center;
		font-size: 0.9rem;
		color: var(--text-2);
	}
	.cols {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: 1.5rem;
		margin-top: 1.5rem;
		align-items: start;
	}
	.cols section {
		min-width: 0;
	}
	.leginfo {
		margin: 0.5rem 0 0.6rem;
		font-size: 0.92rem;
		color: var(--text-2);
	}
	.leginfo strong {
		color: var(--text);
	}
	.sheet,
	.cmp {
		background: var(--navy-850);
		border-radius: 16px;
		overflow: hidden;
	}
	.r {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 2rem minmax(0, 1fr);
		align-items: center;
	}
	.r + .r {
		border-top: 1px solid var(--line);
	}
	.r.h {
		padding: 0.7rem 0;
		font-size: 0.88rem;
		font-weight: 600;
		text-align: center;
	}
	.r.h span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0 0.5rem;
	}
	.nr {
		text-align: center;
		color: var(--muted);
	}
	.v {
		display: grid;
		grid-template-columns: 1fr 1fr;
		align-items: baseline;
		padding: 0.4rem 0.7rem;
		min-height: 3.2rem;
	}
	.pts {
		font-size: 1.4rem;
		font-weight: 700;
		line-height: 1.2;
	}
	.after {
		font-size: 1.15rem;
		color: var(--text-2);
		text-align: right;
	}
	.d {
		grid-column: 1 / -1;
		font-size: 0.95rem;
		color: var(--muted);
	}
	.v.s1 {
		text-align: right;
	}
	.v.s1 .pts {
		order: 2;
	}
	.v.s1 .after {
		text-align: left;
	}
	.v.s1 .d {
		order: 3;
	}
	.ton {
		color: var(--link);
	}
	.max {
		color: #ff7a83;
	}
	.out {
		color: #6be7a6;
	}
	.bust {
		color: var(--muted);
	}
	.empty {
		margin: 0;
		padding: 1rem;
		text-align: center;
	}
	.c {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.2rem 0.5rem;
		padding: 0.55rem 1rem 0.65rem;
	}
	.c + .c {
		border-top: 1px solid var(--line);
	}
	.c .num {
		font-size: 1.3rem;
		font-weight: 600;
		line-height: 1.2;
		color: var(--text-2);
	}
	.c .num.best {
		color: var(--text);
		font-weight: 700;
	}
	.c .right {
		text-align: right;
	}
	.bars {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.3rem;
	}
	.bars i {
		height: 6px;
		border-radius: 4px;
		background: var(--navy-600);
		transition: width 0.4s;
	}
	.bars i:first-child {
		justify-self: end;
	}
	.bars i.best {
		background: var(--link);
	}
</style>
