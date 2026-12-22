/**
 * Kleine Partikel-Engine auf Canvas (Funken und Konfetti) für die Einblendungen.
 * Läuft nur, solange etwas zu sehen ist, und begrenzt die Auflösung, damit auch
 * schwächere Fernseher-Browser flüssig bleiben.
 */
interface Particle {
	kind: 'spark' | 'confetti';
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	color: string;
	life: number;
	age: number;
	rot: number;
	spin: number;
	/** Schaukeln beim Fallen */
	sway: number;
}

const MAX = 320;
const between = (a: number, b: number) => a + Math.random() * (b - a);

export class Particles {
	private ctx: CanvasRenderingContext2D | null;
	private list: Particle[] = [];
	private raf = 0;
	private last = 0;
	private w = 0;
	private h = 0;

	constructor(canvas: HTMLCanvasElement) {
		const r = canvas.getBoundingClientRect();
		this.w = r.width;
		this.h = r.height;
		const dpr = Math.min(window.devicePixelRatio || 1, 1600 / Math.max(1, r.width), 2);
		canvas.width = Math.round(r.width * dpr);
		canvas.height = Math.round(r.height * dpr);
		this.ctx = canvas.getContext('2d');
		this.ctx?.scale(dpr, dpr);
	}

	/** Funken von einem Punkt nach außen. x/y und power relativ zur Fläche (0..1). */
	burst(x: number, y: number, count: number, colors: string[], power = 1) {
		const base = Math.max(this.w, this.h * 1.2) * power;
		for (let i = 0; i < count; i++) {
			const a = Math.random() * Math.PI * 2;
			const v = base * between(0.15, 0.95);
			this.push({
				kind: 'spark',
				x: x * this.w,
				y: y * this.h,
				vx: Math.cos(a) * v,
				vy: Math.sin(a) * v,
				size: Math.max(1.5, this.w * between(0.0009, 0.0024)),
				color: colors[i % colors.length],
				life: between(0.5, 1.3),
				sway: 0
			});
		}
		this.run();
	}

	/** Konfetti-Kanone: schießt von (x, y) in Richtung angle (Grad, 0 = rechts, -90 = oben). */
	cannon(x: number, y: number, angle: number, count: number, colors: string[]) {
		for (let i = 0; i < count; i++) {
			const a = ((angle + between(-22, 22)) * Math.PI) / 180;
			const v = this.h * between(1.4, 3.1);
			this.push({
				kind: 'confetti',
				x: x * this.w,
				y: y * this.h,
				vx: Math.cos(a) * v,
				vy: Math.sin(a) * v,
				size: Math.max(5, this.h * between(0.009, 0.018)),
				color: colors[i % colors.length],
				life: between(2.6, 4.4),
				sway: between(1, 4)
			});
		}
		this.run();
	}

	stop() {
		cancelAnimationFrame(this.raf);
		this.raf = 0;
		this.list = [];
	}

	private push(p: Omit<Particle, 'age' | 'rot' | 'spin'>) {
		if (this.list.length >= MAX) this.list.shift();
		this.list.push({ ...p, age: 0, rot: Math.random() * 6, spin: between(-9, 9) });
	}

	private run() {
		if (this.raf || !this.ctx) return;
		this.last = performance.now();
		this.raf = requestAnimationFrame(this.frame);
	}

	private frame = (t: number) => {
		const ctx = this.ctx!;
		const dt = Math.min(0.05, (t - this.last) / 1000);
		this.last = t;
		ctx.clearRect(0, 0, this.w, this.h);
		this.list = this.list.filter((p) => (p.age += dt) < p.life && p.y < this.h * 1.1);

		for (const p of this.list) {
			const spark = p.kind === 'spark';
			const drag = Math.exp(-(spark ? 2.6 : 1.9) * dt);
			p.vx *= drag;
			p.vy = p.vy * drag + this.h * (spark ? 0.35 : 0.75) * dt;
			p.x += p.vx * dt + (spark ? 0 : Math.sin(p.age * p.sway + p.rot) * this.w * 0.03 * dt);
			p.y += p.vy * dt;
			ctx.globalAlpha = Math.min(1, (p.life - p.age) / (p.life * 0.4));
			if (spark) {
				// Leuchtspur entlang der Flugrichtung
				ctx.strokeStyle = p.color;
				ctx.lineWidth = p.size;
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.moveTo(p.x, p.y);
				ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
				ctx.stroke();
			} else {
				p.rot += p.spin * dt;
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(p.rot);
				ctx.scale(1, Math.cos(p.age * 7 + p.sway)); // dreht sich im Raum
				ctx.fillStyle = p.color;
				ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
				ctx.restore();
			}
		}
		ctx.globalAlpha = 1;
		this.raf = this.list.length ? requestAnimationFrame(this.frame) : 0;
	};
}
