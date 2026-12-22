<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import { nameOf } from '$lib/logic/derive';
	import Avatar from './Avatar.svelte';
	import BoardArt from './BoardArt.svelte';
	import SlideDots from './SlideDots.svelte';
	import Leaders from './Leaders.svelte';

	/** Siegerehrung nach dem Finale: Sieger-Einblendung → Treppchen → Bestwerte, in Dauerschleife. */
	const PHASES = [
		{ key: 'winner', ms: 14000 },
		{ key: 'podium', ms: 16000 },
		{ key: 'stats', ms: 14000 }
	] as const;

	let phase = $state(0);
	$effect(() => {
		const t = setTimeout(() => (phase = (phase + 1) % PHASES.length), PHASES[phase].ms);
		return () => clearTimeout(t);
	});
	const key = $derived(PHASES[phase].key);

	const players = $derived(store.view.players);
	const final = $derived(store.data.matches.find((m) => m.id === 'F-1'));
	const p3 = $derived(store.data.matches.find((m) => m.id === 'P3-1'));
	const other = (m: typeof final, id: string | null | undefined) =>
		m ? (m.player_a === id ? m.player_b : m.player_a) : null;

	const first = $derived(final?.winner_id ?? null);
	const second = $derived(other(final, first));
	const third = $derived(p3?.status === 'finished' ? (p3.winner_id ?? null) : null);
	const score = $derived(
		final ? `${Math.max(final.legs_a, final.legs_b)}:${Math.min(final.legs_a, final.legs_b)}` : ''
	);

	// Konfetti: einmal zufällig erzeugt, läuft per CSS
	const COLORS = ['#f2c14e', '#3b82f0', '#ec2330', '#ffffff', '#22a865'];
	const confetti = Array.from({ length: 90 }, (_, i) => ({
		left: Math.random() * 100,
		delay: Math.random() * 6,
		dur: 4 + Math.random() * 4,
		size: 8 + Math.random() * 10,
		rot: Math.random() * 360,
		color: COLORS[i % COLORS.length],
		drift: (Math.random() - 0.5) * 200
	}));
</script>

