<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import { koPlaceholders, nameOf } from '$lib/logic/derive';
	import { buildKnockout, KO_ROUND_LABELS, type KoRound } from '$lib/tournament/knockout';
	import type { MatchRow } from '$lib/db-types';

	interface Props {
		/** Platzsparend für den Fernseher */
		compact?: boolean;
		/** Nur diese Runden zeigen (z. B. ab dem Halbfinale nur noch den Weg ins Finale) */
		rounds?: KoRound[];
	}
	let { compact = false, rounds = ['R16', 'QF', 'SF', 'F'] }: Props = $props();
	const ROUNDS = $derived(rounds);
	const groupIds = $derived(store.view.groups.map((g) => g.id));
	const placeholders = $derived(koPlaceholders(groupIds.length === 8 ? groupIds : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']));
	const byId = $derived(new Map(store.data.matches.filter((m) => m.stage === 'ko').map((m) => [m.id, m])));
	const defs = buildKnockout(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
	const players = $derived(store.view.players);

	function slot(m: MatchRow | undefined, id: string, s: 0 | 1) {
		const pid = m ? (s === 0 ? m.player_a : m.player_b) : null;
		return {
			pid,
			name: pid ? nameOf(players, pid) : (placeholders[id]?.[s] ?? 'offen'),
			legs: m && m.status !== 'scheduled' ? (s === 0 ? m.legs_a : m.legs_b) : null,
			won: !!m?.winner_id && m.winner_id === pid
		};
	}
</script>

<div class="bracket" class:compact style="--cols: {ROUNDS.length}">
	{#each ROUNDS as round (round)}
		<div class="round r-{round}">
			<h3>{KO_ROUND_LABELS[round]}</h3>
			<div class="matches">
				{#each defs.filter((d) => d.round === round || (round === 'F' && d.round === 'P3')).sort((x, y) => (x.round === 'P3' ? 1 : 0) - (y.round === 'P3' ? 1 : 0)) as d (d.id)}
					{@const m = byId.get(d.id)}
					<div class="cell" class:p3cell={d.round === 'P3'} class:lit={m?.status === 'finished'}>
					<svelte:element
						this={m && !compact ? 'a' : 'div'}
						href={m && !compact ? `/spiel/${m.id}` : undefined}
						class="match"
						class:p3={d.round === 'P3'}
						class:on-blue={m?.status === 'live'}
						class:live={m?.status === 'live'}
						class:done={m?.status === 'finished'}
					>
						{#if d.round === 'P3'}<div class="tag">Spiel um Platz 3</div>{/if}
						{#each [0, 1] as const as s (s)}
							{@const x = slot(m, d.id, s)}
							<div class="line" class:won={x.won} class:empty={!x.pid}>
								<span class="name">{x.name}</span>
								<span class="num legs">{x.legs ?? ''}</span>
							</div>
						{/each}
						<div class="info muted">
							{#if m?.status === 'live'}<span class="live-dot"></span> Scheibe {m.board}{:else}
								First to {m?.legs_to_win ?? d.legsToWin}{#if m?.board}{" "}· Scheibe {m.board}{/if}{/if}
						</div>
					</svelte:element>
					</div>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.bracket {
		--gap: 2rem;
		--l: var(--navy-600);
		display: grid;
		grid-template-columns: repeat(var(--cols, 4), minmax(11.5rem, 1fr));
		gap: var(--gap);
		overflow-x: auto;
	}
	.round {
		display: flex;
		flex-direction: column;
	}
	h3 {
		font-size: 1.05rem;
	}
	.matches {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
	}
	.r-F .matches {
		min-height: 19rem;
	}
	/* Zellen gleich hoch: So liegt jedes Spiel genau mittig zwischen seinen beiden Vorgängern */
	.cell {
		position: relative;
		flex: 1;
		display: grid;
		align-content: center;
		padding: 0.3rem 0;
	}
	.round:not(:last-child) .cell::after,
	.round:not(:first-child) .cell:not(.p3cell)::before {
		content: '';
		position: absolute;
		width: calc(var(--gap) / 2);
		border: 0 solid var(--l);
	}
	.round:not(:last-child) .cell::after {
		left: 100%;
		height: 50%;
		border-right-width: 2px;
	}
	.round:not(:last-child) .cell:nth-child(odd)::after {
		top: 50%;
		border-top-width: 2px;
		border-top-right-radius: 10px;
	}
	.round:not(:last-child) .cell:nth-child(even)::after {
		bottom: 50%;
		border-bottom-width: 2px;
		border-bottom-right-radius: 10px;
	}
	.round:not(:first-child) .cell:not(.p3cell)::before {
		right: 100%;
		top: 50%;
		border-top-width: 2px;
	}
	.p3cell {
		position: absolute;
		inset: auto 0 0;
	}
	.match {
		position: relative;
		background: var(--navy-850);
		border-radius: var(--r-md);
		padding: 0.35rem 0;
		display: block;
		color: var(--text);
		text-decoration: none;
	}
	a.match:not(.live):hover {
		background: var(--navy-800);
	}
	.match.live {
		background: var(--blue-strong);
	}
	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.22rem 0.8rem;
	}
	.name {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		font-weight: 550;
	}
	.done .name,
	.done .legs {
		color: var(--muted);
	}
	.line.empty .name {
		color: var(--muted);
		font-size: 0.9rem;
	}
	.line.won .name,
	.line.won .legs {
		font-weight: 750;
		color: var(--text);
	}
	.legs {
		font-size: 1.2rem;
		font-weight: 700;
	}
	.info {
		font-size: 0.8rem;
		padding: 0.1rem 0.8rem 0.2rem;
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.tag {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-2);
		padding: 0.15rem 0.8rem 0;
	}
	.r-F .cell:not(.p3cell) .match {
		box-shadow: 0 0 0 2px var(--gold);
		margin: 2px;
	}
	.compact h3 {
		margin-bottom: 0.2rem;
	}
	.compact .cell {
		padding: 0.18rem 0;
	}
	.compact .match {
		padding: 0.2rem 0;
	}
	.compact .line {
		padding: 0.08rem 0.8rem;
	}
	.compact .info {
		display: none;
	}
</style>
