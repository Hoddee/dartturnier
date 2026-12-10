<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import {
		currentMatchForBoard,
		formatTime,
		koPlaceholders,
		nameOf,
		plannedStart,
		roundLabel,
		upcomingForBoard
	} from '$lib/logic/derive';
	import { BOARD_COUNT } from '$lib/logic/plans';
	import type { MatchRow } from '$lib/db-types';

	/** Die nächsten Spiele je Scheibe – damit jeder sieht, wann und wo er dran ist. */
	interface Props {
		perBoard?: number;
		/** Namen untereinander (schmale Spalten, z. B. Handy/Live-Seite) */
		stacked?: boolean;
	}
	let { perBoard = 3, stacked = false }: Props = $props();

	const players = $derived(store.view.players);
	const placeholders = $derived(koPlaceholders(store.view.groups.map((g) => g.id)));
	const boards = Array.from({ length: BOARD_COUNT }, (_, i) => i + 1);

	function list(b: number): MatchRow[] {
		const cur = currentMatchForBoard(store.data.matches, b);
		const next = upcomingForBoard(store.data.matches, b, perBoard + 1);
		// das laufende/aktuelle Spiel steht schon oben auf der Scheibe
		return next.filter((m) => m.id !== cur?.id).slice(0, perBoard);
	}
	function who(m: MatchRow, slot: 0 | 1): string {
		const id = slot === 0 ? m.player_a : m.player_b;
		return id ? nameOf(players, id) : (placeholders[m.id]?.[slot] ?? 'offen');
	}
	function scorer(m: MatchRow): string {
		if (m.scorer_id) return nameOf(players, m.scorer_id);
		if (m.scorer_from_loser_of) {
			const src = store.data.matches.find((x) => x.id === m.scorer_from_loser_of);
			return src ? `Verlierer ${roundLabel(src)}` : '';
		}
		return '';
	}
</script>

<div class="upnext" class:stacked>
	{#each boards as b (b)}
		{@const items = list(b)}
		<section>
			<h3>Scheibe {b}</h3>
			{#if items.length === 0}
				<p class="muted">Keine weiteren Spiele</p>
			{:else}
				<ol>
					{#each items as m (m.id)}
						<li>
							<span class="time num">{formatTime(plannedStart(m, store.data.settings, store.data.matches)) || '–'}</span>
							<div class="body">
								<span class="pair">
									<span class:tbd={!m.player_a}>{who(m, 0)}</span>
									<span class="vs">–</span>
									<span class:tbd={!m.player_b}>{who(m, 1)}</span>
								</span>
								<span class="meta">
									{roundLabel(m)}{#if scorer(m)} · Zähler: {scorer(m)}{/if}
								</span>
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	{/each}
</div>

<style>
	.upnext {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1rem;
	}
	section {
		min-width: 0;
		background: var(--navy-850);
		border: 1px solid var(--line);
		border-radius: var(--r-lg);
		padding: 1rem 1.1rem;
	}
	h3 {
		margin: 0 0 0.6rem;
		font-size: 1.2rem;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.2rem;
	}
	li {
		display: flex;
		gap: 0.8rem;
		align-items: baseline;
		padding: 0.5rem 0;
		border-top: 1px solid var(--line);
	}
	li:first-child {
		border-top: none;
	}
	.time {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--gold);
		min-width: 3.6rem;
	}
	.body {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		overflow: hidden;
	}
	.pair {
		display: block;
		font-size: 1.2rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.vs {
		color: var(--muted);
		margin: 0 0.25rem;
	}
	.tbd {
		color: var(--text-2);
		font-weight: 500;
	}
	.meta {
		display: block;
		color: var(--text-2);
		font-size: 0.9rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.muted {
		margin: 0;
	}
	.stacked .pair span:not(.vs) {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.stacked .vs {
		display: none;
	}
	.stacked .pair {
		font-size: 1.02rem;
		line-height: 1.3;
	}
	.stacked .time {
		font-size: 1.2rem;
		min-width: 3rem;
	}
	.stacked h3 {
		font-size: 1rem;
	}
	.stacked .meta {
		font-size: 0.82rem;
		white-space: normal;
	}
	@media (max-width: 900px) {
		.upnext {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 520px) {
		.upnext {
			grid-template-columns: 1fr;
		}
	}
</style>
