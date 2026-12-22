<script lang="ts">
	import { page } from '$app/state';
	import Bracket from '$lib/components/Bracket.svelte';
	import Chips from '$lib/components/Chips.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import { store } from '$lib/data/store.svelte';
	import { setParams } from '$lib/nav';

	const ROUNDS = [
		{ value: 'R16', label: 'Achtelfinale' },
		{ value: 'QF', label: 'Viertelfinale' },
		{ value: 'SF', label: 'Halbfinale' },
		{ value: 'F', label: 'Finale' }
	];
	const ko = $derived(store.data.matches.filter((m) => m.stage === 'ko'));
	const inRound = (r: string) => ko.filter((m) => m.round === r || (r === 'F' && m.round === 'P3'));
	/** Ohne Auswahl die Runde zeigen, die gerade gespielt wird. */
	const current = $derived(ROUNDS.find((r) => inRound(r.value).some((m) => m.status !== 'finished'))?.value ?? 'F');
	const round = $derived(page.url.searchParams.get('r') ?? current);
	const list = $derived(
		inRound(round).sort((a, b) => (a.round === b.round ? a.id.localeCompare(b.id) : a.round === 'F' ? -1 : 1))
	);
</script>

<h2 class="page-title">KO-Runde</h2>
{#if ko.length === 0}
	<p class="muted">Der Turnierbaum erscheint hier, sobald der Spielplan erstellt ist.</p>
{:else}
	<!-- Handy: eine Runde nach der anderen. Ab Tablet-Breite der ganze Baum. -->
	<div class="phone">
		<Chips
			label="Runde"
			value={round}
			onselect={(v) => setParams({ r: v })}
			items={ROUNDS.map((r) => ({ ...r, live: inRound(r.value).some((m) => m.status === 'live') }))}
		/>
		<div class="cards">
			{#each list as m (m.id)}<MatchCard match={m} showQueue />{/each}
		</div>
	</div>
	<div class="wide"><Bracket /></div>
	<p class="muted note">Spieler aus derselben Gruppe können sich frühestens im Finale wieder begegnen.</p>
{/if}

<style>
	.wide {
		display: none;
	}
	.cards {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.8rem;
	}
	.note {
		margin-top: 1.25rem;
		font-size: 0.9rem;
	}
	@media (min-width: 860px) {
		.phone {
			display: none;
		}
		.wide {
			display: block;
		}
	}
</style>
