<script lang="ts">
	import { page } from '$app/state';
	import { store } from '$lib/data/store.svelte';
	import { checkoutRate, first9Average } from '$lib/engine/match';
	import { formatAverage, formatPercent } from '$lib/logic/derive';
	import { fav } from '$lib/fav.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import BackLink from '$lib/components/BackLink.svelte';

	const id = $derived(page.params.id ?? '');
	const player = $derived(store.view.players[id]);
	const totals = $derived(store.view.totals[id]);
	const group = $derived(store.view.groups.find((g) => g.playerIds.includes(id)));
	const standing = $derived(
		store.view.standings.find((s) => s.group.id === group?.id)?.rows.find((r) => r.playerId === id)
	);

	const matches = $derived(
		store.data.matches
			.filter((m) => m.player_a === id || m.player_b === id)
			.sort((a, b) => (a.stage === b.stage ? (a.queue_index ?? 0) - (b.queue_index ?? 0) : a.stage === 'group' ? -1 : 1))
	);

	const sections = $derived(
		[
			{ title: 'Läuft gerade', items: matches.filter((m) => m.status === 'live') },
			{ title: 'Kommende Spiele', items: matches.filter((m) => m.status === 'scheduled') },
			{ title: 'Ergebnisse', items: matches.filter((m) => m.status === 'finished').reverse() }
		].filter((x) => x.items.length)
	);

	const stats = $derived(totals?.stats);
	const rate = $derived(stats ? checkoutRate(stats) : null);
	const tiles = $derived(
		stats
			? [
					{ label: '3-Dart-Average', value: formatAverage(totals!.average) },
					{ label: 'First 9 Average', value: stats.first9Darts ? formatAverage(first9Average(stats)) : '–' },
					{
						label: rate === null ? 'Checkout-Quote' : `Checkout-Quote (${stats.legsWon}/${stats.doubleDarts})`,
						value: rate === null ? '–' : formatPercent(rate)
					},
					{ label: 'Höchste Aufnahme', value: stats.highestVisit || '–' },
					{ label: 'Höchstes Finish', value: stats.highestFinish || '–' },
					{ label: '180er', value: stats.count180 },
					{ label: '140+', value: stats.count140Plus },
					{ label: '100+', value: stats.count100Plus },
					{ label: 'Bestes Leg', value: stats.bestLegDarts ? `${stats.bestLegDarts} Darts` : '–' },
					{ label: 'Legs', value: `${stats.legsWon} / ${stats.legsPlayed}` }
				]
			: []
	);
</script>

<BackLink fallback="/spieler" />

{#if !player}
	<p class="muted">Spieler nicht gefunden. <a href="/spieler">Zur Spielerliste</a></p>
{:else}
	<header class="head">
		<Avatar playerId={id} size={5} ring />
		<div>
		<h2>{player.name}</h2>
		<p class="muted">
			{[
				group ? `Gruppe ${group.id}` : '',
				standing ? `Platz ${standing.rank}` : '',
								totals ? `${totals.matchesWon} von ${totals.matchesPlayed} Spielen gewonnen` : ''
			]
				.filter(Boolean)
				.join(' · ')}
		</p>
		</div>
	</header>

	<button class="btn pin" class:primary={fav.id !== id} aria-pressed={fav.id === id} onclick={() => fav.set(fav.id === id ? '' : id)}>
		{fav.id === id ? 'Nicht mehr merken' : 'Als „Mein Spieler“ merken'}
	</button>

	{#each sections as sec (sec.title)}
		<h3 class="mh">{sec.title}</h3>
		<div class="cards">
			{#each sec.items as m (m.id)}<MatchCard match={m} focus={id} showQueue />{/each}
		</div>
	{/each}

	<h3 class="mh">Statistik</h3>
	{#if tiles.length}
		<div class="tiles">
			{#each tiles as t (t.label)}
				<div class="tile">
					<span class="v num">{t.value}</span>
					<span class="l muted">{t.label}</span>
				</div>
			{/each}
		</div>
	{:else}
		<p class="muted">Noch keine geworfenen Darts.</p>
	{/if}
{/if}

<style>
	.head {
		margin-top: 0.75rem;
		display: flex;
		align-items: center;
		gap: 1.25rem;
		margin-bottom: 1.25rem;
	}
	.head h2 {
		font-size: clamp(1.7rem, 7.5vw, 2.8rem);
		font-weight: 850;
		font-stretch: 112%;
		letter-spacing: -0.025em;
		line-height: 1.02;
		overflow-wrap: anywhere;
		margin-bottom: 0.15rem;
	}
	.head p {
		margin: 0;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
		gap: 0.75rem;
	}
	.tile {
		display: flex;
		flex-direction: column;
		background: var(--navy-850);
		border-radius: 16px;
		padding: 0.9rem 1rem;
	}
	.tile:first-child {
		background: var(--blue-strong);
		--muted: #dbe6ff;
	}
	.v {
		font-size: 2.6rem;
		font-weight: 800;
		line-height: 1.1;
	}
	.l {
		font-size: 0.85rem;
	}
	.mh {
		margin-top: 1.5rem;
	}
	.pin {
		width: 100%;
		max-width: 20rem;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 0.6rem;
	}
</style>
