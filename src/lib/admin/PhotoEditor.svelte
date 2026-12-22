<script lang="ts">
	/** Foto ausrichten: verschieben, zoomen, drehen. Bei mehreren Fotos eins nach dem anderen. */
	import { onMount, untrack } from 'svelte';
	import { store } from '$lib/data/store.svelte';
	import {
		clampCrop,
		cropToJpeg,
		drawCrop,
		imageFiles,
		initialCrop,
		loadPhoto,
		MAX_ZOOM,
		panCrop,
		zoomCrop,
		type Crop
	} from './photo';
	import { ui } from './ui.svelte';

	export interface PhotoJob {
		playerId: string | null;
		/** Neue Datei; ohne Datei wird das gespeicherte Foto neu ausgerichtet */
		file: Blob | null;
	}
	interface Props {
		jobs: PhotoJob[];
		onclose: () => void;
	}
	let { jobs, onclose }: Props = $props();

	let index = $state(0);
	let playerId = $state(untrack(() => jobs[0].playerId ?? ''));
	let img = $state.raw<HTMLCanvasElement | null>(null);
	let crop = $state.raw<Crop>({ x: 0, y: 0, zoom: 1, deg: 0 });
	let error = $state('');
	let isNew = $state(true);
	let confirming = $state(false);

	const many = $derived(jobs.length > 1);
	const player = $derived(store.view.players[playerId]);
	const sorted = $derived([...store.data.players].sort((a, b) => a.name.localeCompare(b.name, 'de')));
	/** Drehung = Viertelschritte + feine Neigung */
	const quarter = $derived(Math.round(crop.deg / 90) * 90);
	const tilt = $derived(crop.deg - quarter);

	let dialog: HTMLDialogElement;
	let input: HTMLInputElement;
	let canvas = $state<HTMLCanvasElement>();
	let small = $state<HTMLCanvasElement>();
	let width = $state(320);
	/** Der Kreis lässt am Rand etwas Bild sehen, damit man weiß, was noch da ist */
	const FRAME = 0.86;

	onMount(() => {
		dialog.showModal();
		void open();
	});

	let loading = 0;
	async function use(source: Blob | Promise<Blob>, fresh: boolean) {
		const ticket = ++loading;
		error = '';
		img = null;
		confirming = false;
		isNew = fresh;
		try {
			const next = await loadPhoto(await source);
			if (ticket !== loading) return;
			crop = fresh ? initialCrop(next) : { x: next.width / 2, y: next.height / 2, zoom: 1, deg: 0 };
			img = next;
		} catch (e) {
			if (ticket === loading) error = e instanceof Error ? e.message : String(e);
		}
	}

	function open() {
		const job = jobs[index];
		if (job.file) return use(job.file, true);
		const url = store.view.players[playerId]?.photo_url;
		if (!url) return;
		return use(
			fetch(url, { cache: 'reload' }).then((r) => {
				if (!r.ok) throw new Error('Das gespeicherte Foto konnte nicht geladen werden');
				return r.blob();
			}),
			false
		);
	}

	$effect(() => {
		if (!img) return;
		for (const [c, frame] of [[canvas, FRAME], [small, 1]] as const) {
			if (!c) continue;
			const px = Math.round((c === canvas ? width : 48) * Math.min(3, devicePixelRatio || 1));
			if (c.width !== px) c.width = c.height = px;
			drawCrop(c.getContext('2d')!, img, crop, px * frame);
		}
	});

	// ---- Finger, Maus, Tastatur ----
	const pointers = new Map<number, { x: number; y: number }>();
	const frame = () => width * FRAME;
	function down(e: PointerEvent) {
		if (!img) return;
		canvas!.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	}
	function move(e: PointerEvent) {
		const before = pointers.get(e.pointerId);
		if (!img || !before) return;
		const now = { x: e.clientX, y: e.clientY };
		const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
		pointers.set(e.pointerId, now);
		if (!other) {
			crop = panCrop(img, crop, frame(), now.x - before.x, now.y - before.y);
			return;
		}
		// Zwei Finger: Abstand = Zoom, Mitte = Verschieben
		const box = canvas!.getBoundingClientRect();
		const dist = (p: typeof now) => Math.hypot(p.x - other.x, p.y - other.y);
		const c = panCrop(img, crop, frame(), (now.x - before.x) / 2, (now.y - before.y) / 2);
		const ax = (now.x + other.x) / 2 - box.left - box.width / 2;
		const ay = (now.y + other.y) / 2 - box.top - box.height / 2;
		crop = zoomCrop(img, c, c.zoom * (dist(now) / Math.max(1, dist(before))), frame(), ax, ay);
	}
	const up = (e: PointerEvent) => pointers.delete(e.pointerId);
	function wheel(e: WheelEvent) {
		if (!img) return;
		e.preventDefault();
		const box = canvas!.getBoundingClientRect();
		const step = Math.min(60, Math.abs(e.deltaY)) * Math.sign(e.deltaY);
		crop = zoomCrop(img, crop, crop.zoom * Math.exp(-step * 0.004), frame(), e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
	}
	function key(e: KeyboardEvent) {
		if (!img) return;
		const d = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, [number, number]>)[e.key];
		if (d) crop = panCrop(img, crop, frame(), d[0], d[1]);
		else if (e.key === '+' || e.key === '-') crop = zoomCrop(img, crop, crop.zoom * (e.key === '+' ? 1.1 : 1 / 1.1), frame());
		else return;
		e.preventDefault();
	}
	const setDeg = (deg: number) => img && (crop = clampCrop(img, { ...crop, deg }));
	function rotate() {
		const next = quarter + 90 >= 360 ? 0 : quarter + 90;
		setDeg(next + tilt);
	}

	function replace(files: FileList | null | undefined): boolean {
		const f = imageFiles(files)[0];
		if (f) void use(f, true);
		return !!f;
	}
	function paste(e: ClipboardEvent) {
		if (replace(e.clipboardData?.files)) e.preventDefault();
	}

	function next() {
		if (index + 1 >= jobs.length) {
			dialog.close();
			return;
		}
		index++;
		playerId = jobs[index].playerId ?? '';
		void open();
	}
	async function save() {
		if (!img || !player) return;
		const name = player.name;
		error = '';
		const ok = await ui.run(async () => store.backend.setPlayerPhoto(playerId, await cropToJpeg(img!, crop)), `Foto für ${name} gespeichert`);
		if (ok) next();
		else error = ui.message?.text ?? 'Speichern fehlgeschlagen';
	}
	async function remove() {
		if (!confirming) {
			confirming = true;
			return;
		}
		if (await ui.run(() => store.backend.setPlayerPhoto(playerId, null), 'Foto entfernt')) dialog.close();
		else error = ui.message?.text ?? 'Entfernen fehlgeschlagen';
	}
