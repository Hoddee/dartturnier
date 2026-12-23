<script lang="ts">
	/** Papierbögen für das Turnier: Spielzettel je Scheibe, Gruppentabellen, KO-Baum und QR-Code (A4 oder A3). */
	import Logos from '$lib/components/Logos.svelte';
	import { store } from '$lib/data/store.svelte';
	import type { MatchRow, NewMatch } from '$lib/db-types';
	import { formatTime, koPlaceholders, plannedStart, queueForBoard, type GroupView } from '$lib/logic/derive';
	import { BOARD_COUNT, groupMatchRows, koMatchRows } from '$lib/logic/plans';
	import BracketSheet from '$lib/print/BracketSheet.svelte';
	import { download, LIVE_URL, qrCode, qrPng, qrSvg } from '$lib/print/qr';

	type Sheet = 'plan' | 'boards' | 'groups' | 'ko' | 'poster' | 'cards';
	const SHEETS: { key: Sheet; label: string; pages: number }[] = [
		{ key: 'plan', label: 'Spielplan', pages: 1 },
		{ key: 'boards', label: 'Spielzettel', pages: BOARD_COUNT },
		{ key: 'groups', label: 'Gruppen', pages: 1 },
		{ key: 'ko', label: 'KO-Runde', pages: 1 },
		{ key: 'poster', label: 'QR-Plakat', pages: 1 },
		{ key: 'cards', label: 'QR-Karten', pages: 1 }
	];
	let on = $state<Record<Sheet, boolean>>({ plan: true, boards: true, groups: true, ko: true, poster: true, cards: false });
	let results = $state(true);

	/** Vorlage je Blatt: mit Kästchen zum Eintragen oder nur die Paarungen. */
	const FORMS = ['plan', 'boards', 'groups', 'ko'] as const;
	type Form = (typeof FORMS)[number];
	const hasForm = (k: Sheet): k is Form => (FORMS as readonly string[]).includes(k);
	let form = $state<Record<Form, 'fill' | 'view'>>({ plan: 'fill', boards: 'fill', groups: 'fill', ko: 'fill' });

	/** Die Blätter sind in A4 gebaut; A3 ist dasselbe Seitenverhältnis, nur 1,414-mal so groß. */
	let paper = $state<'A4' | 'A3'>('A4');
	$effect(() => {
		const el = document.createElement('style');
		el.textContent = `@page { size: ${paper} portrait; margin: 0; }`;
		document.head.append(el);
		return () => el.remove();
	});
	const pages = $derived(SHEETS.reduce((n, s) => n + (on[s.key] ? s.pages : 0), 0));

	const s = $derived(store.data.settings);
	const players = $derived(store.view.players);
	const anyResult = $derived(store.data.matches.some((m) => m.status === 'finished'));

	/** Ohne eingeteilte Gruppen entsteht ein leerer Plan mit A1–H4 und Schreiblinien. */
	const groups = $derived<GroupView[]>(
		store.view.groups.length
			? store.view.groups
			: [...'ABCDEFGH'].map((id) => ({ id, playerIds: [1, 2, 3, 4].map((n) => `${id}${n}`) }))
	);
	const asMatch = (r: NewMatch) => ({ ...r, status: 'scheduled', legs_a: 0, legs_b: 0, winner_id: null }) as MatchRow;
	const matches = $derived.by(() => {
		const all = store.data.matches;
		const out = all.some((m) => m.stage === 'group') ? all.filter((m) => m.stage === 'group') : groupMatchRows(groups, s).map(asMatch);
		const ko = all.filter((m) => m.stage === 'ko');
		return [...out, ...(ko.length || groups.length !== 8 ? ko : koMatchRows(groups.map((g) => g.id), s).map(asMatch))];
	});
	const boards = $derived(
		Array.from({ length: BOARD_COUNT }, (_, i) => {
			const items = queueForBoard(matches, i + 1).filter((m) => m.stage === 'group');
			return { nr: i + 1, items, groups: [...new Set(items.map((m) => m.group_id))].sort() };
		})
	);
	const time = (m: MatchRow) => formatTime(plannedStart(m, s, matches));
	const nameOf = (id: string | null) => (id && players[id]?.name) || '';
	const date = $derived.by(() => {
		const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.event_date ?? '');
		return d ? `${Number(d[3])}.${Number(d[2])}.${d[1]}` : '';
	});

	const qr = qrCode(LIVE_URL);
	const shortUrl = LIVE_URL.replace(/^https?:\/\//, '');
	let error = $state('');
	async function png() {
		try {
			download(await qrPng(qr), 'dartturnier-qr.png');
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}
	const svg = () => download(new Blob([qrSvg(qr)], { type: 'image/svg+xml' }), 'dartturnier-qr.svg');

	// Vorschau auf schmalen Bildschirmen verkleinern (A4 ist 794 CSS-Pixel breit)
	let width = $state(794);
	const zoom = $derived(Math.min(1, width / 794));
</script>

<svelte:head><title>Drucken</title></svelte:head>

{#snippet code()}
	<svg class="qr" viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR-Code zu {shortUrl}">
		<path d={qr.path} />
	</svg>
{/snippet}
{#snippet player(id: string | null, won: boolean)}
	{#if nameOf(id)}<span class="nm" class:won>{nameOf(id)}</span>{:else}<span class="write"><small>{id && !players[id] ? id : ''}</small></span>{/if}
{/snippet}

<div class="tools">
	<header>
		<h1 class="page-title">Drucken</h1>
		<a class="btn small ghost" href="/admin">Turnierleitung</a>
	</header>
	<div class="row">
		<fieldset>
			<legend>Blätter</legend>
			<div class="seg" role="group" aria-label="Papier">
				{#each ['A4', 'A3'] as const as p (p)}
					<button type="button" class:on={paper === p} aria-pressed={paper === p} onclick={() => (paper = p)}>{p}</button>
				{/each}
			</div>
			{#each SHEETS as x (x.key)}
				<div class="sheet">
					<label><input type="checkbox" bind:checked={on[x.key]} /> {x.label}</label>
					{#if hasForm(x.key)}
						<select bind:value={form[x.key]} disabled={!on[x.key]} aria-label="Vorlage {x.label}">
							<option value="fill">Zum Eintragen</option>
							<option value="view">{x.key === 'groups' ? 'Nur Namen' : 'Nur Paarungen'}</option>
						</select>
					{/if}
				</div>
			{/each}
			{#if anyResult}
				<label class="sep"><input type="checkbox" bind:checked={results} /> Bisherige Ergebnisse mitdrucken</label>
			{/if}
		</fieldset>
		<div class="qrbox">
			<div class="qrimg">{@render code()}</div>
			<div>
				<h2>QR-Code</h2>
				<p class="muted">Führt zu {shortUrl}</p>
				<button class="btn small" onclick={png}>Als Bild (PNG)</button>
				<button class="btn small" onclick={svg}>Für Druckerei (SVG)</button>
				{#if error}<p role="alert">{error}</p>{/if}
			</div>
		</div>
	</div>
	<button class="btn primary go" onclick={() => window.print()} disabled={!pages || store.status !== 'ready'}>
		{pages} {pages === 1 ? 'Seite' : 'Seiten'} {paper} drucken
	</button>
</div>

<div class="preview" bind:clientWidth={width}>
	{#if store.status !== 'ready'}
		<p class="muted">Lade Turnierdaten …</p>
	{:else}
		<div class="pages" style:zoom style:--paper={paper === 'A3' ? 1.414 : 1}>
			{#if on.plan}
				<section class="page plan" class:view={form.plan === 'view'}>
					<div class="ph">
						<h2>Spielplan</h2>
						<p>Gruppenphase{date ? `, ${date}` : ''}<br />501 Double Out, {s.group_legs_to_win} Legs zum Sieg</p>
					</div>
					<div class="quads">
						{#each boards as b (b.nr)}
							<div class="quad">
								<h3>Scheibe {b.nr}</h3>
								{#each b.items as m (m.id)}
									{@const done = results && form.plan === 'fill' && m.status === 'finished'}
									<div class="pm">
										<span class="t">{time(m)}</span>
										<span class="b">{m.group_id}</span>
										<span class="pa">{@render player(m.player_a, done && m.winner_id === m.player_a)}</span>
										{#if form.plan === 'fill'}
											<span class="pl"><i>{done ? m.legs_a : ''}</i>:<i>{done ? m.legs_b : ''}</i></span>
										{:else}
											<span class="pl">–</span>
										{/if}
										<span class="pb">{@render player(m.player_b, done && m.winner_id === m.player_b)}</span>
										{#if form.plan === 'fill'}<small>Zähler: {nameOf(m.scorer_id)}</small>{/if}
									</div>
								{/each}
							</div>
						{/each}
					</div>
				</section>
			{/if}

			{#if on.boards}
				{#each boards as b (b.nr)}
					<section class="page">
						<div class="ph">
							<h2>Scheibe {b.nr}</h2>
							<p>Gruppen {b.groups.join(' und ')}<br />501 Double Out, {s.group_legs_to_win} Legs zum Sieg</p>
						</div>
						<table class="games" class:view={form.boards === 'view'}>
							<thead>
								<tr>
									<th>Zeit</th><th>Gr.</th><th>Spieler</th><th>{form.boards === 'fill' ? 'Legs' : ''}</th><th>Spieler</th>
									{#if form.boards === 'fill'}<th>Zähler</th>{/if}
								</tr>
							</thead>
							<tbody>
								{#each b.items as m (m.id)}
									{@const done = results && form.boards === 'fill' && m.status === 'finished'}
									<tr>
										<td class="n">{time(m)}</td>
										<td class="n b">{m.group_id}</td>
										<td class="p">{@render player(m.player_a, done && m.winner_id === m.player_a)}</td>
										<td class="l">
											{#if form.boards === 'fill'}<span>{done ? m.legs_a : ''}</span>:<span>{done ? m.legs_b : ''}</span>{:else}–{/if}
										</td>
										<td class="p">{@render player(m.player_b, done && m.winner_id === m.player_b)}</td>
										{#if form.boards === 'fill'}<td class="z">{@render player(m.scorer_id, false)}</td>{/if}
									</tr>
								{/each}
							</tbody>
						</table>
					</section>
				{/each}
			{/if}

			{#if on.groups}
				<section class="page">
					<div class="ph">
						<h2>Gruppen</h2>
						<p>Die ersten zwei jeder Gruppe<br />kommen ins Achtelfinale</p>
					</div>
					<div class="gr">
						{#each groups as g (g.id)}
							{@const st = store.view.standings.find((x) => x.group.id === g.id)}
							{#if form.groups === 'view'}
								<div class="names">
									<h3>Gruppe {g.id}</h3>
									{#each g.playerIds as id (id)}<p>{@render player(id, false)}</p>{/each}
								</div>
							{:else}
							<table>
								<thead><tr><th>Gruppe {g.id}</th><th>Siege</th><th>Legs</th><th>Diff.</th><th>Platz</th></tr></thead>
								<tbody>
									{#each g.playerIds as id (id)}
										{@const r = results ? st?.rows.find((x) => x.playerId === id && x.played > 0) : undefined}
										<tr>
											<td>{@render player(id, false)}</td>
											<td class="c">{r?.wins ?? ''}</td>
											<td class="c">{#if r}{r.legsFor}:{r.legsAgainst}{:else}<span class="colon">:</span>{/if}</td>
											<td class="c">{r ? (r.legDiff > 0 ? '+' : '') + r.legDiff : ''}</td>
											<td class="c">{results && st?.final ? st.final.indexOf(id) + 1 : ''}</td>
										</tr>
									{/each}
								</tbody>
							</table>
							{/if}
						{/each}
					</div>
					<p class="foot">Bei Gleichstand: {s.tiebreakers.map((t) => ({ headToHead: 'direkter Vergleich', legDiff: 'Leg-Differenz', legsWon: 'gewonnene Legs', average: 'Average' })[t] ?? t).join(', ')}</p>
				</section>
			{/if}

			{#if on.ko}
				<section class="page ko">
					{#if groups.length === 8}
						<BracketSheet {matches} {results} fill={form.ko === 'fill'} placeholders={koPlaceholders(groups.map((g) => g.id))} />
					{:else}
						<p>Der KO-Baum braucht genau 8 Gruppen.</p>
					{/if}
				</section>
			{/if}

			{#if on.poster}
				<section class="page poster">
					<Logos size={6.5} />
					<h2>{s.name}</h2>
					<p class="when">{[date, s.start_time ? `ab ${s.start_time} Uhr` : ''].filter(Boolean).join(', ')}</p>
					{@render code()}
					<p class="big">Live mitverfolgen</p>
					<p class="url">{shortUrl}</p>
				</section>
			{/if}

			{#if on.cards}
				<section class="page cards">
					{#each [1, 2, 3, 4] as i (i)}
						<div class="card">
							<strong>{s.name}</strong>
							{@render code()}
							<p class="big">Live mitverfolgen</p>
							<p class="url">{shortUrl}</p>
						</div>
					{/each}
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.tools,
	.preview {
		width: min(100% - 2rem, 794px);
		margin: 0 auto;
	}
	.tools {
		padding: 1.2rem 0 1.5rem;
	}
	.tools header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 1rem;
		margin-bottom: 1rem;
	}
	fieldset,
	.qrbox {
		margin: 0;
		min-width: 0;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--navy-850);
		padding: 1rem 1.2rem;
	}
	legend {
		float: left;
		width: 100%;
		padding: 0 0 0.4rem;
		font-weight: 750;
		font-size: 1.1rem;
	}
	fieldset label {
		clear: both;
		display: flex;
		align-items: center;
		gap: 0.7rem;
		min-height: 2.6rem;
		margin: 0;
		color: var(--text);
		font-size: 1rem;
	}
	.sheet {
		clear: both;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.7rem;
	}
	.sheet label {
		flex: 1;
	}
	.sheet select {
		flex: none;
		width: auto;
		min-height: 2.4rem;
		padding-block: 0;
		font-size: 0.95rem;
	}
	.sheet select:disabled {
		opacity: 0.4;
	}
	.seg {
		clear: both;
		display: flex;
		margin-bottom: 0.4rem;
		border-radius: var(--r-md);
		background: var(--navy-800);
		padding: 3px;
	}
	.seg button {
		flex: 1;
		min-height: 2.4rem;
		border: 0;
		border-radius: calc(var(--r-md) - 3px);
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--blue);
		color: #fff;
	}
	fieldset .sep {
		margin-top: 0.4rem;
		border-top: 1px solid var(--line);
	}
	input[type='checkbox'] {
		flex: none;
		width: 1.3rem;
		height: 1.3rem;
		accent-color: var(--blue);
	}
	.qrbox {
		display: flex;
		align-items: center;
		gap: 1.2rem;
	}
	.qrbox h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.qrbox p {
		margin: 0 0 0.6rem;
		overflow-wrap: anywhere;
	}
	.qrbox .btn {
		margin-bottom: 0.4rem;
	}
	.qrimg {
		flex: none;
		width: 8.5rem;
		background: #fff;
		border-radius: var(--r-md);
		overflow: hidden;
	}
	.qr {
		display: block;
		width: 100%;
	}
	.go {
		width: 100%;
	}

	/* ---- Papier: nur Schwarz auf Weiß, keine Flächen (Drucker lassen Hintergründe weg) ---- */
	.page {
		position: relative;
		box-sizing: border-box;
		width: 210mm;
		height: 296mm;
		padding: 10mm;
		margin-bottom: 1.5rem;
		overflow: hidden;
		background: #fff;
		color: #000;
		font-size: 11pt;
		line-height: 1.3;
	}
	.page p {
		margin: 0;
	}
	.ph {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		padding-bottom: 3mm;
		border-bottom: 0.8mm solid #000;
	}
	.ph p {
		text-align: right;
	}
	.ph h2 {
		margin: 0;
		font-size: 30pt;
		line-height: 1;
		font-weight: 850;
		font-stretch: var(--w-title);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}
	.page th {
		padding: 2mm 1.5mm;
		text-align: left;
		font-size: 9pt;
		font-weight: 650;
		color: #000;
	}
	.games tbody tr {
		height: 19mm;
		border-top: 0.2mm solid #000;
	}
	.games tbody tr:last-child {
		border-bottom: 0.2mm solid #000;
	}
	.games td {
		padding: 0 1.5mm;
	}
	.games th:nth-child(1) {
		width: 14mm;
	}
	.games th:nth-child(2) {
		width: 9mm;
	}
	.games th:nth-child(4) {
		width: 34mm;
		text-align: center;
	}
	.games th:nth-child(6) {
		width: 32mm;
	}
	.n {
		font-stretch: var(--w-num);
		font-size: 13pt;
	}
	.b {
		font-weight: 800;
	}
	.p {
		font-size: 13pt;
		font-weight: 650;
		overflow-wrap: break-word;
	}
	.z {
		font-size: 10pt;
	}
	.won {
		font-weight: 850;
		text-decoration: underline;
		text-underline-offset: 1mm;
	}
	.l {
		text-align: center;
		white-space: nowrap;
	}
	.l span {
		display: inline-grid;
		place-items: center;
		width: 12mm;
		height: 12mm;
		margin: 0 1mm;
		border: 0.4mm solid #000;
		font-size: 17pt;
		font-weight: 800;
		vertical-align: middle;
	}
	.write {
		display: block;
		height: 9mm;
		border-bottom: 0.2mm solid #000;
	}
	.write small {
		font-size: 7.5pt;
		font-weight: 500;
	}
	.plan .ph h2 {
		font-size: 24pt;
	}
	.quads {
		display: grid;
		grid-template: 1fr 1fr / 1fr 1fr;
		gap: 4mm 6mm;
		height: 257mm;
		margin-top: 3mm;
	}
	.quad {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.quad h3 {
		margin: 0 0 1mm;
		font-size: 13pt;
		line-height: 1.1;
		font-weight: 850;
	}
	.pm {
		flex: 1;
		display: grid;
		grid-template-columns: 9mm 4mm 1fr 17mm 1fr;
		align-content: center;
		align-items: center;
		gap: 0.6mm 1mm;
		border-top: 0.2mm solid #000;
		font-size: 9.5pt;
		line-height: 1.05;
	}
	.pm:last-child {
		border-bottom: 0.2mm solid #000;
	}
	.pm > span {
		min-width: 0;
	}
	.pm .t {
		font-stretch: var(--w-num);
	}
	.pm .nm {
		font-weight: 650;
		font-stretch: 90%;
	}
	.pm .won {
		font-weight: 850;
	}
	.pm > .pb {
		grid-area: 1 / 5;
	}
	.pm .pa {
		text-align: right;
	}
	.pm .write {
		height: 5mm;
		text-align: left;
	}
	.pl {
		grid-row: 1 / 3;
		grid-column: 4;
		text-align: center;
		white-space: nowrap;
	}
	.pl i {
		display: inline-grid;
		place-items: center;
		width: 6.6mm;
		height: 6.6mm;
		margin: 0 0.5mm;
		border: 0.25mm solid #000;
		font-style: normal;
		font-size: 11pt;
		font-weight: 800;
		vertical-align: middle;
	}
	.pm > small {
		grid-area: 2 / 1 / auto / 4;
		font-size: 7.5pt;
		font-weight: 500;
	}
	/* Nur Paarungen: größere Schrift statt Kästchen */
	.plan.view .pm {
		grid-template-columns: 11mm 5mm 1fr 3mm 1fr;
		font-size: 11pt;
	}
	.plan.view .pl {
		grid-row: 1;
	}
	.games.view th:nth-child(1) {
		width: 20mm;
	}
	.games.view th:nth-child(2) {
		width: 13mm;
	}
	.games.view th:nth-child(4) {
		width: 9mm;
	}
	.games.view :is(.n, .p, .l) {
		font-size: 17pt;
	}
	.games.view :is(td, th):nth-child(3) {
		text-align: right;
	}
	.names {
		height: 56mm;
		border-top: 0.6mm solid #000;
		padding-top: 2.5mm;
	}
	.names h3 {
		margin: 0 0 1.5mm;
		font-size: 19pt;
		line-height: 1.1;
		font-weight: 850;
	}
	.names p {
		font-size: 17pt;
		line-height: 1.38;
	}
	.gr .names .nm {
		font-size: inherit;
	}
	.foot {
		position: absolute;
		left: 10mm;
		right: 10mm;
		bottom: 9mm;
		font-size: 9pt;
	}
	.gr {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6mm 7mm;
		margin-top: 5mm;
	}
	.gr table {
		border: 0.4mm solid #000;
	}
	.gr tr > * {
		border: 0.2mm solid #000;
		padding: 0 1.5mm;
	}
	.gr thead th {
		height: 8mm;
		padding: 0 1mm;
		font-size: 7.5pt;
		text-align: center;
	}
	.gr thead th:first-child {
		width: 38mm;
		text-align: left;
		font-size: 12pt;
		font-weight: 850;
	}
	.gr tbody tr {
		height: 11.5mm;
	}
	.gr .nm {
		font-weight: 650;
		font-size: 10.5pt;
	}
	.gr .write {
		border: 0;
	}
	.c {
		text-align: center;
		font-weight: 700;
	}
	.colon {
		font-weight: 400;
	}
	/* Querformat-Blatt: am Bildschirm quer, im Druck um 90° gedreht (klappt in jedem Browser) */
	.ko {
		width: 297mm;
		height: 210mm;
		zoom: 0.707;
	}
	.ko :global(.bracket) {
		width: 277mm;
		height: 190mm;
	}
	.poster {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding-top: 16mm;
		font-size: 15pt;
	}
	.poster h2 {
		margin: 7mm 0 1mm;
		font-size: 40pt;
		line-height: 1.05;
		font-weight: 850;
		font-stretch: var(--w-title);
	}
	.poster .qr {
		width: 135mm;
	}
	.poster p {
		max-width: 150mm;
	}
	.poster .big {
		margin-bottom: 2mm;
		font-size: 28pt;
	}
	.big,
	.url {
		font-weight: 800;
	}
	.poster .url {
		margin-top: 6mm;
		font-size: 18pt;
	}
	.cards {
		display: grid;
		grid-template: 1fr 1fr / 1fr 1fr;
		padding: 0;
	}
	.card {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		border: 0.1mm dashed #777;
		text-align: center;
	}
	.card strong {
		font-size: 17pt;
		font-weight: 850;
	}
	.card .qr {
		width: 78mm;
	}
	.card .big {
		font-size: 16pt;
	}
	.card .url {
		font-size: 11pt;
		font-weight: 600;
	}

	@media print {
		:global(html),
		:global(body) {
			background: #fff !important;
			min-height: 0 !important;
		}
		.tools {
			display: none;
		}
		.preview {
			width: auto;
			margin: 0;
		}
		.pages {
			zoom: var(--paper) !important;
		}
		.page {
			margin: 0;
			break-after: page;
			break-inside: avoid;
		}
		.page:last-child {
			break-after: auto;
		}
		.ko {
			width: 210mm;
			height: 296mm;
			zoom: 1;
		}
		.ko :global(.bracket) {
			position: absolute;
			left: 200mm;
			top: 10mm;
			transform-origin: 0 0;
			transform: rotate(90deg);
		}
	}
</style>
