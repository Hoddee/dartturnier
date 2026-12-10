<script lang="ts">
	import { store } from '$lib/data/store.svelte';
	import { ui } from './ui.svelte';

	/** Durchsage an TV und Live-Seite, z. B. „Scheibe 2: Bitte Spieler X“, „10 Minuten Pause“. */
	let text = $state('');
	const current = $derived(store.data.settings.announcement?.trim() ?? '');
	const QUICK = ['10 Minuten Pause', 'Achtelfinale beginnt gleich', 'Bitte alle Spieler zur Siegerehrung'];

	async function send(value: string) {
		const v = value.trim();
		if (!v) return;
		const ok = await ui.run(
			() => store.backend.updateSettings({ announcement: v, announcement_at: new Date().toISOString() }),
			'Durchsage wird angezeigt'
		);
		if (ok) text = '';
	}
	function clear() {
		void ui.run(() => store.backend.updateSettings({ announcement: null, announcement_at: null }), 'Durchsage entfernt');
	}
</script>

<section class="panel ann-panel" aria-labelledby="ann-h">
	<h2 id="ann-h">Durchsage an TV & Live-Seite</h2>
	{#if current}
		<div class="current" role="status">
			<span class="muted">Aktuell:</span> <strong>{current}</strong>
			<button class="btn small danger" onclick={clear} disabled={ui.busy}>Entfernen</button>
		</div>
	{/if}
	<form
		class="row"
		onsubmit={(e) => {
			e.preventDefault();
			void send(text);
		}}
	>
		<label class="sr-only" for="ann-text">Text der Durchsage</label>
		<input id="ann-text" type="text" maxlength="140" bind:value={text} placeholder="z. B. Scheibe 2: Bitte Max Mustermann melden" />
		<button class="btn primary" type="submit" disabled={ui.busy || !text.trim()}>Anzeigen</button>
	</form>
	<div class="quick" role="group" aria-label="Schnellauswahl">
		{#each QUICK as q (q)}
			<button class="btn small" onclick={() => send(q)} disabled={ui.busy}>{q}</button>
		{/each}
	</div>
</section>

<style>
	.ann-panel {
		margin-bottom: 1rem;
		display: grid;
		gap: 0.6rem;
	}
	h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.row {
		display: flex;
		gap: 0.6rem;
	}
	.row input {
		flex: 1;
	}
	.current {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		padding: 0.5rem 0.75rem;
		border-radius: var(--r-md);
		background: rgba(242, 193, 78, 0.12);
		border: 1px solid rgba(242, 193, 78, 0.4);
	}
	.current .btn {
		margin-left: auto;
	}
	.quick {
		display: flex;
		gap: 0.4rem;
		flex-wrap: wrap;
	}
</style>
