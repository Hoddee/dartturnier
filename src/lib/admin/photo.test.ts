import { describe, expect, it } from 'vitest';
import { clampCrop, guessPlayer, initialCrop, panCrop, zoomCrop } from './photo';

const portrait = { width: 1000, height: 2000 };

describe('Fotoausschnitt', () => {
	it('bleibt immer im Bild', () => {
		const c = initialCrop(portrait);
		expect(c).toMatchObject({ x: 500, y: 750, zoom: 1 });
		expect(panCrop(portrait, c, 300, 9999, 9999)).toMatchObject({ x: 500, y: 500 });
		expect(panCrop(portrait, c, 300, -9999, -9999)).toMatchObject({ x: 500, y: 1500 });
		expect(clampCrop(portrait, { x: 0, y: 0, zoom: 99, deg: 0 })).toMatchObject({ x: 100, y: 100, zoom: 5 });
	});

	it('folgt dem Finger, auch gedreht', () => {
		const c = { x: 500, y: 1000, zoom: 2, deg: 0 };
		// Kreis 250 px breit = 500 Bildpunkte: 10 px Finger = 20 Bildpunkte
		expect(panCrop(portrait, c, 250, 10, 0)).toMatchObject({ x: 480, y: 1000 });
		const r = panCrop(portrait, { ...c, deg: 90 }, 250, 10, 0);
		expect(r.x).toBeCloseTo(500);
		expect(r.y).toBeCloseTo(1020);
	});

	it('zoomt auf die Stelle unter dem Finger', () => {
		const c = { x: 500, y: 1000, zoom: 2, deg: 0 };
		const z = zoomCrop(portrait, c, 4, 250, 50, 0);
		// Stelle vorher: 500 + 50·2 = 600, nachher: x + 50·1
		expect(z.x + 50).toBeCloseTo(600);
	});
});

describe('Spieler aus dem Dateinamen', () => {
	const players = ['Anna Weber', 'Jürgen Müller', 'Max Müller', 'Finn'].map((name) => ({ id: name, name }));
	it('erkennt eindeutige Namen', () => {
		expect(guessPlayer('anna-weber.jpg', players)).toBe('Anna Weber');
		expect(guessPlayer('Weber_Anna (2).PNG', players)).toBe('Anna Weber');
		expect(guessPlayer('juergen mueller.jpeg', players)).toBe('Jürgen Müller');
		expect(guessPlayer('Jürgen.jpg'.normalize('NFD'), players)).toBe('Jürgen Müller');
		expect(guessPlayer('finn_neu.webp', players)).toBe('Finn');
	});
	it('rät nicht bei Mehrdeutigkeit', () => {
		expect(guessPlayer('müller.jpg', players)).toBeNull();
		expect(guessPlayer('IMG_1234.jpg', players)).toBeNull();
	});
});
