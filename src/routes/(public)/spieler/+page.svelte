<script lang="ts">
	import PlayerSearch from '$lib/components/PlayerSearch.svelte';
	import { store } from '$lib/data/store.svelte';
</script>

<h2 class="page-title">Spieler</h2>
{#if store.data.players.length === 0}
	<p class="muted">Es sind noch keine Spieler eingetragen.</p>
{:else}
	<div class="wrap"><PlayerSearch showAll /></div>
{/if}

<style>
	.wrap {
		max-width: 40rem;
	}
</style>
