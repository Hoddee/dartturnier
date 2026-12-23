<script lang="ts">
	/** KO-Baum als Zeichnung in Millimetern (277 × 190, A4 quer), mit Schreiblinien für Namen und Legs. */
	import type { MatchRow } from '$lib/db-types';
	import { formatTime, plannedStart } from '$lib/logic/derive';
	import { KO_ROUND_LABELS, type KoRound } from '$lib/tournament/knockout';
	import { store } from '$lib/data/store.svelte';

	interface Props {
		matches: MatchRow[];
		placeholders: Record<string, [string, string]>;
		results: boolean;
		/** Mit Feldern zum Eintragen, sonst nur die Paarungen. */
		fill: boolean;
	}
	let { matches, placeholders, results, fill }: Props = $props();

	const W = 60;
	const ROW = 7;
	const GAP = 12.3;
	const TOP = 27;
	const STEP = 20.3;
	const x = (col: number) => col * (W + GAP);
	const COLS: { round: KoRound; n: number }[] = [
		{ round: 'R16', n: 8 },
		{ round: 'QF', n: 4 },
		{ round: 'SF', n: 2 },
		{ round: 'F', n: 1 }
	];
	/** Mitte des i-ten Spiels (0-basiert) einer Spalte */
	const mid = (col: number, i: number) => TOP + STEP * (2 ** col * (i + 0.5));

	const boxes = $derived([
		...COLS.flatMap((c, col) =>
			Array.from({ length: c.n }, (_, i) => ({ id: `${c.round}-${i + 1}`, x: x(col), y: mid(col, i), col, i }))
		),
		{ id: 'P3-1', x: x(3), y: mid(3, 0) + 47, col: -1, i: 0 }
	]);
	const row = (id: string) => matches.find((m) => m.id === id);
	const name = (id: string | null | undefined) => ((results || !fill) && id && store.view.players[id]?.name) || '';
	const info = (m: MatchRow | undefined) =>
		m ? [formatTime(plannedStart(m, store.data.settings, matches)), m.board ? `Scheibe ${m.board}` : ''].filter(Boolean).join(' · ') : '';
	const hint = (s: string) => s.replace('Achtelfinale', 'AF').replace('Viertelfinale', 'VF').replace('Halbfinale', 'HF');
	const legs = (round: KoRound) => matches.find((m) => m.round === round)?.legs_to_win;
	const number = (id: string) => ({ R16: 'AF ', QF: 'VF ', SF: 'HF ' })[id.split('-')[0]] ?? '';
	const final = $derived(row('F-1'));
</script>

<svg viewBox="0 0 277 190" class="bracket" role="img" aria-label="Turnierbaum zum Ausfüllen">
	<text x="0" y="7" class="title">KO-Runde</text>
	<text x="277" y="7" class="sub" text-anchor="end">{store.data.settings.name}</text>
	{#each COLS as c, col (c.round)}
		<text x={x(col)} y="19" class="head">{KO_ROUND_LABELS[c.round]}</text>
		<text x={x(col) + W} y="19" class="sub" text-anchor="end">{legs(c.round)} Legs</text>
	{/each}

	{#each boxes as b (b.id)}
		{@const m = row(b.id)}
		{@const done = results && fill && m?.status === 'finished'}
		{#if b.col >= 0 && b.col < 3}
			{@const to = mid(b.col + 1, Math.floor(b.i / 2))}
			<path class="link" d="M{b.x + W} {b.y}h{GAP / 2}V{to}h{GAP / 2}" />
		{/if}
		{#if b.id === 'P3-1'}
			<text x={b.x} y={b.y - ROW - 6.5} class="head">Spiel um Platz 3</text>
			<text x={b.x + W} y={b.y - ROW - 6.5} class="sub" text-anchor="end">{legs('P3')} Legs</text>
		{/if}
		<text x={b.x} y={b.y - ROW - 1.1} class="info">
			{#if number(b.id)}<tspan class="nr">{number(b.id)}{b.i + 1}</tspan>{/if}
			<tspan dx={number(b.id) ? 1 : 0}>{info(m)}</tspan>
		</text>
		<rect x={b.x} y={b.y - ROW} width={W} height={ROW * 2} class="box" />
		<path class="thin" d="M{b.x} {b.y}h{W}{fill ? `M${b.x + W - 9} ${b.y - ROW}v${ROW * 2}` : ''}" />
		{#each [0, 1] as const as s (s)}
			{@const n = name(s ? m?.player_b : m?.player_a)}
			{@const y = b.y - ROW + s * ROW}
			{#if n}
				<text x={b.x + 1.6} y={y + 4.9} class="name" class:won={done && m?.winner_id === (s ? m?.player_b : m?.player_a)} style:font-size="{Math.min(4, 80 / n.length)}px">{n}</text>
			{:else if !fill}
				<text x={b.x + 1.6} y={y + 4.8} class="slot">{hint(placeholders[b.id]?.[s] ?? '')}</text>
			{:else}
				<text x={b.x + 1.2} y={y + 2.4} class="hint">{hint(placeholders[b.id]?.[s] ?? '')}</text>
			{/if}
			{#if done}<text x={b.x + W - 4.5} y={y + 5} class="name won" text-anchor="middle">{s ? m?.legs_b : m?.legs_a}</text>{/if}
		{/each}
	{/each}

	{#if fill}
	<g transform="translate({x(3)} {mid(3, 0) - 45})">
		<text x="0" y="0" class="head">Turniersieger</text>
		<path class="winner" d="M0 14h{W}" />
		{#if final?.status === 'finished' && name(final.winner_id)}
			<text x="0" y="11.5" class="name won" style:font-size="{Math.min(6, 95 / name(final.winner_id).length)}px">{name(final.winner_id)}</text>
		{/if}
	</g>
	{/if}
</svg>

<style>
	.bracket {
		display: block;
		font-family: var(--font);
		fill: #000;
	}
	.title {
		font-size: 8px;
		font-weight: 850;
		font-stretch: var(--w-title);
	}
	.head {
		font-size: 4.2px;
		font-weight: 800;
	}
	.sub,
	.info {
		font-size: 3px;
		fill: #333;
	}
	.nr,
	.won {
		font-weight: 800;
	}
	.hint {
		font-size: 2.1px;
		fill: #555;
	}
	.slot {
		font-size: 3.6px;
		fill: #333;
	}
	.name {
		font-size: 4px;
		font-weight: 550;
	}
	.name.won {
		font-weight: 850;
	}
	.box,
	.thin,
	.link,
	.winner {
		fill: none;
		stroke: #000;
	}
	.box {
		stroke-width: 0.4;
	}
	.thin,
	.link {
		stroke-width: 0.2;
	}
	.winner {
		stroke-width: 0.7;
	}
</style>
