<script lang="ts">
	/** Startseite = Menü: Suche, was gerade läuft, und der Weg zu allen Bereichen. */
	import Avatar from '$lib/components/Avatar.svelte';
	import BoardArt from '$lib/components/BoardArt.svelte';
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
	// Kopf: vor dem Turnier der Termin, danach die laufende Phase
	const day = $derived.by(() => {
		const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(store.data.settings.event_date ?? '');
		return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
	});
	const daysLeft = $derived.by(() => {
		if (!day) return null;
		const t = new Date();
		return Math.round((day.getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 86400000);
	});
	const begun = $derived(done > 0 || live.length > 0);
	const headline = $derived(
		begun ? (koRound && koRound !== 'entschieden' ? koRound : 'Gruppenphase') : day ? day.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : store.data.settings.name
	);
	const subline = $derived.by(() => {
		if (begun) return `${done} von ${total} Spielen gespielt`;
		if (!day) return 'SC Fornsbach × Milchhäusle';
		const at = `ab ${store.data.settings.start_time} Uhr`;
		if (daysLeft === 0) return `Heute ${at}`;
		if (daysLeft === 1) return `Morgen ${at}`;
		return daysLeft && daysLeft > 1 ? `Noch ${daysLeft} Tage, los geht’s ${at}` : `Los geht’s ${at}`;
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
			<div class="art"><BoardArt total={64} done={64} from={0} arc={360} /></div>
			<p>Turniersieger</p>
			<p class="who">{nameOf(players, champion.winner_id)}</p>
			<p>Finale {Math.max(champion.legs_a, champion.legs_b)}:{Math.min(champion.legs_a, champion.legs_b)}</p>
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
	{:else}
		<section class="hero on-blue">
			<div class="art"><BoardArt total={total || 64} {done} live={live.length} from={202} arc={118} /></div>
			<h2>{headline}</h2>
			<p>{subline}</p>
		</section>
	{/if}

	{#if store.data.players.length}<PlayerSearch />{/if}
	<MyPlayer />

	<nav class="tiles" aria-label="Menü">
		{#each tiles as t (t.href)}
			<a href={t.href} class:on-blue={t.live}>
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
		gap: 0.75rem;
	}
	.hero,
	.champion {
		position: relative;
		overflow: hidden;
		border-radius: var(--r-lg);
	}
	.hero {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		min-height: clamp(13rem, 30vh, 19rem);
		padding: 1.25rem;
		background: linear-gradient(200deg, var(--blue-strong), var(--blue-deep));
		color: #fff;
	}
	/* Scheibe angeschnitten; der Rand zählt die Spiele */
	.art {
		position: absolute;
		pointer-events: none;
	}
	.hero .art {
		width: clamp(19rem, 82vw, 34rem);
		aspect-ratio: 1;
		right: clamp(-9rem, -20vw, -5rem);
		top: clamp(-13rem, -45vw, -7rem);
		animation: spin-in 1.1s var(--ease) both;
	}
	.hero h2 {
		position: relative;
		margin: 0;
		font-size: clamp(2rem, 9.6vw, 4.2rem);
		line-height: 0.98;
		font-weight: 880;
		font-stretch: var(--w-title);
		letter-spacing: -0.035em;
	}
	.hero p {
		position: relative;
		margin: 0.5rem 0 0;
		font-weight: 550;
		color: var(--text-2);
	}
	@keyframes spin-in {
		from {
			transform: rotate(-50deg) scale(0.9);
			opacity: 0;
		}
	}
	section h2 {
		margin: 1rem 0 0.7rem;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 0.6rem;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	@media (min-width: 760px) {
		.tiles {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.hero {
			padding: 2rem;
		}
		.hero .art {
			top: -7rem;
			right: -2rem;
		}
	}
	.tiles a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-content: space-between;
		gap: 0.7rem 0.5rem;
		min-height: 6rem;
		padding: 0.9rem 1rem;
		border-radius: var(--r-lg);
		background: var(--navy-850);
		color: var(--text);
		text-decoration: none;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform 0.2s var(--ease),
			background 0.15s;
	}
	.tiles a:active {
		transform: scale(0.96);
	}
	.tiles .on-blue {
		background: var(--blue-strong);
	}
	@media (hover: hover) {
		.tiles a:not(.on-blue):hover {
			background: var(--navy-800);
		}
	}
	.tiles strong {
		order: -1;
		font-size: 1.15rem;
		font-weight: 750;
		font-stretch: 108%;
		letter-spacing: -0.01em;
		line-height: 1.2;
	}
	.ico {
		color: var(--link);
		height: 1.6rem;
	}
	.sub {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.88rem;
		line-height: 1.3;
		color: var(--text-2);
	}
	/* ---- Sieger ---- */
	.champion {
		padding: 1.5rem 1.25rem 0;
		text-align: center;
		background: var(--gold);
		color: #1d1500;
	}
	.champion .art {
		width: 34rem;
		aspect-ratio: 1;
		left: calc(50% - 17rem);
		top: -8rem;
		opacity: 0.35;
	}
	.champion p {
		position: relative;
		margin: 0;
		font-weight: 600;
	}
	.champion .who {
		margin: 0.2rem 0;
		font-size: clamp(2.3rem, 11vw, 4.5rem);
		font-weight: 880;
		font-stretch: var(--w-title);
		letter-spacing: -0.035em;
		line-height: 1;
		overflow-wrap: anywhere;
	}
	.podium {
		position: relative;
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: 0.4rem;
		margin-top: 1.5rem;
	}
	.step {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		width: min(9.5rem, 31%);
		min-width: 0;
	}
	.pname {
		max-width: 100%;
		font-weight: 700;
		font-size: 0.92rem;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.block {
		width: 100%;
		display: grid;
		place-items: start center;
		padding-top: 0.5rem;
		border-radius: 12px 12px 0 0;
		background: #1d1500;
		color: var(--gold);
		font-size: 2.2rem;
		line-height: 1;
		font-weight: 800;
		transform-origin: bottom;
		animation: grow 0.9s var(--ease) both;
	}
	.p1 .block {
		height: 6.5rem;
		animation-delay: 0.5s;
	}
	.p2 .block {
		height: 4.6rem;
		animation-delay: 0.25s;
	}
	.p3 .block {
		height: 3.2rem;
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
</style>
