<script lang="ts">
	/** Spielersuche: Treffer mit Gruppe und dem, was als Nächstes ansteht. */
	import { store } from '$lib/data/store.svelte';
	import { formatTime, matchesSearch, plannedStart } from '$lib/logic/derive';
	import type { MatchRow } from '$lib/db-types';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		/** Ohne Eingabe alle Spieler zeigen */
		showAll?: boolean;
	}
	let { showAll = false }: Props = $props();

	let query = $state('');
	const sorted = $derived([...store.data.players].sort((a, b) => a.name.localeCompare(b.name, 'de')));
	const hits = $derived(query.trim() ? sorted.filter((p) => matchesSearch(p.name, query)) : showAll ? sorted : []);
	const groupOf = $derived(
		Object.fromEntries(store.view.groups.flatMap((g) => g.playerIds.map((id) => [id, g.id] as const)))
	);

	const startOf = (m: MatchRow) => plannedStart(m, store.data.settings, store.data.matches);
	function status(id: string): { text: string; live: boolean } {
		const mine = store.data.matches.filter((m) => m.player_a === id || m.player_b === id);
		const live = mine.find((m) => m.status === 'live');
		if (live) return { text: `spielt gerade auf Scheibe ${live.board}`, live: true };
		const next = mine
			.filter((m) => m.status === 'scheduled')
			.sort((a, b) => (startOf(a)?.getTime() ?? 0) - (startOf(b)?.getTime() ?? 0))[0];
		if (next) return { text: `nächstes Spiel ${formatTime(startOf(next))} Uhr, Scheibe ${next.board}`, live: false };
		return { text: '', live: false };
	}
</script>

<div class="search">
	<label class="sr-only" for="player-search">Spieler suchen</label>
	<span class="ico"><Icon name="search" size={22} /></span>
	<input
		id="player-search"
		type="search"
		placeholder="Spieler suchen"
		autocomplete="off"
		autocapitalize="none"
		spellcheck="false"
		enterkeyhint="search"
		bind:value={query}
	/>
	{#if query.trim() && hits.length === 0}
		<p class="none muted" role="status">Kein Spieler mit „{query.trim()}“ gefunden.</p>
	{:else if hits.length}
		<ul>
			{#each hits as p (p.id)}
				{@const st = status(p.id)}
				<li>
					<a href="/spieler/{p.id}">
						<Avatar playerId={p.id} size={2.6} />
						<span class="txt">
							<strong>{p.name}</strong>
							<span class="sub">
								{#if st.live}<span class="live-dot"></span>{/if}
								{[groupOf[p.id] ? `Gruppe ${groupOf[p.id]}` : '', st.text].filter(Boolean).join(' · ')}
							</span>
						</span>
						<span class="go"><Icon name="next" size={18} /></span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		position: relative;
	}
	.ico {
		position: absolute;
		left: 0.95rem;
		top: 0.9rem;
		color: var(--muted);
		pointer-events: none;
	}
	input {
		width: 100%;
		height: 3.2rem;
		padding: 0 1rem 0 3rem;
		/* mind. 16px, sonst zoomt iOS beim Antippen hinein */
		font-size: 1.1rem;
		border-radius: 14px;
		border: 1px solid var(--line-strong);
		background: var(--navy-950);
		color: var(--text);
		appearance: none;
	}
	input::placeholder {
		color: var(--muted);
	}
	ul {
		list-style: none;
		margin: 0.6rem 0 0;
		padding: 0;
		background: var(--navy-850);
		border: 1px solid var(--line);
		border-radius: 14px;
		overflow: hidden;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		padding: 0.6rem 0.9rem;
		color: var(--text);
		text-decoration: none;
	}
	a:hover,
	a:active {
		background: var(--navy-800);
	}
	.txt {
		flex: 1;
		min-width: 0;
		display: grid;
		line-height: 1.3;
	}
	.sub {
		font-size: 0.88rem;
		color: var(--text-2);
	}
	.go {
		color: var(--muted);
	}
	.none {
		margin: 0.75rem 0 0;
	}
</style>
