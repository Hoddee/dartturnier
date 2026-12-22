/** QR-Code zur Live-Seite: als SVG-Pfad zum Drucken und als Bilddatei zum Herunterladen. */
import { encode } from 'uqr';

/** Adresse der Live-Seite. Steht auf Papier, deshalb fest und nicht aus der aktuellen Adresszeile. */
export const LIVE_URL = 'https://dartturnier.vercel.app';

/** Heller Rand in Modulen; vier verlangt die QR-Norm, damit jede Kamera den Code findet. */
const BORDER = 4;

export interface Qr {
	size: number;
	path: string;
}

/** Fehlerkorrektur Q: bleibt auch mit Knick oder Fleck lesbar. */
export function qrCode(text: string): Qr {
	const { data, size } = encode(text, { ecc: 'Q', border: BORDER });
	let path = '';
	data.forEach((row, y) => row.forEach((on, x) => on && (path += `M${x} ${y}h1v1h-1z`)));
	return { size, path };
}

export function qrSvg(q: Qr): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${q.size} ${q.size}" width="1000" height="1000" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${q.size}v${q.size}H0z"/><path d="${q.path}"/></svg>`;
}

/** PNG in ganzen Pixeln pro Modul (mindestens 2000 px breit), damit die Kanten scharf bleiben. */
export function qrPng(q: Qr): Promise<Blob> {
	const scale = Math.ceil(2000 / q.size);
	const c = document.createElement('canvas');
	c.width = c.height = q.size * scale;
	const ctx = c.getContext('2d')!;
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, c.width, c.height);
	ctx.scale(scale, scale);
	ctx.fillStyle = '#000';
	ctx.fill(new Path2D(q.path));
	return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Bild konnte nicht erstellt werden'))), 'image/png'));
}

export function download(blob: Blob, name: string) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