</script>

<svelte:window onpaste={paste} />

<dialog bind:this={dialog} {onclose} aria-labelledby="photo-title">
	<header>
		<h2 id="photo-title">{many || !player ? 'Foto ausrichten' : `Foto von ${player.name}`}</h2>
		{#if many}<span class="muted num">{index + 1} von {jobs.length}</span>{/if}
	</header>

	{#if many || !jobs[index].playerId}
		<label for="photo-player">Spieler</label>
		<select id="photo-player" bind:value={playerId}>
			<option value="" disabled>Bitte wählen</option>
			{#each sorted as p (p.id)}<option value={p.id}>{p.name}{p.photo_url ? ' (hat schon ein Foto)' : ''}</option>{/each}
		</select>
	{/if}

	<div
		class="stage"
		bind:clientWidth={width}
		role="presentation"
		ondragover={(e) => e.preventDefault()}
		ondrop={(e) => {
			e.preventDefault();
			e.stopPropagation();
			replace(e.dataTransfer?.files);
		}}
	>
		{#if img}
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas
				bind:this={canvas}
				tabindex="0"
				role="application"
				aria-label="Bildausschnitt. Pfeiltasten verschieben, Plus und Minus zoomen."
				onpointerdown={down}
				onpointermove={move}
				onpointerup={up}
				onpointercancel={up}
				onwheel={wheel}
				onkeydown={key}
			></canvas>
			<span class="mask" aria-hidden="true"></span>
		{:else}
			<p class="muted">{error ? '' : 'Bild wird geladen …'}</p>
		{/if}
	</div>

	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<div class="controls" class:off={!img}>
		<label for="photo-zoom">Zoom</label>
		<input
			id="photo-zoom"
			type="range"
			min="0"
			max="1"
			step="0.005"
			disabled={!img}
			value={Math.log(crop.zoom) / Math.log(MAX_ZOOM)}
			oninput={(e) => img && (crop = zoomCrop(img, crop, MAX_ZOOM ** Number(e.currentTarget.value), frame()))}
		/>
		<div class="mini"><canvas bind:this={small} aria-hidden="true"></canvas></div>
		<label for="photo-tilt">Neigen</label>
		<input
			id="photo-tilt"
			type="range"
			min="-45"
			max="45"
			step="0.5"
			disabled={!img}
			value={tilt}
			oninput={(e) => setDeg(quarter + Math.max(-44.5, Math.min(44.5, Number(e.currentTarget.value))))}
		/>
		<button class="btn small" onclick={rotate} disabled={!img} aria-label="Um 90 Grad drehen">90°</button>
	</div>

	<div class="more">
		<button class="btn small" onclick={() => input.click()} disabled={ui.busy}>Anderes Foto</button>
		<button class="btn small" onclick={() => img && (crop = isNew ? initialCrop(img) : { x: img.width / 2, y: img.height / 2, zoom: 1, deg: 0 })} disabled={!img}>Zurücksetzen</button>
		{#if !many && player?.photo_url}
			<button class="btn small danger" onclick={remove} disabled={ui.busy}>{confirming ? 'Wirklich entfernen?' : 'Foto entfernen'}</button>
		{/if}
	</div>

	<footer>
		<button class="btn" onclick={() => dialog.close()} disabled={ui.busy}>{many ? 'Beenden' : 'Abbrechen'}</button>
		{#if many}<button class="btn" onclick={next} disabled={ui.busy}>Überspringen</button>{/if}
		<button class="btn primary" onclick={save} disabled={!img || !player || ui.busy}>{ui.busy ? 'Speichert …' : 'Speichern'}</button>
	</footer>
	<input
		bind:this={input}
		type="file"
		accept="image/*"
		hidden
		onchange={(e) => {
			replace(e.currentTarget.files);
			e.currentTarget.value = '';
		}}
	/>
</dialog>

<style>
	dialog {
		width: min(100vw - 1rem, 26rem);
		max-height: calc(100dvh - 1rem);
		box-sizing: border-box;
		padding: 1.1rem;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--navy-850);
		color: var(--text);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		background: rgba(3, 7, 16, 0.78);
	}
	header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.7rem;
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}
	select {
		width: 100%;
		margin-bottom: 0.7rem;
	}
	.stage {
		position: relative;
		display: grid;
		place-items: center;
		/* auf niedrigen Bildschirmen kleiner, damit „Speichern“ sichtbar bleibt */
		width: min(100%, max(12rem, 100dvh - 23rem));
		aspect-ratio: 1;
		margin: 0 auto;
		border-radius: var(--r-md);
		background: var(--navy-900);
		overflow: hidden;
	}
	.stage canvas {
		width: 100%;
		height: 100%;
		touch-action: none;
		cursor: grab;
	}
	.stage canvas:active {
		cursor: grabbing;
	}
	.mask {
		position: absolute;
		inset: 7%;
		border-radius: 50%;
		box-shadow:
			0 0 0 2px #fff,
			0 0 0 40rem rgba(5, 10, 21, 0.62);
		pointer-events: none;
	}
	.controls {
		display: grid;
		grid-template-columns: auto 1fr 3.4rem;
		align-items: center;
		gap: 0.5rem 0.9rem;
		margin-top: 0.9rem;
	}
	.controls.off {
		opacity: 0.4;
	}
	.controls label {
		margin: 0;
	}
	.controls input {
		width: 100%;
		min-width: 0;
		height: 2.4rem;
		margin: 0;
		padding: 0;
		accent-color: var(--blue);
	}
	.mini {
		justify-self: center;
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
		overflow: hidden;
		background: var(--navy-700);
	}
	.mini canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.7rem;
	}
	footer {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	footer .btn {
		flex: 1;
		padding-inline: 0.6em;
	}
	footer .primary {
		flex: 1.6;
	}
	.error {
		margin: 0.7rem 0 0;
		color: var(--gold);
	}
</style>
