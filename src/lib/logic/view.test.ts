import { describe, expect, it } from 'vitest';
import { bed, landing, ORDER } from '../fx/board';
import { parseDart } from '../engine/dart';
import type { MatchRow } from '../db-types';
import { beforeText, matchesBefore, matchesSearch } from './derive';

describe('Spielersuche', () => {
	it('findet Umlaute in jeder Schreibweise', () => {
		for (const q of ['krüg', 'KRUEG', 'krug', 'ben kr', 'kr ben', ' ben ']) expect(matchesSearch('Ben Krüger', q), q).toBe(true);
		expect(matchesSearch('Ben Krüger', 'anna')).toBe(false);
	});
});

describe('Spiele davor', () => {
	const m = (id: string, queue_index: number, status: string, board = 1) => ({ id, queue_index, status, board }) as MatchRow;
	const list = [m('a', 0, 'finished'), m('b', 1, 'live'), m('c', 2, 'scheduled'), m('d', 3, 'scheduled'), m('x', 0, 'scheduled', 2)];
	it('zählt nur offene Spiele derselben Scheibe', () => {
		expect(list.map((x) => matchesBefore(x, list))).toEqual([null, null, 1, 2, 0]);
		expect(beforeText(0)).toBe('als Nächstes dran');
	});
});

describe('Einschlag auf der Dartscheibe', () => {
	it('liegt für jeden Dart im richtigen Feld', () => {
		for (const n of ORDER)
			for (const p of ['S', 'D', 'T']) {
				const d = parseDart(`${p}${n}`);
				for (const i of [0, 1, 2]) {
					const { x, y } = landing([d, d, d], i);
					const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 369) % 360;
					expect(ORDER[Math.floor(deg / 18)]).toBe(n);
					const [r0, r1] = bed(d);
					expect(Math.hypot(x, y)).toBeGreaterThan(r0);
					expect(Math.hypot(x, y)).toBeLessThan(r1);
				}
			}
	});
});
