<script lang="ts">
	/** Zahl, die zum neuen Wert läuft statt zu springen (Restpunkte). */
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';

	let { value }: { value: number } = $props();
	const shown = Tween.of(() => value, {
		duration: () => (prefersReducedMotion.current ? 0 : 500),
		easing: cubicOut
	});
</script>

{Math.round(shown.current)}
