<script lang="ts">
	/** Dartscheibe, in die die geworfenen Darts nacheinander einschlagen. */
	import type { Dart } from '../engine/types';
	import { bed, landing, ORDER, R, wedge } from './board';

	interface Props {
		darts: Dart[];
		/** So viele Darts stecken schon */
		landed: number;
	}
	let { darts, landed }: Props = $props();
</script>

<svg viewBox="-215 -215 430 430" aria-hidden="true">
	<circle r="212" fill="#0b0f16" stroke="#2b3445" stroke-width="3" />
	{#each ORDER as n, i (n)}
		{@const dark = i % 2 === 0}
		<path d={wedge(i, R.outer, R.t0)} fill={dark ? '#141a24' : '#e9dfc6'} />
		<path d={wedge(i, R.t1, R.d0)} fill={dark ? '#141a24' : '#e9dfc6'} />
		<path d={wedge(i, R.t0, R.t1)} fill={dark ? '#c81f2b' : '#1b8a54'} />
		<path d={wedge(i, R.d0, R.d1)} fill={dark ? '#c81f2b' : '#1b8a54'} />
		<text x={191 * Math.sin((i * Math.PI) / 10)} y={-191 * Math.cos((i * Math.PI) / 10)} dy="0.36em">{n}</text>
	{/each}
	<circle r={R.outer} fill="#1b8a54" />
	<circle r={R.bull} fill="#c81f2b" />

	{#each darts.slice(0, landed) as d, i (i)}
		{@const p = landing(darts, i)}
		{#if d.segment === 25}
			<circle class="hit" r={d.multiplier === 2 ? R.bull : R.outer} />
		{:else if d.segment > 0}
			<path class="hit" d={wedge(ORDER.indexOf(d.segment), ...bed(d))} />
		{/if}
		<g transform="translate({p.x} {p.y})">
			<circle class="wave" r="16" />
		</g>
	{/each}
	{#each darts.slice(0, landed) as _, i (i)}
		{@const p = landing(darts, i)}
		<g transform="translate({p.x} {p.y})">
			<ellipse class="shadow" cx="17" cy="33" rx="24" ry="5" transform="rotate(58)" />
			<g class="dart">
				<!-- Spitze bei 0/0, der Dart ragt schräg nach unten aus der Scheibe -->
				<g transform="rotate({-24 + i * 9})">
					<path d="M0 0 L1.4 15 L-1.4 15Z" fill="#dfe6ef" />
					<path d="M-3 14 h6 l1 25 h-8Z" fill="#aab4c3" />
					<path d="M-3.4 19h6.8M-3.6 24h7.2M-3.8 29h7.6M-3.9 34h7.8" stroke="#5c6779" stroke-width="1.4" />
					<path d="M-1.6 39h3.2v17h-3.2z" fill="#10151f" />
					<path class="flight" d="M0 50 L13 61 V82 L0 75 L-13 82 V61Z" />
					<path d="M0 50V76" stroke="#fff" stroke-opacity="0.55" stroke-width="1.2" />
				</g>
			</g>
		</g>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	text {
		fill: #dfe6ef;
		font-family: var(--font-num);
		font-stretch: var(--w-num);
		font-size: 25px;
		font-weight: 700;
		text-anchor: middle;
	}
	.hit {
		fill: var(--a2);
		animation: hit 0.7s 0.22s ease-out backwards;
	}
	.wave {
		fill: none;
		stroke: #fff;
		stroke-width: 3;
		opacity: 0;
		animation: wave 0.6s 0.22s cubic-bezier(0.1, 0.7, 0.3, 1);
	}
	.flight {
		fill: var(--a1);
	}
	.shadow {
		fill: #000;
		opacity: 0.35;
	}
	.dart {
		/* Einschlag: von nah an der Kamera hart in die Scheibe, dann nachzittern */
		animation:
			fly 0.24s cubic-bezier(0.5, 0, 0.9, 0.6) backwards,
			quiver 0.42s 0.24s ease-out;
	}
	@keyframes fly {
		from {
			transform: translate(150px, 330px) scale(6) rotate(-16deg);
			opacity: 0;
		}
		30% {
			opacity: 1;
		}
	}
	@keyframes quiver {
		0% {
			transform: rotate(5deg);
		}
		25% {
			transform: rotate(-4deg);
		}
		50% {
			transform: rotate(2.4deg);
		}
		75% {
			transform: rotate(-1.2deg);
		}
	}
	@keyframes hit {
		0% {
			fill: transparent;
		}
		1%,
		30% {
			fill: #fff;
		}
	}
	@keyframes wave {
		from {
			opacity: 1;
			transform: scale(0.2);
		}
		to {
			opacity: 0;
			transform: scale(4);
		}
	}
</style>
