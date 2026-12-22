<script lang="ts">
	import { page } from '$app/state';
	import Chips from '$lib/components/Chips.svelte';
	import MatchCard from '$lib/components/MatchCard.svelte';
	import { store } from '$lib/data/store.svelte';
	import { formatTime, plannedStart } from '$lib/logic/derive';
	import { BOARD_COUNT } from '$lib/logic/plans';
	import { setParams } from '$lib/nav';
	import type { MatchRow } from '$lib/db-types';

	const all = $derived(store.data.matches);
	const anyOpen = $derived(all.some((m) => m.status !== 'finished'));
	const board = $derived(page.url.searchParams.get('b') ?? '0');
	const status = $derived(page.url.searchParams.get('s') ?? (anyOpen ? 'open' : 'finished'));
	const count = (f: (m: MatchRow) => boolean) => all.filter((m) => f(m) && (board === '0' || String(m.board) === board)).length;

	const start = (m: MatchRow) => plannedStart(m, store.data.settings, all)?.getTime() ?? 0;
	const list = $derived(
		all.filter(
			(m) =>
				(board === '0' || String(m.board) === board) &&
				(status === 'all' || (status === 'finished' ? m.status === 'finished' : m.status !== 'finished'))
		)
	);

	/** Abschnitte: laufende Spiele zuerst, danach nach geplanter Uhrzeit. Ergebnisse: neueste zuerst. */
	const sections = $derived.by(() => {
		const out: { key: string; title: string; live?: boolean; items: MatchRow[] }[] = [];
		if (status === 'finished') {
			const items = [...list].sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''));
			return items.length ? [{ key: 'done', title: 'Neueste zuerst', items }] : [];
		}
		const live = list.filter((m) => m.status === 'live').sort((a, b) => (a.board ?? 0) - (b.board ?? 0));
		if (live.length) out.push({ key: 'live', title: 'Läuft gerade', live: true, items: live });
		const rest = list
			.filter((m) => m.status !== 'live')
			.sort((a, b) => start(a) - start(b) || (a.board ?? 0) - (b.board ?? 0));
		for (const m of rest) {
			const t = formatTime(plannedStart(m, store.data.settings, all)) || 'Ohne Uhrzeit';
			const last = out[out.length - 1];
			if (last && last.key === t) last.items.push(m);
			else out.push({ key: t, title: t === 'Ohne Uhrzeit' ? t : `${t} Uhr`, items: [m] });
		}
		return out;
	});
	const dateLabel = $derived.by(() => {
		const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(store.data.settings.event_date ?? '');
		return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : '';
	});
</script>

<h2 class="page-title">Spielplan</h2>
{#if all.length === 0}
	<p class="muted">Der Spielplan ist noch nicht erstellt.</p>
{:else}
	<div class="filters">
		<Chips
			label="Status"
			value={status}
			onselect={(v) => setParams({ s: v })}
			items={[
				{ value: 'open', label: `Offen ${count((m) => m.status !== 'finished')}` },
				{ value: 'finished', label: `Ergebnisse ${count((m) => m.status === 'finished')}` },
				{ value: 'all', label: 'Alle' }
			]}
		/>
		<Chips
			label="Scheibe"
			value={board}
			onselect={(v) => setParams({ b: v === '0' ? null : v })}
			items={[
				{ value: '0', label: 'Alle Scheiben' },
				...Array.from({ length: BOARD_COUNT }, (_, i) => ({ value: String(i + 1), label: `Scheibe ${i + 1}` }))
			]}
		/>
	</div>

	{#each sections as s (s.key)}
		<section>
			<h3 class:live={s.live}>{#if s.live}<span class="live-dot"></span>{/if}{s.title}</h3>
			<div class="cards">
				{#each s.items as m (m.id)}<MatchCard match={m} showQueue />{/each}
			</div>
		</section>
	{:else}
		<p class="muted">{status === 'finished' ? 'Noch keine Ergebnisse.' : 'Hier sind alle Spiele gespielt.'}</p>
	{/each}

	<p class="muted note">
		{dateLabel ? `${dateLabel}, ` : ''}Beginn {store.data.settings.start_time} Uhr. Die Uhrzeiten sind ein Richtwert: Gespielt wird,
		sobald die Scheibe frei ist.
	</p>
{/if}

<style>
	.filters {
		display: grid;
		/* minmax(0, …): sonst drückt die wischbare Leiste die Seite breiter als das Handy */
		grid-template-columns: minmax(0, 1fr);
		gap: 0.4rem;
		margin-bottom: 1rem;
	}
	section {
		margin-bottom: 1.4rem;
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--text-2);
	}
	h3.live {
		color: var(--text);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: 0.6rem;
	}
	.note {
		font-size: 0.9rem;
	}
</style>
