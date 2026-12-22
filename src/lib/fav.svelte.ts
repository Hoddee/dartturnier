/** „Mein Spieler“: gemerkter Spieler, bleibt auf dem Gerät gespeichert. */
import { browser } from '$app/environment';

const KEY = 'dt-fav-player';

function read(): string {
	if (!browser) return '';
	try {
		return localStorage.getItem(KEY) ?? '';
	} catch {
		return ''; // privater Modus
	}
}

class Fav {
	id = $state(read());

	set(id: string) {
		this.id = id;
		try {
			if (id) localStorage.setItem(KEY, id);
			else localStorage.removeItem(KEY);
		} catch {
			/* privater Modus */
		}
	}
}

export const fav = new Fav();
