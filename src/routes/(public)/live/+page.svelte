<script lang="ts">
	import BoardLive from '$lib/components/BoardLive.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import { store } from '$lib/data/store.svelte';
	import { upcomingForBoard } from '$lib/logic/derive';
	import { BOARD_COUNT } from '$lib/logic/plans';

	const boards = Array.from({ length: BOARD_COUNT }, (_, i) => i + 1);
	const next = $derived(boards.flatMap((b) => upcomingForBoard(store.data.matches, b, 1)));
	const recent = $derived(
		store.data.matches
			.filter((m) => m.status === 'finished')
			.sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))
			.slice(0, 6)
	);
</script>

<h2 class="page-title">Live</h2>
{#if store.data.matches.length === 0}
	<p class="muted">Sobald der Spielplan steht, laufen hier die Spielstände der vier Scheiben live.</p>
{:else}
	<div class="boards">
		{#each boards as b (b)}<BoardLive board={b} />{/each}
	</div>

	{#if next.length}
		<h2 class="sec">Danach</h2>
		<div class="cards">
			{#each next as m (m.id)}<MatchCard match={m} showQueue />{/each}
		</div>
	{/if}
	{#if recent.length}
		<div class="sec head">
			<h2>Letzte Ergebnisse</h2>
			<a href="/spielplan?s=finished">Alle Ergebnisse</a>
		</div>
		<div class="cards">
			{#each recent as m (m.id)}<MatchCard match={m} />{/each}
		</div>
	{/if}
{/if}

<style>
	.boards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: 0.8rem;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 0.6rem;
	}
	.sec {
		margin-top: 1.75rem;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
</style>
