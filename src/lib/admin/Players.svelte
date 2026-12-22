<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import { ui } from './ui.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import PhotoEditor, { type PhotoJob } from './PhotoEditor.svelte';
	import { guessPlayer, imageFiles } from './photo';

	const players = $derived(store.data.players);

	// ---- Fotos: antippen, hineinziehen, einfügen; danach immer im Editor ausrichten ----
	let jobs = $state.raw<PhotoJob[] | null>(null);
	let picker: HTMLInputElement;
	let target: string | null = null;
	let over = $state<string | null>(null);

	function pick(id: string | null) {
		target = id;
		picker.multiple = id === null;
		picker.click();
	}
	function edit(files: FileList | null | undefined, id: string | null): boolean {
		const list = imageFiles(files);
		if (!list.length) return false;
		jobs = id ? [{ playerId: id, file: list[0] }] : list.map((file) => ({ playerId: guessPlayer(file.name, players), file }));
		return true;
	}
	function openPhoto(p: { id: string; photo_url: string | null }) {
		if (p.photo_url) jobs = [{ playerId: p.id, file: null }];
		else pick(p.id);
	}
	function drop(e: DragEvent, id: string | null) {
		e.preventDefault();
		e.stopPropagation();
		over = null;
		if (!edit(e.dataTransfer?.files, id)) ui.notify('Bitte eine Bilddatei hineinziehen', 'error');
	}
	function drag(e: DragEvent, id: string) {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		e.stopPropagation();
		over = id;
	}
	function paste(e: ClipboardEvent) {
		if (!jobs && players.length && edit(e.clipboardData?.files, null)) e.preventDefault();
	}
	const withPhoto = $derived(players.filter((p) => p.photo_url).length);

	const TARGET = 32;
	const MAX_NAME = 40;
	let input = $state('');

	const planned = $derived(new Set(store.data.matches.flatMap((m) => [m.player_a, m.player_b])));
	const newNames = $derived(
		input
			.split('\n')
			.map((s) => s.trim())
			.filter(Boolean)
	);
	const duplicates = $derived.by(() => {
		const all = [...players.map((p) => p.name.toLowerCase()), ...newNames.map((n) => n.toLowerCase())];
		return [...new Set(all.filter((n, i) => all.indexOf(n) !== i))];
	});

	const tooLong = $derived(newNames.filter((n) => n.length > MAX_NAME));

	async function add() {
		const ok = await ui.run(() => store.backend.addPlayers(newNames), `${newNames.length} Spieler hinzugefügt`);
		if (ok) input = '';
	}

	/** Namen lassen sich jederzeit ändern – auch mit fertigem Spielplan oder laufendem Turnier. */
	let edits = $state<Record<string, string>>({});
	const dirty = (id: string, old: string) => edits[id] !== undefined && edits[id].trim() !== old;
	const clash = (id: string) =>
		!!edits[id] && players.some((p) => p.id !== id && p.name.toLowerCase() === edits[id].trim().toLowerCase());

	async function rename(id: string, old: string) {
		const name = (edits[id] ?? '').trim();
		if (!name || name === old || clash(id)) return;
		const ok = await ui.run(() => store.backend.renamePlayer(id, name), `${old} heißt jetzt ${name}`);
		if (ok) delete edits[id];
	}

	function onNameKey(e: KeyboardEvent, id: string, old: string) {
		if (e.key === 'Enter') {
			e.preventDefault();
			void rename(id, old);
		} else if (e.key === 'Escape') {
			delete edits[id];
			(e.target as HTMLInputElement).blur();
		}
	}

	function remove(id: string, name: string) {
		if (!confirm(`${name} löschen?`)) return;
		void ui.run(() => store.backend.deletePlayer(id), `${name} gelöscht`);
	}

	const SAMPLE = [
		'Anna Weber', 'Ben Krüger', 'Chris Maier', 'Dana Fischer', 'Elias Wolf', 'Finn Schäfer', 'Greta Koch', 'Hannes Bauer',
		'Ida Richter', 'Jonas Klein', 'Kai Neumann', 'Lena Schwarz', 'Max Zimmermann', 'Nora Braun', 'Ole Hofmann', 'Paul Hartmann',
		'Quirin Lange', 'Rosa Schmitt', 'Sven Werner', 'Tom Krause', 'Uli Meier', 'Vera Lehmann', 'Willi Schmid', 'Xaver Huber',
		'Yvonne Kaiser', 'Zoe Fuchs', 'Arne Peters', 'Bea Lang', 'Carl Scholz', 'Doris Jung', 'Emil Hahn', 'Frieda Vogel'
	];
</script>

