/** Gerade beendete Spiele bleiben auf TV und Live-Seite eine Weile mit Ergebnis stehen. */
import type { MatchRow } from '$lib/db-types';

const HOLD_MS = 20000;

class Holds {
	/** Scheibe → Spiel, das noch gezeigt wird */
	byBoard = $state<Record<number, string>>({});
	#seen = new Map<string, string>();
	#timers = new Map<number, ReturnType<typeof setTimeout>>();

	/** Bei jeder Änderung der Spiele aufrufen (macht das Grundlayout). */
	track(matches: MatchRow[]) {
		for (const m of matches) {
			const before = this.#seen.get(m.id);
			this.#seen.set(m.id, m.status);
			if (!m.board) continue;
			if (before === 'live' && m.status === 'finished') this.#hold(m.board, m.id);
			else if (before === 'finished' && m.status !== 'finished') this.#release(m.board, m.id); // am Tablet rückgängig gemacht
		}
	}

	#hold(board: number, id: string) {
		clearTimeout(this.#timers.get(board));
		this.byBoard[board] = id;
		this.#timers.set(board, setTimeout(() => this.#release(board, id), HOLD_MS));
	}

	#release(board: number, id: string) {
		if (this.byBoard[board] === id) delete this.byBoard[board];
	}
}

export const holds = new Holds();
