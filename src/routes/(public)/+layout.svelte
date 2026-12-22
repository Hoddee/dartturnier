<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Logos from '$lib/components/Logos.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import HighlightOverlay from '$lib/components/HighlightOverlay.svelte';
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	import { store } from '$lib/data/store.svelte';

	let { children } = $props();

	/** `tab`: steht am Handy in der Leiste unten (der Rest liegt im Menü). */
	const links: { href: string; label: string; icon: IconName; tab?: boolean }[] = [
		{ href: '/', label: 'Menü', icon: 'home', tab: true },
		{ href: '/live', label: 'Live', icon: 'live', tab: true },
		{ href: '/spielplan', label: 'Spielplan', icon: 'plan', tab: true },
		{ href: '/tabellen', label: 'Gruppen', icon: 'groups', tab: true },
		{ href: '/ko', label: 'KO-Runde', icon: 'ko', tab: true },
		{ href: '/spieler', label: 'Spieler', icon: 'players' },
		{ href: '/statistik', label: 'Statistik', icon: 'stats' }
	];

	// Seitenwechsel: neue Seite schiebt sich aus der Richtung herein, in der sie in der Leiste liegt
	const order = (p: string) => {
		const i = links.findIndex((l) => l.href === p);
		return i < 0 ? 99 : i;
	};
	onNavigate((nav) => {
		const from = nav.from?.url.pathname ?? '';
		const to = nav.to?.url.pathname ?? '';
		if (!document.startViewTransition || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		document.documentElement.style.setProperty('--dir', order(to) < order(from) ? '-1' : '1');
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await nav.complete.catch(() => {});
			});
		});
	});

	const path = $derived(page.url.pathname);
	const active = $derived(path.startsWith('/spieler') ? '/spieler' : /^\/spiel\/(R16|QF|SF|P3|F)-/.test(path) ? '/ko' : path.startsWith('/spiel/') ? '/spielplan' : path);
	const pageLabel = $derived(
		path === '/'
			? 'Übersicht'
			: path.startsWith('/spieler/')
				? 'Spielerprofil'
				: path.startsWith('/spiel/')
					? 'Spiel'
					: (links.find((l) => l.href === path)?.label ?? 'Turnier')
	);
	const liveCount = $derived(store.data.matches.filter((m) => m.status === 'live').length);
</script>

