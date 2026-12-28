<script lang="ts">
	import { tap } from './tap';
	import type { Dart, Multiplier } from '$lib/engine/types';

	interface Props {
		disabled?: boolean;
		onDart: (d: Dart) => void;
		onUndo: () => void;
		/** Letzter Dart, den „Rückgängig“ zurücknimmt; null, wenn es nichts gibt. */
		last: string | null;
	}
	let { disabled = false, onDart, onUndo, last }: Props = $props();

	let mult = $state<Multiplier>(1);
	const numbers = Array.from({ length: 20 }, (_, i) => i + 1);

	function toggle(m: Multiplier) {
		mult = mult === m ? 1 : m;
	}

	function hit(segment: number) {
		if (disabled) return;
		if (segment === 25 && mult === 3) return;
		onDart({ segment, multiplier: segment === 0 ? 1 : mult });
		mult = 1;
	}

	function prefix(n: number) {
		return mult === 3 ? `T${n}` : mult === 2 ? `D${n}` : String(n);
	}
</script>

<div class="pad" class:disabled class:double={mult === 2} class:triple={mult === 3}>
	<div class="mods">
		<button class="mod d" class:on={mult === 2} aria-pressed={mult === 2} use:tap={() => toggle(2)} {disabled}>Double</button>
		<button class="mod t" class:on={mult === 3} aria-pressed={mult === 3} use:tap={() => toggle(3)} {disabled}>Triple</button>
	</div>
	<div class="nums">
		{#each numbers as n (n)}
			<button class="key num" use:tap={() => hit(n)} {disabled}>{prefix(n)}</button>
		{/each}
	</div>
	<div class="extra">
		<button class="key num bull" use:tap={() => hit(25)} disabled={disabled || mult === 3}>
			{mult === 2 ? 'Bull 50' : '25'}
		</button>
		<button class="key num miss" use:tap={() => hit(0)} {disabled}>0 Fehlwurf</button>
		<button class="key undo" use:tap={onUndo} disabled={!last}>
			Rückgängig
			{#if last}<span class="num">{last}</span>{/if}
		</button>
	</div>
</div>

<style>
	.pad {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		height: 100%;
		user-select: none;
		-webkit-user-select: none;
	}
	button {
		font: inherit;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		cursor: pointer;
		border-radius: var(--r-md);
		border: 0;
		padding: 0;
		position: relative;
		color: var(--text);
		min-height: max(3.2rem, 44px);
	}
	/* Trefferfläche bis zur Mitte des Zwischenraums */
	button::after {
		content: '';
		position: absolute;
		inset: -0.27rem;
	}
	button:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
	button {
		transition:
			background 0.15s,
			box-shadow 0.35s;
	}
	/* Druck sofort sichtbar, danach klingt er weich aus */
	button:active:not(:disabled) {
		transition: none;
		box-shadow: inset 0 0 0 100px rgba(255, 255, 255, 0.28);
	}
	.mods {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.mod {
		font-weight: 700;
		font-size: 1.3rem;
		background: var(--navy-800);
	}
	.mod.d.on {
		background: #1b8a54;
	}
	.mod.t.on {
		background: #c81f2b;
	}
	.nums .key {
		min-height: 0;
	}
	.nums {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
		gap: 0.5rem;
	}
	.key {
		background: var(--navy-800);
		font-size: 2.3rem;
		font-weight: 750;
	}
	.double .nums .key {
		background: #14472f;
	}
	.triple .nums .key {
		background: #5a1a25;
	}
	@media (max-height: 440px) {
		.mods button,
		.extra button {
			min-height: 2.6rem;
		}
	}
	.extra {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.extra .key {
		font-size: 1.4rem;
	}
	.extra .bull {
		background: #1b8a54;
	}
	.double .extra .bull {
		background: #c81f2b;
	}
	.undo {
		background: transparent;
		font-weight: 700;
		white-space: nowrap;
		border: 2px solid var(--gold);
		color: var(--gold);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		line-height: 1.1;
	}
	.extra .undo {
		font-size: 1.2rem;
	}
	@media (max-width: 480px) {
		.extra .undo {
			font-size: 1.05rem;
		}
	}
	.undo span {
		padding: 0.1rem 0.45rem;
		border-radius: var(--r-sm);
		background: rgba(255, 204, 77, 0.18);
	}
</style>