<section class="panel">
	<h2>Spieler eintragen</h2>
	<p class="muted">Ein Name pro Zeile.</p>
	<textarea rows="8" bind:value={input} placeholder={'Anna Weber\nBen Krüger\n…'}></textarea>
	{#if duplicates.length}
		<p class="warn">Doppelte Namen: {duplicates.join(', ')}. Bitte unterscheidbar machen (z. B. mit Nachnamen).</p>
	{/if}
	{#if tooLong.length}
		<p class="warn">Zu lang (höchstens {MAX_NAME} Zeichen): {tooLong.map((n) => `${n.slice(0, 20)}…`).join(', ')}</p>
	{/if}
	<div class="row">
		<button class="btn primary" onclick={add} disabled={ui.busy || newNames.length === 0 || tooLong.length > 0}>
			{newNames.length ? `${newNames.length} Spieler hinzufügen` : 'Spieler hinzufügen'}
		</button>
		{#if store.demo && players.length === 0}
			<button class="btn" onclick={() => (input = SAMPLE.join('\n'))}>32 Beispielnamen einfügen</button>
		{/if}
	</div>
</section>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
	class="panel"
	class:over={over === 'all'}
	aria-label="Angemeldete Spieler"
	ondragover={(e) => drag(e, 'all')}
	ondragleave={() => (over = null)}
	ondrop={(e) => drop(e, null)}
>
	<div class="head">
		<h2>Angemeldet</h2>
		<span class="count num" class:full={players.length === TARGET}>{players.length} / {TARGET}</span>
	</div>
	{#if players.length === 0}
		<p class="muted">Noch keine Spieler eingetragen.</p>
	{:else}
		<p class="muted hint">
			Namen kannst du jederzeit ändern, auch wenn Gruppen und Spielplan schon stehen: einfach reinklicken, tippen, Enter oder
			„Speichern“.
		</p>
		<div class="photos">
			<button class="btn small" onclick={() => pick(null)} disabled={ui.busy}>Mehrere Fotos hinzufügen</button>
			<span class="muted hint">
				{withPhoto} von {players.length} mit Foto. Kreis antippen, um ein Foto zu wählen oder neu auszurichten. Am Computer
				kannst du Bilder auch hineinziehen oder einfügen. Heißt die Datei wie der Spieler, wird sie gleich zugeordnet.
			</span>
		</div>
		<ol class="list">
			{#each players as p (p.id)}
				<li class:over={over === p.id} ondragover={(e) => drag(e, p.id)} ondrop={(e) => drop(e, p.id)}>
					<button
						class="photo"
						onclick={() => openPhoto(p)}
						disabled={ui.busy}
						aria-label={p.photo_url ? `Foto von ${p.name} ausrichten` : `Foto für ${p.name} wählen`}
					>
						<Avatar playerId={p.id} size={3.6} />
						<span class="badge" aria-hidden="true">{p.photo_url ? '✎' : '+'}</span>
					</button>
					<div class="fields">
						<div class="namerow">
							<input
								type="text"
								class="name-input"
								maxlength={MAX_NAME}
								class:changed={dirty(p.id, p.name)}
								value={edits[p.id] ?? p.name}
								aria-label="Name von {p.name}"
								oninput={(e) => (edits[p.id] = (e.target as HTMLInputElement).value)}
								onkeydown={(e) => onNameKey(e, p.id, p.name)}
							/>
							{#if dirty(p.id, p.name)}
								<button
									class="btn small primary"
									onclick={() => rename(p.id, p.name)}
									disabled={ui.busy || !edits[p.id]?.trim() || clash(p.id)}>Speichern</button
								>
								<button class="btn small" onclick={() => delete edits[p.id]}>Abbrechen</button>
							{/if}
						</div>
						{#if clash(p.id)}<p class="warn small">Diesen Namen gibt es schon.</p>{/if}
						<div class="row-actions">
							<button
								class="btn small danger"
								onclick={() => remove(p.id, p.name)}
								disabled={ui.busy || planned.has(p.id)}
								title={planned.has(p.id) ? 'Bereits im Spielplan' : 'Löschen'}>Löschen</button
							>
						</div>
					</div>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<svelte:window onpaste={paste} />
<input
	bind:this={picker}
	type="file"
	accept="image/*"
	hidden
	onchange={(e) => {
		edit(e.currentTarget.files, target);
		e.currentTarget.value = '';
	}}
/>
{#if jobs}<PhotoEditor {jobs} onclose={() => (jobs = null)} />{/if}

<style>
	.namerow {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.name-input {
		flex: 1;
		min-width: 10rem;
	}
	.name-input.changed {
		border-color: var(--gold);
	}
	.warn.small {
		font-size: 0.8rem;
		margin: 0.2rem 0 0;
	}
	section + section {
		margin-top: 1rem;
	}
	.row {
		display: flex;
		gap: 0.75rem;
		margin-top: 0.75rem;
		flex-wrap: wrap;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}
	.count {
		font-size: 1.8rem;
		font-weight: 700;
		color: var(--muted);
	}
	.count.full {
		color: #6be7a6;
	}
	.list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
		gap: 0.75rem 1.25rem;
		list-style: none;
		padding: 0;
		margin: 0;
		counter-reset: pl;
	}
	.list li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem;
		border-radius: var(--r-md);
		background: var(--navy-900);
	}
	.over {
		outline: 3px solid var(--blue);
		outline-offset: -3px;
	}
	.photos {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.6rem 1rem;
		margin-bottom: 1rem;
	}
	.photos .hint {
		flex: 1 1 18rem;
	}
	.photo {
		position: relative;
		display: block;
		flex: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		border-radius: 50%;
	}
	.badge {
		position: absolute;
		right: -0.2rem;
		bottom: -0.1rem;
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 50%;
		background: #fff;
		color: var(--navy-900);
		font-size: 0.95rem;
		font-weight: 800;
		line-height: 1;
	}
	.photo:focus-visible {
		outline: 3px solid var(--blue);
		outline-offset: 2px;
	}
	.fields {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.fields input {
		padding: 0.35em 0.6em;
	}
	.row-actions {
		display: flex;
		gap: 0.35rem;
		justify-content: flex-end;
	}
	.hint {
		font-size: 0.9rem;
		margin-top: 0;
	}
	.warn {
		color: var(--gold);
		margin: 0.5rem 0 0;
	}
</style>
