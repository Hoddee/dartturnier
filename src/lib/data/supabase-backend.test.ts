import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupabaseBackend } from './supabase-backend';

/** Kleiner PostgREST-Ersatz: beantwortet die Lesezugriffe von loadAll und zählt mit. */
function fakeServer() {
	const matches: Record<string, unknown>[] = [];
	const darts: { match_id: string; seq: number; segment: number; multiplier: number }[] = [];
	const asked: string[][] = [];
	vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		const table = url.pathname.split('/').pop();
		let rows: unknown[] = [];
		if (table === 'matches') rows = matches;
		if (table === 'darts') {
			const ids = url.searchParams.get('match_id')!.replace(/^in\.\(|\)$/g, '').replace(/"/g, '').split(',');
			const from = Number(url.searchParams.get('offset') ?? 0);
			if (from === 0) asked.push(ids);
			rows = darts.filter((d) => ids.includes(d.match_id)).slice(from, from + Number(url.searchParams.get('limit')));
		}
		return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } });
	});
	const add = (id: string, status: string, n: number, finished_at: string | null = null) => {
		matches.push({ id, status, finished_at });
		for (let seq = 1; seq <= n; seq++) darts.push({ match_id: id, seq, segment: 20, multiplier: 1 });
	};
	return { matches, darts, asked, add };
}

afterEach(() => vi.unstubAllGlobals());

describe('Darts laden', () => {
	it('lädt alles beim ersten Mal, danach nur laufende und geänderte Spiele', async () => {
		const s = fakeServer();
		for (let i = 1; i <= 6; i++) s.add(`A-${i}`, 'finished', 300, `t${i}`); // > 1000 Darts pro Block: mehrere Seiten
		s.add('B-1', 'live', 10);
		s.add('B-2', 'scheduled', 0);
		const be = new SupabaseBackend('http://localhost:1', 'key');

		expect((await be.loadAll()).darts).toHaveLength(1810);
		expect(s.asked.flat().sort()).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'B-1']);

		s.asked.length = 0;
		s.darts.push({ match_id: 'B-1', seq: 11, segment: 5, multiplier: 1 });
		expect((await be.loadAll()).darts).toHaveLength(1811);
		expect(s.asked).toEqual([['B-1']]);

		// A-1 korrigiert (neues finished_at), A-2 zurückgesetzt
		s.asked.length = 0;
		s.matches[0].finished_at = 'neu';
		s.darts.splice(0, 1);
		Object.assign(s.matches[1], { status: 'scheduled', finished_at: null });
		expect((await be.loadAll()).darts).toHaveLength(1510);
		expect(s.asked.flat().sort()).toEqual(['A-1', 'B-1']);
	});
});
