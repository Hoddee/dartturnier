<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { countNavigation } from '$lib/nav';
	import { store } from '$lib/data/store.svelte';

	let { children } = $props();

	onMount(() => store.start());
	afterNavigate((n) => {
		if (n.type !== 'enter' && n.from?.url.pathname !== n.to?.url.pathname) countNavigation(n.type, n.delta);
	});
</script>

<svelte:head>
	<title>{store.data.settings.name} · SC Fornsbach × Milchhäusle</title>
</svelte:head>

{@render children()}
