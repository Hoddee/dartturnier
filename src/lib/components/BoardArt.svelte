<script lang="ts">
	/**
	 * Die Dartscheibe als Motiv, in Tönen der Umgebungsfarbe (currentColor).
	 * Mit `total` wird der Rand zum Turnierfortschritt: ein Strich je Spiel.
	 */
	import { ORDER, R, wedge } from '../fx/board';

	interface Props {
		total?: number;
		done?: number;
		live?: number;
		/** Winkel, ab dem die Striche laufen, und wie weit. Standard: linke untere Seite, weil die Scheibe meist rechts angeschnitten ist. */
		from?: number;
		arc?: number;
	}
	let { total = 0, done = 0, live = 0, from = 172, arc = 135 }: Props = $props();
	const w = $derived(Math.min(10, ((196 * Math.PI) / 180) * (arc / Math.max(1, total)) * 0.6));
	const step = $derived(arc / Math.max(1, total));
</script>

<svg viewBox="-215 -215 430 430" aria-hidden="true">
	{#each ORDER as n, i (n)}
		{@const even = i % 2 === 0}
		<path d={wedge(i, R.outer + 2, R.t0)} opacity={even ? 0.2 : 0.07} />
		<path d={wedge(i, R.t1, R.d0)} opacity={even ? 0.2 : 0.07} />
		<path d={wedge(i, R.t0, R.t1)} opacity={even ? 0.5 : 0.28} />
		<path d={wedge(i, R.d0, R.d1)} opacity={even ? 0.5 : 0.28} />
	{/each}
	<circle r={R.outer} opacity="0.28" />
	<circle r={R.bull} opacity="0.7" />
	{#each { length: total } as _, i (i)}
		<rect
			class:done={i < done}
			class:live={i >= done && i < done + live}
			x={-w / 2}
			y="-207"
			width={w}
			height="22"
			rx="1.5"
			transform="rotate({from + (i + 0.5) * step})"
		/>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
		fill: currentColor;
	}
	rect {
		opacity: 0.2;
		transition: opacity 0.6s;
	}
	.done {
		opacity: 1;
	}
	.live {
		opacity: 1;
		fill: var(--red);
	}
</style>
