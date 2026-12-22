/**
 * Spielerfotos: Laden, Ausschnitt berechnen, Speichern als kleines JPEG.
 * Der Ausschnitt ist ein Kreis, weil Fotos überall rund erscheinen. Dadurch bleibt er auch
 * beim Drehen immer im Bild, ohne dass nachgezoomt werden muss.
 */
import { searchKey } from '../logic/derive';

/** Kantenlänge des gespeicherten Bildes: scharf auf dem TV, trotzdem nur rund 20–50 KB. */
export const PHOTO_SIZE = 400;
const QUALITY = 0.85;
/** Größere Fotos werden vor dem Bearbeiten verkleinert, damit das Handy flüssig bleibt. */
const WORK_SIZE = 2000;
export const MAX_ZOOM = 5;

export interface Crop {
	/** Bildpunkt in der Kreismitte */
	x: number;
	y: number;
	/** 1 = Kreis füllt die kurze Bildseite */
	zoom: number;
	/** Drehung im Uhrzeigersinn in Grad */
	deg: number;
}
interface Size {
	width: number;
	height: number;
}

/** Radius des Kreises in Bildpunkten. */
const radius = (img: Size, zoom: number) => Math.min(img.width, img.height) / 2 / zoom;
const between = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Hält den Kreis vollständig im Bild. */
export function clampCrop(img: Size, c: Crop): Crop {
	const zoom = between(c.zoom, 1, MAX_ZOOM);
	const r = radius(img, zoom);
	return { zoom, deg: c.deg, x: between(c.x, r, img.width - r), y: between(c.y, r, img.height - r) };
}

/** Startausschnitt: bei Hochformat etwas weiter oben, damit der Kopf drin bleibt. */
export function initialCrop(img: Size): Crop {
	const free = img.height - 2 * radius(img, 1);
	return { zoom: 1, deg: 0, x: img.width / 2, y: radius(img, 1) + free * 0.25 };
}

/** Strecke auf dem Bildschirm (Kreisdurchmesser = `frame`) in Bildpunkte umrechnen. */
function toImage(img: Size, c: Crop, frame: number, dx: number, dy: number): [number, number] {
	const k = (2 * radius(img, c.zoom)) / frame;
	const a = (c.deg * Math.PI) / 180;
	return [(dx * Math.cos(a) + dy * Math.sin(a)) * k, (dy * Math.cos(a) - dx * Math.sin(a)) * k];
}

/** Bild mit dem Finger verschieben. */
export function panCrop(img: Size, c: Crop, frame: number, dx: number, dy: number): Crop {
	const [ix, iy] = toImage(img, c, frame, dx, dy);
	return clampCrop(img, { ...c, x: c.x - ix, y: c.y - iy });
}

/** Zoomen, sodass die Stelle unter Finger oder Maus (Abstand zur Mitte) liegen bleibt. */
export function zoomCrop(img: Size, c: Crop, zoom: number, frame: number, ax = 0, ay = 0): Crop {
	const next = { ...c, zoom: between(zoom, 1, MAX_ZOOM) };
	const [bx, by] = toImage(img, c, frame, ax, ay);
	const [nx, ny] = toImage(img, next, frame, ax, ay);
	return clampCrop(img, { ...next, x: c.x + bx - nx, y: c.y + by - ny });
}

/** Zeichnet den Ausschnitt. `frame` ist der Kreisdurchmesser, der Kreis sitzt mittig in der Fläche. */
export function drawCrop(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, c: Crop, frame: number) {
	const { width, height } = ctx.canvas;
	ctx.save();
	ctx.fillStyle = '#25365e';
	ctx.fillRect(0, 0, width, height);
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.translate(width / 2, height / 2);
	ctx.rotate((c.deg * Math.PI) / 180);
	const k = frame / (2 * radius(img, c.zoom));
	ctx.scale(k, k);
	ctx.drawImage(img, -c.x, -c.y);
	ctx.restore();
}

/** Liest eine Bilddatei ein (Drehung aus der Kamera wird berücksichtigt) und verkleinert sie bei Bedarf. */
export async function loadPhoto(file: Blob): Promise<HTMLCanvasElement> {
	const url = URL.createObjectURL(file);
	try {
		const img = await new Promise<HTMLImageElement>((resolve, reject) => {
			const i = new Image();
			i.onload = () => resolve(i);
			i.onerror = () =>
				reject(new Error('Dieses Bild kann der Browser nicht lesen. HEIC-Fotos vom iPhone bitte direkt am iPhone hochladen oder vorher als JPG speichern.'));
			i.src = url;
		});
		const k = Math.min(1, WORK_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
		canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Bildbearbeitung wird von diesem Browser nicht unterstützt');
		ctx.fillStyle = '#fff'; // durchsichtige PNGs
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
		return canvas;
	} finally {
		URL.revokeObjectURL(url);
	}
}

export function cropToJpeg(img: HTMLCanvasElement, c: Crop): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = PHOTO_SIZE;
	drawCrop(canvas.getContext('2d')!, img, c, PHOTO_SIZE);
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden'))), 'image/jpeg', QUALITY)
	);
}

/** Bilddateien aus Dateiauswahl, Drag & Drop oder Zwischenablage. */
export function imageFiles(list: FileList | null | undefined): File[] {
	return [...(list ?? [])].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif|gif)$/i.test(f.name));
}

/**
 * Errät den Spieler aus dem Dateinamen ("anna-weber.jpg", "Weber Anna 2.png", "anna.jpg").
 * Nur bei eindeutigem Treffer, sonst null.
 */
export function guessPlayer(fileName: string, players: { id: string; name: string }[]): string | null {
	const words = (s: string) => searchKey(s).split(/[^a-z]+/).filter((w) => w.length > 1);
	const file = new Set(words(fileName.normalize('NFC').replace(/\.\w+$/, '')));
	const only = (hits: { id: string }[]) => (hits.length === 1 ? hits[0].id : null);
	const full = players.filter((p) => words(p.name).length > 0 && words(p.name).every((w) => file.has(w)));
	if (full.length) return only(full);
	return only(players.filter((p) => words(p.name).some((w) => file.has(w))));
}
