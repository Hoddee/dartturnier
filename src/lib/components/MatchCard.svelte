<script lang="ts">
	/** Ein Spiel als antippbare Karte. Führt immer zur Detailseite des Spiels. */
	import { store } from '$lib/data/store.svelte';
	import { beforeText, formatTime, matchesBefore, matchState, plannedStart, roundLabel, slotName } from '$lib/logic/derive';
	import type { MatchRow } from '$lib/db-types';

	interface Props {
		match: MatchRow;
		/** Diesen Spieler hervorheben (Spielerprofil, Suche) */
		focus?: string | null;
		/** Bei offenen Spielen zeigen, wie viele Spiele auf der Scheibe noch davor kommen */
		showQueue?: boolean;
	}
	let { match: m, focus = null, showQueue = false }: Props = $props();

	const ms = $derived(m.status === 'live' && m.first_thrower_set ? matchState(m, store.data.dartsByMatch[m.id]) : null);
	const time = $derived(formatTime(plannedStart(m, store.data.settings, store.data.matches)));
	const queue = $derived(showQueue && m.player_a && m.player_b ? beforeText(matchesBefore(m, store.data.matches)) : '');
</script>

<a class="mc {m.status}" href="/spiel/{m.id}">
	<span class="top">
		<span class="round">{roundLabel(m)}</span>
		{#if m.board}<span class="board">Scheibe {m.board}</span>{/if}
		<span class="state">
			{#if m.status === 'live'}<span class="live-dot"></span> {m.first_thrower_set ? 'Live' : 'Ausbullen'}
			{:else if m.status === 'finished'}Beendet
			{:else}<span class="num time">{time}</span>{/if}
		</span>
	</span>
	{#each [0, 1] as const as s (s)}
		{@const pid = s === 0 ? m.player_a : m.player_b}
		<span
			class="line"
			class:won={!!m.winner_id && m.winner_id === pid}
			class:lost={!!m.winner_id && m.winner_id !== pid}
			class:throwing={ms && !ms.finished && ms.currentPlayer === s}
			class:focus={!!focus && focus === pid}
			class:tbd={!pid}
		>
			<span class="name">{slotName(m, s, store.view.players, store.view.placeholders)}</span>
			{#if ms}<span class="rest num">{ms.remaining[s]}</span>{/if}
			{#if m.status !== 'scheduled'}<span class="legs num">{s === 0 ? m.legs_a : m.legs_b}</span>{/if}
		</span>
	{/each}
	{#if queue && m.status === 'scheduled'}<span class="queue">{queue}</span>{/if}
</a>

<style>
	.mc {
		display: grid;
		gap: 0.15rem;
		padding: 0.7rem 0.9rem 0.75rem;
		background: var(--navy-850);
		border: 1px solid var(--line);
		border-radius: 14px;
		color: var(--text);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 0.12s,
			background 0.12s;
		min-width: 0;
	}
	.mc:active {
		transform: scale(0.985);
		background: var(--navy-800);
	}
	@media (hover: hover) {
		.mc:hover {
			background: var(--navy-800);
		}
	}
	.live {
		border-color: rgba(236, 35, 48, 0.6);
		background: linear-gradient(100deg, rgba(236, 35, 48, 0.13), transparent 55%), var(--navy-850);
	}
	.top {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.82rem;
		color: var(--muted);
		margin-bottom: 0.1rem;
	}
	.round,
	.board {
		white-space: nowrap;
	}
	.round {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.state {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		white-space: nowrap;
		font-weight: 600;
	}
	.live .state {
		color: var(--text);
	}
	.time {
		font-size: 1.1rem;
		line-height: 1;
		font-weight: 700;
		color: var(--gold);
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 1.75rem;
		min-width: 0;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
		font-size: 1.05rem;
	}
	.tbd .name {
		color: var(--muted);
		font-weight: 500;
		font-size: 0.95rem;
	}
	.lost .name {
		color: var(--text-2);
		font-weight: 500;
	}
	.won .name,
	.won .legs {
		color: var(--gold);
	}
	.focus .name {
		text-decoration: underline;
		text-decoration-color: var(--blue);
		text-decoration-thickness: 2px;
		text-underline-offset: 0.25em;
	}
	.rest {
		font-size: 1.35rem;
		font-weight: 700;
		line-height: 1;
		color: var(--muted);
	}
	.throwing .rest {
		color: var(--text);
	}
	.throwing .name::after {
		content: '';
		display: inline-block;
		margin-left: 0.45rem;
		vertical-align: 0.12em;
		border-left: 0.42rem solid var(--blue);
		border-block: 0.3rem solid transparent;
	}
	.legs {
		min-width: 1.7rem;
		text-align: center;
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.5rem;
		border-radius: var(--r-sm);
		background: var(--navy-950);
	}
	.queue {
		font-size: 0.82rem;
		color: var(--text-2);
	}
</style>
