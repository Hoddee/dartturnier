<script lang="ts">
	import { fly } from 'svelte/transition';
	import { store } from '$lib/data/store.svelte';

	/** Durchsage der Turnierleitung – als Leiste auf der Live-Seite oder groß unten auf dem TV. */
	interface Props {
		variant?: 'page' | 'tv';
	}
	let { variant = 'page' }: Props = $props();
	const text = $derived(store.data.settings.announcement?.trim() ?? '');
</script>

{#if text}
	{#key store.data.settings.announcement_at}
		<div class="ann {variant}" role="status" aria-live="polite" transition:fly={{ y: variant === 'tv' ? 80 : -20, duration: 350 }}>
			<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
				<path
					d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1Zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z"
					fill="currentColor"
				/>
			</svg>
			<span class="label">Durchsage</span>
			<span class="text">{text}</span>
		</div>
	{/key}
{/if}

<style>
	.ann {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		background: linear-gradient(90deg, #f2c14e, #f6d27a);
		color: #241a00;
		font-weight: 600;
	}
	.icon {
		width: 1.4em;
		height: 1.4em;
		flex: none;
	}
	.label {
		text-transform: uppercase;
		letter-spacing: 0.12em;
		font-size: 0.8em;
		font-weight: 800;
		padding: 0.15em 0.6em;
		border-radius: 99px;
		background: rgba(36, 26, 0, 0.12);
		flex: none;
	}
	.text {
		min-width: 0;
	}
	.page {
		padding: 0.7rem 1rem;
		justify-content: center;
		font-size: 1rem;
	}
	.tv {
		position: absolute;
		left: 1.5rem;
		right: 1.5rem;
		bottom: 1rem;
		z-index: 50;
		padding: 1rem 1.5rem;
		border-radius: var(--r-lg);
		font-size: 2rem;
		box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
		animation: pulse 2.6s ease-in-out infinite;
	}
	.tv .label {
		font-size: 0.6em;
	}
	@keyframes pulse {
		50% {
			box-shadow:
				0 20px 50px rgba(0, 0, 0, 0.5),
				0 0 0 6px rgba(242, 193, 78, 0.35);
		}
	}
</style>
