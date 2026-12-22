<script lang="ts">
	import { page } from '$app/state';
	import Chips from '$lib/components/Chips.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import StandingsTable from '$lib/components/StandingsTable.svelte';
	import { store } from '$lib/data/store.svelte';
	import { setParams } from '$lib/nav';

	const standings = $derived(store.view.standings);
	const picked = $derived(page.url.searchParams.get('g') ?? '');
	const one = $derived(standings.find((s) => s.group.id === picked));
	const matches = $derived(
		store.data.matches
			.filter((m) => m.stage === 'group' && m.group_id === picked)
			.sort((a, b) => (a.queue_index ?? 0) - (b.queue_index ?? 0))
	);
	const live = $derived(new Set(store.data.matches.filter((m) => m.status === 'live').map((m) => m.group_id)));
</script>

<h2 class="page-title">Gruppen</h2>
{#if standings.length === 0}
	<p class="muted">Die Gruppen sind noch nicht eingeteilt.</p>
{:else}
	<div class="filters">
		<Chips
			label="Gruppe"
			value={one ? picked : ''}
			onselect={(v) => setParams({ g: v || null })}
			items={[
				{ value: '', label: 'Alle' },
				...standings.map((s) => ({ value: s.group.id, label: s.group.id, live: live.has(s.group.id) }))
			]}
		/>
	</div>

	{#if one}
		<div class="one">
			<StandingsTable standings={one} />
			<div>
				<h3>Spiele der Gruppe {picked}</h3>
				<div class="cards">
					{#each matches as m (m.id)}<MatchCard match={m} showQueue />{:else}
						<p class="muted">Der Spielplan ist noch nicht erstellt.</p>{/each}
				</div>
			</div>
		</div>
	{:else}
		<div class="grid">
			{#each standings as s (s.group.id)}
				<div>
					<StandingsTable standings={s} />
					<a class="more" href="/tabellen?g={s.group.id}">Spiele der Gruppe {s.group.id}</a>
				</div>
			{/each}
		</div>
	{/if}
	<p class="muted note">
		Die ersten beiden jeder Gruppe kommen ins Achtelfinale. Bei Punktgleichheit entscheidet zuerst der direkte Vergleich.
	</p>
{/if}

<style>
	.filters {
		margin-bottom: 1rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
		gap: 1rem;
	}
	.one {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr));
		gap: 1.25rem;
		align-items: start;
	}
	.cards {
		display: grid;
		gap: 0.6rem;
	}
	.more {
		display: inline-block;
		padding: 0.6rem 0.25rem;
		font-weight: 600;
	}
	.note {
		margin-top: 1.25rem;
		font-size: 0.9rem;
	}
</style>
