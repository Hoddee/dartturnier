<script lang="ts">
	/** Waagerechte Auswahl (Filter), auf dem Handy seitlich wischbar. */
	interface Props {
		items: { value: string; label: string; live?: boolean }[];
		value: string;
		label: string;
		onselect: (v: string) => void;
	}
	let { items, value, label, onselect }: Props = $props();

	let el: HTMLDivElement;
	// Auswahl ins Bild holen (nur die Leiste scrollen, nicht die Seite)
	$effect(() => {
		void value;
		const on = el.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
	});
</script>

<div class="chips" role="group" aria-label={label} bind:this={el}>
	{#each items as i (i.value)}
		<button type="button" aria-pressed={i.value === value} onclick={() => onselect(i.value)}>
			{#if i.live}<span class="live-dot"></span>{/if}{i.label}
		</button>
	{/each}
</div>

<style>
	.chips {
		position: relative;
		display: flex;
		gap: 0.5rem;
		overflow-x: auto;
		margin: 0 -1rem;
		padding: 0.25rem 1rem;
		scrollbar-width: none;
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
	button {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
		justify-content: center;
		padding: 0 1rem;
		border-radius: 99px;
		border: 1px solid var(--line-strong);
		background: var(--navy-850);
		color: var(--text-2);
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}
	button[aria-pressed='true'] {
		background: var(--blue-strong);
		border-color: var(--blue);
		color: #fff;
	}
</style>
