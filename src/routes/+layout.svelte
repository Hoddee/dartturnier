<script lang="ts">
	import '@fontsource-variable/archivo/wdth.css';
	import '../app.css';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { countNavigation } from '$lib/nav';
	import { holds } from '$lib/data/holds.svelte';
	import { store } from '$lib/data/store.svelte';

	let { children } = $props();

	onMount(() => store.start());
	$effect(() => holds.track(store.data.matches));
	afterNavigate((n) => {
		if (n.type !== 'enter' && n.from?.url.pathname !== n.to?.url.pathname) countNavigation(n.type, n.delta);
	});
</script>

<svelte:head>
	<title>{store.data.settings.name} · SC Fornsbach × Milchhäusle</title>
</svelte:head>

{@render children()}
