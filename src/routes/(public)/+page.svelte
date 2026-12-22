<script lang="ts">
	/** Startseite = Menü: Suche, was gerade läuft, und der Weg zu allen Bereichen. */
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import MyPlayer from '$lib/components/MyPlayer.svelte';
	import PlayerSearch from '$lib/components/PlayerSearch.svelte';
	import { store } from '$lib/data/store.svelte';
	import { nameOf } from '$lib/logic/derive';
	import { KO_ROUND_LABELS, type KoRound } from '$lib/tournament/knockout';

	const players = $derived(store.view.players);
	const matches = $derived(store.data.matches);
	const total = $derived(matches.length);
	const done = $derived(matches.filter((m) => m.status === 'finished').length);
	const live = $derived(matches.filter((m) => m.status === 'live').sort((a, b) => (a.board ?? 0) - (b.board ?? 0)));
	const groupsDone = $derived(store.view.standings.filter((s) => s.complete).length);
	const koRound = $derived.by(() => {
		const ko = matches.filter((m) => m.stage === 'ko');
		if (!ko.some((m) => m.player_a || m.player_b)) return '';
		const r = (['R16', 'QF', 'SF', 'P3', 'F'] as KoRound[]).find((x) => ko.some((m) => m.round === x && m.status !== 'finished'));
		return r ? KO_ROUND_LABELS[r] : 'entschieden';
	});
	const startsAt = $derived.by(() => {
		const { event_date, start_time } = store.data.settings;
		const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event_date ?? '');
		return m ? `${Number(m[3])}.${Number(m[2])}. um ${start_time} Uhr` : '';
	});

	const tiles = $derived<{ href: string; icon: IconName; title: string; sub: string; live?: boolean }[]>([
		{ href: '/live', icon: 'live', title: 'Live', sub: live.length ? `${live.length} ${live.length === 1 ? 'Spiel läuft' : 'Spiele laufen'}` : 'Alle vier Scheiben', live: live.length > 0 },
		{ href: '/spielplan', icon: 'plan', title: 'Spielplan', sub: total ? `${done} von ${total} gespielt` : 'Wer, wann, wo' },
		{ href: '/tabellen', icon: 'groups', title: 'Gruppen', sub: groupsDone ? `${groupsDone} von ${store.view.groups.length} fertig` : 'Tabellen A bis H' },
		{ href: '/ko', icon: 'ko', title: 'KO-Runde', sub: koRound || 'Achtelfinale bis Finale' },
		{ href: '/spieler', icon: 'players', title: 'Spieler', sub: store.data.players.length ? `${store.data.players.length} dabei` : 'Alle Teilnehmer' },
		{ href: '/statistik', icon: 'stats', title: 'Statistik', sub: '180er und Finishes' }
	]);

	const champion = $derived(matches.find((m) => m.id === 'F-1' && m.status === 'finished'));
	const p3 = $derived(matches.find((m) => m.id === 'P3-1' && m.status === 'finished'));
	const podium = $derived(
		champion
			? [
					{ place: 2, id: champion.player_a === champion.winner_id ? champion.player_b : champion.player_a },
					{ place: 1, id: champion.winner_id },
					{ place: 3, id: p3?.winner_id ?? null }
				]
			: []
	);
</script>

<div class="home">
	{#if champion}
		<section class="champion">
			<p class="muted">Turniersieger</p>
			<p class="who">{nameOf(players, champion.winner_id)}</p>
			<p class="num muted">Finale {champion.legs_a}:{champion.legs_b}</p>
			<div class="podium">
				{#each podium as s (s.place)}
					<div class="step p{s.place}">
						<Avatar playerId={s.id} size={s.place === 1 ? 4 : 3} />
						<span class="pname">{nameOf(players, s.id)}</span>
						<div class="block num">{s.place}</div>
					</div>
				{/each}
			</div>
		</section>
	{:else if done === 0 && live.length === 0 && startsAt}
		<p class="starts">Los geht’s am <strong>{startsAt}</strong></p>
	{/if}

	{#if store.data.players.length}<PlayerSearch />{/if}
	<MyPlayer />

	<nav class="tiles" aria-label="Menü">
		{#each tiles as t (t.href)}
			<a href={t.href} class:hot={t.live}>
				<span class="ico"><Icon name={t.icon} size={28} /></span>
				<strong>{t.title}</strong>
				<span class="sub">{#if t.live}<span class="live-dot"></span>{/if}{t.sub}</span>
			</a>
		{/each}
	</nav>

	{#if live.length}
		<section>
			<h2>Läuft gerade</h2>
			<div class="cards">
				{#each live as m (m.id)}<MatchCard match={m} />{/each}
			</div>
		</section>
	{/if}
</div>

<style>
	.home {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.1rem;
	}
	.starts {
		margin: 0;
		font-size: 1.15rem;
		color: var(--text-2);
	}
	.starts strong {
		color: var(--gold);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 0.6rem;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.7rem;
	}
	@media (min-width: 760px) {
		.tiles {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.tiles a {
		display: grid;
		align-content: start;
		gap: 0.1rem;
		min-height: 6.4rem;
		padding: 0.8rem 0.95rem;
		border-radius: var(--r-lg);
		border: 1px solid var(--line);
		background: var(--navy-800);
		color: var(--text);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.12s;
	}
	.tiles a:active {
		transform: scale(0.97);
		background: var(--navy-700);
	}
	@media (hover: hover) {
		.tiles a:hover {
			background: var(--navy-700);
		}
	}
	.tiles .hot {
		border-color: rgba(236, 35, 48, 0.6);
	}
	.ico {
		color: var(--link);
		margin-bottom: 0.35rem;
	}
	.tiles strong {
		font-size: 1.2rem;
		line-height: 1.2;
	}
	.sub {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		font-size: 0.9rem;
		line-height: 1.3;
		color: var(--text-2);
	}
	.champion {
		text-align: center;
		padding: 1.5rem;
		border-radius: var(--r-lg);
		background: radial-gradient(600px 200px at 50% 0%, rgba(242, 193, 78, 0.22), transparent 70%), var(--navy-850);
		border: 1px solid rgba(242, 193, 78, 0.4);
	}
	.champion p {
		margin: 0;
	}
	.podium {
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: 0.75rem;
		margin-top: 1.25rem;
	}
	.step {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		width: 9rem;
	}
	.pname {
		font-weight: 700;
		text-align: center;
		font-size: 0.95rem;
	}
	.block {
		width: 100%;
		display: grid;
		place-items: start center;
		padding-top: 0.4rem;
		border-radius: 10px 10px 0 0;
		font-size: 2rem;
		font-weight: 800;
		transform-origin: bottom;
		animation: grow 0.9s cubic-bezier(0.2, 1, 0.3, 1) both;
	}
	.p1 .block {
		height: 7rem;
		background: linear-gradient(180deg, #f2c14e, #b98a1f);
		color: #2b1f00;
		animation-delay: 0.6s;
	}
	.p2 .block {
		height: 5rem;
		background: linear-gradient(180deg, #d3dbe6, #8d99ab);
		color: #1c2532;
		animation-delay: 0.3s;
	}
	.p3 .block {
		height: 3.6rem;
		background: linear-gradient(180deg, #d99a5b, #9a5f2a);
		color: #2a1504;
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
	@media (max-width: 480px) {
		.step {
			width: 6.5rem;
		}
	}
	.who {
		font-size: 2.6rem;
		font-weight: 700;
		color: var(--gold);
		line-height: 1.2;
	}
</style>
