<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		name: string;
		/** Letzter Dart, z. B. „D4“. */
		dart: string;
		/** Entscheidet dieser Dart das ganze Spiel? */
		wins: boolean;
		onYes: () => void;
		onNo: () => void;
	}
	let { name, dart, wins, onYes, onNo }: Props = $props();

	/** Kurz gesperrt, damit ein doppelter Tipp auf die Zahl nicht gleich bestätigt. */
	let armed = $state(false);
	onMount(() => {
		const t = setTimeout(() => (armed = true), 450);
		return () => clearTimeout(t);
	});
</script>

<div class="check" role="alertdialog" aria-modal="true" aria-label="Check bestätigen">
	<span class="dart num">{dart}</span>
	<p>{wins ? 'Spiel' : 'Leg'} für <strong>{name}</strong>?</p>
	<div class="row">
		<button class="no" disabled={!armed} onclick={onNo}>Zurück</button>
		<button class="yes" disabled={!armed} onclick={onYes}>Bestätigen</button>
	</div>
</div>

<style>
	.check {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 1.2rem;
		text-align: center;
		border-radius: var(--r-md);
		background: var(--navy-850);
		animation: in 0.18s var(--ease);
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: scale(0.97);
		}
	}
	.dart {
		font-size: 7rem;
		font-weight: 880;
		line-height: 1;
		letter-spacing: -0.02em;
	}
	p {
		margin: 0;
		font-size: 1.9rem;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
	.row {
		width: 100%;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
		gap: 0.7rem;
		margin-top: 1.2rem;
	}
	button {
		min-height: 6rem;
		padding: 0 0.4rem;
		border: 0;
		border-radius: var(--r-md);
		font-size: 1.7rem;
		font-weight: 750;
		-webkit-tap-highlight-color: transparent;
		transition: opacity 0.15s;
	}
	button:disabled {
		opacity: 0.45;
	}
	.no {
		background: var(--navy-700);
	}
	.yes {
		background: #1b8a54;
	}
	button:active:not(:disabled) {
		box-shadow: inset 0 0 0 100px rgba(255, 255, 255, 0.25);
	}
	@media (max-height: 440px) {
		.dart {
			font-size: 4rem;
		}
		button {
			min-height: 4rem;
		}
	}
</style>
