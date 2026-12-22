/** Geometrie der Dartscheibe (Einheiten = mm, Mittelpunkt 0/0). */
import type { Dart } from '../engine/types';

export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** Doppel- und Triple-Ring sind etwas breiter als in echt, damit man sie von weitem erkennt. */
export const R = { bull: 8, outer: 19, t0: 94, t1: 107, d0: 157, d1: 170 };

const pt = (r: number, deg: number) => {
	const a = ((deg - 90) * Math.PI) / 180;
	return [r * Math.cos(a), r * Math.sin(a)] as const;
};

/** Ringstück eines Zahlenfelds zwischen zwei Radien. */
export function wedge(index: number, r0: number, r1: number): string {
	const a = index * 18 - 9;
	const b = a + 18;
	const f = ([x, y]: readonly [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
	return `M${f(pt(r0, a))}L${f(pt(r1, a))}A${r1} ${r1} 0 0 1 ${f(pt(r1, b))}L${f(pt(r0, b))}A${r0} ${r0} 0 0 0 ${f(pt(r0, a))}Z`;
}

export function bed(d: Dart): [number, number] {
	if (d.multiplier === 3) return [R.t0, R.t1];
	if (d.multiplier === 2) return [R.d0, R.d1];
	return [R.t1, R.d0];
}

/** Wo der Dart steckt. Mehrere Darts im selben Feld stecken nebeneinander. */
export function landing(darts: Dart[], i: number): { x: number; y: number } {
	const d = darts[i];
	const same = (x: Dart) => x.segment === d.segment && x.multiplier === d.multiplier;
	const nth = darts.slice(0, i).filter(same).length;
	const spread = darts.filter(same).length > 1 ? [-5.2, 4.8, 0][nth] : 0;
	if (d.segment === 25) {
		const [x, y] = pt(d.multiplier === 2 ? 3 : 13.5, 40 + nth * 130);
		return { x, y };
	}
	if (d.segment === 0) {
		const [x, y] = pt(192, 60);
		return { x, y };
	}
	const [r0, r1] = bed(d);
	const [x, y] = pt((r0 + r1) / 2 + (nth === 2 ? 1.5 : 0), ORDER.indexOf(d.segment) * 18 + spread);
	return { x, y };
}
