<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import { fav } from '$lib/fav.svelte';
	import { formatTime, nameOf, plannedStart, roundLabel } from '$lib/logic/derive';
	import type { MatchRow } from '$lib/db-types';
	import Avatar from './Avatar.svelte';
	import MatchCard from './MatchCard.svelte';

	/** „Mein Spieler“: auf der Startseite sofort sehen, wann und wo er dran ist. */
	const id = $derived(fav.id);
	const players = $derived(store.view.players);
	const valid = $derived(!!id && !!players[id]);
	const mine = $derived(
		valid ? store.data.matches.filter((m) => m.player_a === id || m.player_b === id) : []
	);
	const live = $derived(mine.find((m) => m.status === 'live'));
	const next = $derived(
		mine
			.filter((m) => m.status === 'scheduled')
			.sort(
				(a, b) =>
					(plannedStart(a, store.data.settings, store.data.matches)?.getTime() ?? 0) -
					(plannedStart(b, store.data.settings, store.data.matches)?.getTime() ?? 0)
			)[0]
	);
	const scoring = $derived(
		valid
			? store.data.matches
					.filter((m) => m.scorer_id === id && m.status !== 'finished')
					.sort(
						(a, b) =>
							(plannedStart(a, store.data.settings, store.data.matches)?.getTime() ?? 0) -
							(plannedStart(b, store.data.settings, store.data.matches)?.getTime() ?? 0)
					)[0]
			: undefined
	);
	const lastKo = $derived(
		mine.filter((m) => m.stage === 'ko' && m.status === 'finished').sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))[0]
	);
	const out = $derived.by(() => {
		if (!valid || live || next) return '';
		if (lastKo && lastKo.winner_id && lastKo.winner_id !== id) {
			if (lastKo.round === 'F') return 'Zweiter Platz – Glückwunsch!';
			if (lastKo.round === 'P3') return 'Vierter Platz';
			return `Ausgeschieden im ${roundLabel(lastKo)}`;
		}
		if (lastKo?.winner_id === id && lastKo.round === 'F') return 'Turniersieger! 🏆';
		if (lastKo?.winner_id === id && lastKo.round === 'P3') return 'Dritter Platz!';
		return '';
	});
	const group = $derived(store.view.standings.find((s) => s.rows.some((r) => r.playerId === id)));
	const row = $derived(group?.rows.find((r) => r.playerId === id));
	function when(m: MatchRow): string {
		const t = formatTime(plannedStart(m, store.data.settings, store.data.matches));
		return t ? ` um ${t} Uhr` : '';
	}
</script>

{#if valid}
	<section class="my">
		<header>
			<a class="me" href="/spieler/{id}">
				<Avatar playerId={id} size={2.8} ring />
				<span class="txt">
					<span class="lbl">Mein Spieler</span>
					<strong>{nameOf(players, id)}</strong>
				</span>
			</a>
			{#if group && row}
				<a class="rank" href="/tabellen?g={group.group.id}">Gruppe {group.group.id}, Platz {row.rank}</a>
			{/if}
		</header>
		{#if live || next}
			<MatchCard match={(live ?? next)!} focus={id} showQueue />
		{:else}
			<p class="out">{out || 'Gerade kein Spiel geplant.'}</p>
		{/if}
		{#if scoring && scoring.status === 'scheduled'}
			<a class="scorer" href="/spiel/{scoring.id}">
				Zählt{when(scoring)} auf Scheibe {scoring.board}: {nameOf(players, scoring.player_a, '?')} – {nameOf(players, scoring.player_b, '?')}
			</a>
		{/if}
	</section>
{/if}

<style>
	.my {
		display: grid;
		gap: 0.7rem;
		padding: 0.9rem;
		border: 1px solid var(--blue);
		border-radius: var(--r-lg);
		background: linear-gradient(160deg, rgba(59, 130, 240, 0.16), transparent 60%), var(--navy-850);
		min-width: 0;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.me {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		min-width: 0;
		color: var(--text);
		text-decoration: none;
	}
	.txt {
		display: grid;
		line-height: 1.25;
		min-width: 0;
	}
	.txt strong {
		font-size: 1.2rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.lbl {
		font-size: 0.82rem;
		color: var(--text-2);
	}
	.rank {
		flex: none;
		font-size: 0.88rem;
		padding: 0.6rem 0;
	}
	.out {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 600;
		color: var(--gold);
	}
	.scorer {
		font-size: 0.92rem;
		color: var(--text-2);
		text-decoration: none;
	}
</style>
