import { describe, expect, it } from 'vitest';
import { LIVE_URL, qrCode, qrSvg } from './qr';

describe('QR-Code', () => {
	it('hat vier Module hellen Rand und passt als SVG', () => {
		const q = qrCode(LIVE_URL);
		const cells = [...q.path.matchAll(/M(\d+) (\d+)h1/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
		expect(Math.min(...cells)).toBe(4);
		expect(Math.max(...cells)).toBe(q.size - 5);
		expect(qrSvg(q)).toContain(`viewBox="0 0 ${q.size} ${q.size}"`);
	});
});
