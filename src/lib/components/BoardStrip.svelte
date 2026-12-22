<script lang="ts">
	/** Alle Scheiben als schmale Leiste für den Fernseher, damit Tabellen und Turnierbaum groß Platz haben. */
	import { holds } from '$lib/data/holds.svelte';
	import { store } from '$lib/data/store.svelte';
	import { currentMatchForBoard, formatTime, matchState, plannedStart, roundLabel, slotName, upcomingForBoard } from '$lib/logic/derive';
	import { BOARD_COUNT } from '$lib/logic/plans';
	import Roll from './Roll.svelte';

	const items = $derived(
		Array.from({ length: BOARD_COUNT }, (_, i) => {
			const done = holds.byBoard[i + 1] ? store.data.matches.find((x) => x.id === holds.byBoard[i + 1]) : null;
			const m = done ?? currentMatchForBoard(store.data.matches, i + 1) ?? upcomingForBoard(store.data.matches, i + 1, 1)[0] ?? null;
			const live = m?.status === 'live' && m.first_thrower_set;
			return { board: i + 1, m, ms: m && live ? matchState(m, store.data.dartsByMatch[m.id]) : null };
		})
	);
</script>

<section class="strip">
	{#each items as { board, m, ms } (board)}
		<div class="b" class:on-blue={m?.status === 'live'} class:gold={m?.status === 'finished'}>
			<div class="top">
				<strong>Scheibe {board}</strong>
				{#if m}
					<span>{roundLabel(m)}</span>
					<span class="st">
						{#if m.status === 'live'}<span class="live-dot"></span>{ms ? 'Live' : 'Ausbullen'}{:else if m.status === 'finished'}Beendet{:else}{formatTime(plannedStart(m, store.data.settings, store.data.matches))}{/if}
					</span>
				{/if}
			</div>
			{#if m}
				{#each [0, 1] as const as s (s)}
					<div class="line" class:lost={!!m.winner_id && m.winner_id !== (s === 0 ? m.player_a : m.player_b)} class:throwing={ms && !ms.finished && ms.currentPlayer === s}>
						<span class="name">{slotName(m, s, store.view.players, store.view.placeholders)}</span>
						{#if ms}
							<span class="rest num"><Roll value={ms.remaining[s]} /></span>
							<span class="legs num">{ms.legsWon[s]}</span>
						{:else if m.status === 'finished'}
							<span class="legs num">{s === 0 ? m.legs_a : m.legs_b}</span>
						{/if}
					</div>
				{/each}
			{:else}
				<p class="muted">Keine Spiele mehr</p>
			{/if}
		</div>
	{/each}
</section>

<style>
	.strip {
		position: relative;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1rem;
	}
	.b {
		min-width: 0;
		min-height: 10.2rem;
		padding: 0.9rem 1.2rem;
		border-radius: var(--r-lg);
		background: var(--navy-850);
	}
	.b.on-blue {
		background: var(--blue-strong);
	}
	.b.gold {
		--text: #1d1500;
		--text-2: #4d3c05;
		background: var(--gold);
		color: var(--text);
	}
	.lost .name {
		opacity: 0.62;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		margin-bottom: 0.4rem;
		font-size: 1.05rem;
		color: var(--text-2);
		white-space: nowrap;
	}
	.top strong {
		font-weight: 800;
		color: var(--text);
	}
	.st {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 650;
		color: var(--text);
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		min-height: 2.9rem;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.45rem;
		font-weight: 650;
	}
	.on-blue .line:not(.throwing) {
		color: var(--muted);
	}
	.rest {
		font-size: 2.9rem;
		line-height: 1;
		font-weight: 800;
	}
	.legs {
		min-width: 2.2rem;
		border-radius: var(--r-sm);
		background: rgba(5, 10, 21, 0.4);
		color: #fff;
		text-align: center;
		font-size: 1.7rem;
		line-height: 2.2rem;
		font-weight: 700;
	}
</style>
