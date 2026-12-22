<script lang="ts">
	/** Zeigt am Fernseher, welche Seite läuft und wie lange sie noch steht. */
	interface Props {
		count: number;
		index: number;
		ms: number;
	}
	let { count, index, ms }: Props = $props();
</script>

<div class="dots" aria-hidden="true">
	{#each { length: count } as _, i (i)}
		<span class:past={i < index}>
			{#if i === index}<i style="animation-duration: {ms}ms"></i>{/if}
		</span>
	{/each}
</div>

<style>
	.dots {
		display: flex;
		gap: 0.4rem;
	}
	span {
		width: 3.4rem;
		height: 0.3rem;
		border-radius: 9px;
		overflow: hidden;
		background: var(--navy-700);
	}
	.past {
		background: var(--navy-600);
	}
	i {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: #fff;
		transform-origin: left;
		animation: fill linear both;
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
</style>