<a class="skip" href="#inhalt">Zum Inhalt springen</a>
<StatusBar />
<header class="top">
	<div class="inner">
		<a class="brand" href="/">
			<Logos size={2.7} />
			<span class="title">
				<strong>{store.data.settings.name}</strong>
				<span class="muted">SC Fornsbach × Milchhäusle</span>
			</span>
		</a>
		{#if liveCount}
			<a class="live-count on-blue" href="/live"><span class="live-dot" aria-hidden="true"></span> {liveCount} live</a>
		{/if}
	</div>
	<nav class="desk" aria-label="Bereiche">
		<div class="inner">
			{#each links as l (l.href)}
				<a href={l.href} aria-current={active === l.href ? 'page' : undefined}>{l.label}</a>
			{/each}
		</div>
	</nav>
</header>

<main class="inner" id="inhalt" tabindex="-1">
	<h1 class="sr-only">{pageLabel} – {store.data.settings.name}</h1>
	{#if store.status === 'loading' || store.status === 'idle'}
		<p class="muted loading">Turnierdaten werden geladen …</p>
	{:else}
		{@render children()}
	{/if}
</main>

<footer class="inner muted">
	<a href="/tv">TV-Ansicht</a>
	<a href="/board">Scheibe einrichten</a>
	<a href="/admin">Turnierleitung</a>
</footer>

<nav class="tabbar" aria-label="Hauptmenü">
	{#each links.filter((l) => l.tab) as l (l.href)}
		<a href={l.href} aria-current={active === l.href ? 'page' : undefined}>
			<span class="ti"><Icon name={l.icon} size={24} />{#if l.href === '/live' && liveCount}<i></i>{/if}</span>
			{l.label}
		</a>
	{/each}
</nav>

<HighlightOverlay variant="toast" />

<svelte:head><title>{pageLabel} · {store.data.settings.name}</title></svelte:head>

<style>
	.skip {
		position: absolute;
		left: 1rem;
		top: -3rem;
		z-index: 100;
		padding: 0.6rem 1rem;
		border-radius: var(--r-md);
		background: var(--blue-strong);
		color: #fff;
		font-weight: 700;
		text-decoration: none;
		transition: top 0.15s;
	}
	.skip:focus {
		top: 0.75rem;
	}
	main {
		view-transition-name: page;
	}
	main:focus {
		outline: none;
	}
	.inner {
		max-width: 76rem;
		margin: 0 auto;
		padding: 0 1rem;
	}
	.top {
		/* als App auf dem Startbildschirm liegt die Seite unter der Statusleiste */
		padding-top: env(safe-area-inset-top);
	}
	.top > .inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-top: 0.9rem;
		padding-bottom: 0.9rem;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 1rem;
		color: var(--text);
		text-decoration: none;
		min-width: 0;
	}
	.title {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.title strong {
		font-size: 1.3rem;
		font-weight: 800;
		font-stretch: 112%;
		letter-spacing: -0.01em;
		line-height: 1.15;
	}
	.title .muted {
		font-size: 0.9rem;
	}
	.live-count {
		color: #fff;
		text-decoration: none;
		min-height: 2.5rem;
		padding: 0 0.95rem;
		border-radius: 99px;
		background: var(--blue-strong);
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		font-weight: 700;
		font-size: 0.95rem;
		white-space: nowrap;
	}
	.desk {
		overflow-x: auto;
	}
	.desk .inner {
		display: flex;
		gap: 0.25rem;
	}
	.desk a {
		padding: 0.55rem 1rem;
		border-radius: 99px;
		color: var(--text-2);
		text-decoration: none;
		font-weight: 650;
		white-space: nowrap;
	}
	.desk a:hover {
		background: var(--navy-850);
		color: var(--text);
	}
	.desk a[aria-current='page'] {
		color: var(--navy-900);
		background: var(--text);
	}
	@media (min-width: 761px) {
		.desk a[aria-current='page'] {
			view-transition-name: tab-pill;
		}
	}
	main.inner {
		padding-top: 1.5rem;
		padding-bottom: 2.5rem;
	}
	.loading {
		padding: 3rem 0;
		text-align: center;
	}
	footer.inner {
		display: flex;
		gap: 1.25rem;
		padding-top: 1rem;
		padding-bottom: 2rem;
		border-top: 1px solid var(--line);
		font-size: 0.9rem;
	}
	footer a {
		color: var(--muted);
	}
	.tabbar {
		display: none;
	}
	@media (max-width: 760px) {
		.desk {
			display: none;
		}
		.top > .inner {
			padding-top: 0.5rem;
			padding-bottom: 0.5rem;
		}
		.title .muted {
			display: none;
		}
		.title strong {
			font-size: 1.15rem;
		}
		main.inner {
			padding-top: 1rem;
		}
		footer.inner {
			justify-content: center;
			padding-bottom: calc(5.5rem + env(safe-area-inset-bottom));
		}
		footer a {
			padding: 0.6rem 0;
		}
		.tabbar {
			position: fixed;
			inset: auto 0 0;
			z-index: 40;
			display: grid;
			grid-template-columns: repeat(5, 1fr);
			padding-bottom: env(safe-area-inset-bottom);
			padding-inline: 0.4rem;
			background: var(--navy-950);
			view-transition-name: tabbar;
		}
		.tabbar a {
			display: grid;
			justify-items: center;
			align-content: center;
			gap: 0.15rem;
			min-height: 3.9rem;
			color: var(--muted);
			text-decoration: none;
			font-size: 0.75rem;
			font-weight: 600;
			touch-action: manipulation;
			-webkit-tap-highlight-color: transparent;
		}
		.tabbar a[aria-current='page'] {
			color: #fff;
		}
		.tabbar a[aria-current='page'] .ti {
			background: var(--text);
			color: var(--navy-900);
			view-transition-name: tab-pill;
		}
		.ti {
			position: relative;
			padding: 0.12rem 0.95rem;
			border-radius: 99px;
		}
		.ti i {
			position: absolute;
			top: 0.05rem;
			right: 0.7rem;
			width: 0.5rem;
			height: 0.5rem;
			border-radius: 50%;
			background: var(--red);
			outline: 2px solid var(--navy-950);
		}
	}
</style>