<div class="ceremony">
	<div class="art" aria-hidden="true"><BoardArt total={64} done={64} from={0} arc={360} /></div>
	<div class="confetti" aria-hidden="true">
		{#each confetti as c, i (i)}
			<span
				style="left:{c.left}%; width:{c.size}px; height:{c.size * 0.45}px; background:{c.color};
					animation-delay:{c.delay}s; animation-duration:{c.dur}s; --rot:{c.rot}deg; --drift:{c.drift}px"
			></span>
		{/each}
	</div>

	{#key key}
		{#if key === 'winner'}
			<section class="winner">
				<p class="kicker">Turniersieger</p>
				<div class="halo">
					<Avatar playerId={first} size={13} ring />
				</div>
				<h2 class="name">{nameOf(players, first)}</h2>
				<p class="sub">Finale <span class="num">{score}</span> gegen {nameOf(players, second)}</p>
			</section>
		{:else if key === 'podium'}
			<section class="podium-wrap">
				<h2 class="title">Siegertreppchen</h2>
				<div class="podium">
					{#each [{ place: 2, id: second, h: 300, d: 0.9 }, { place: 1, id: first, h: 420, d: 1.8 }, { place: 3, id: third, h: 220, d: 0 }] as s (s.place)}
						<div class="step p{s.place}" style="--h:{s.h}px; --d:{s.d}s">
							<div class="who">
								<Avatar playerId={s.id} size={s.place === 1 ? 8 : 6} ring={s.place === 1} />
								<span class="pname">{s.id ? nameOf(players, s.id) : '–'}</span>
							</div>
							<div class="block"><span class="num">{s.place}</span></div>
						</div>
					{/each}
				</div>
			</section>
		{:else}
			<section class="stats">
				<h2 class="title">Turnier-Bestwerte</h2>
				<div class="leaders"><Leaders limit={3} /></div>
			</section>
		{/if}
	{/key}

	<div class="dots">{#key phase}<SlideDots count={PHASES.length} index={phase} ms={PHASES[phase].ms} />{/key}</div>
</div>

<style>
	.ceremony {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: #171203;
	}
	.art {
		position: absolute;
		width: 1700px;
		height: 1700px;
		left: calc(50% - 850px);
		top: calc(50% - 850px);
		color: var(--gold);
		opacity: 0.17;
	}
	section {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
	}
	.title {
		font-size: 3.4rem;
		font-weight: 880;
		font-stretch: var(--w-title);
		letter-spacing: -0.03em;
		margin: 0 0 1.5rem;
		animation: rise 0.8s ease both;
	}

	/* ---------- Sieger ---------- */
	.kicker {
		margin: 0;
		font-size: 3rem;
		font-weight: 700;
		color: var(--gold);
		animation: rise 0.9s ease both;
	}
	.halo {
		margin: 2rem 0 1.25rem;
		border-radius: 50%;
		box-shadow:
			0 0 0 8px rgba(255, 204, 77, 0.6),
			0 0 90px 20px rgba(255, 204, 77, 0.35);
		animation:
			pop 1s cubic-bezier(0.2, 1.4, 0.4, 1) 0.4s both,
			glow 2.4s ease-in-out 1.4s infinite;
	}
	.name {
		margin: 0;
		font-size: 9rem;
		line-height: 0.95;
		font-weight: 900;
		font-stretch: var(--w-title);
		letter-spacing: -0.045em;
		text-align: center;
		animation: zoomin 1s cubic-bezier(0.2, 1.3, 0.4, 1) 0.9s both;
	}
	.sub {
		margin: 1rem 0 0;
		font-size: 1.9rem;
		color: var(--text-2);
		animation: rise 0.8s ease 1.6s both;
	}
	.sub .num {
		color: var(--text);
		font-weight: 700;
	}

	/* ---------- Treppchen ---------- */
	.podium {
		display: flex;
		align-items: flex-end;
		gap: 1.5rem;
	}
	.step {
		width: 380px;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.who {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
		margin-bottom: 1rem;
		animation: rise 0.7s ease calc(var(--d) + 0.6s) both;
	}
	.pname {
		font-size: 2rem;
		font-weight: 700;
		text-align: center;
	}
	.p1 .pname {
		font-size: 2.6rem;
		color: var(--gold);
	}
	.block {
		width: 100%;
		height: var(--h);
		border-radius: 14px 14px 0 0;
		display: flex;
		justify-content: center;
		padding-top: 1rem;
		transform-origin: bottom;
		animation: grow 0.9s cubic-bezier(0.2, 1, 0.3, 1) var(--d) both;
	}
	.block .num {
		font-size: 6rem;
		font-weight: 800;
		line-height: 1;
	}
	.p1 .block {
		background: var(--gold);
		color: #2b1f00;
	}
	.p2 .block {
		background: #cdd6e4;
		color: #1c2532;
	}
	.p3 .block {
		background: #d08e4e;
		color: #2a1504;
	}

	/* ---------- Bestwerte ---------- */
	.stats .leaders {
		width: 100%;
		zoom: 1.45;
		animation: rise 0.8s ease 0.3s both;
	}

	.dots {
		position: absolute;
		bottom: 0.75rem;
		display: flex;
		z-index: 1;
	}

	/* ---------- Konfetti ---------- */
	.confetti {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.confetti span {
		position: absolute;
		top: -30px;
		border-radius: 2px;
		opacity: 0.9;
		animation-name: fall;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	@keyframes fall {
		from {
			transform: translate(0, 0) rotate(var(--rot));
		}
		to {
			transform: translate(var(--drift), 1150px) rotate(calc(var(--rot) + 720deg));
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(30px);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.3);
		}
	}
	@keyframes zoomin {
		from {
			opacity: 0;
			transform: scale(1.6);
			filter: blur(8px);
		}
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
	@keyframes glow {
		50% {
			box-shadow:
				0 0 0 8px rgba(255, 204, 77, 0.8),
				0 0 130px 40px rgba(255, 204, 77, 0.45);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.confetti {
			display: none;
		}
	}
</style>
