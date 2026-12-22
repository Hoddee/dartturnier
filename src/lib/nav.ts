/** Navigation innerhalb der App: Zurück-Verhalten und Filter in der Adresse. */
import { goto } from '$app/navigation';
import { page } from '$app/state';

let internal = 0;

/** Wird vom Root-Layout nach jedem Seitenwechsel gemeldet. */
export function countNavigation(type: string, delta?: number) {
	if (type === 'popstate') internal = Math.max(0, internal + (delta ?? -1));
	else internal++;
}

/** Gab es in dieser Sitzung schon eine Seite davor? (sonst wurde der Link direkt geöffnet) */
export const canGoBack = () => internal > 0;

/** Filter in der Adresse merken, damit "Zurück" wieder genau dieselbe Ansicht zeigt. */
export function setParams(patch: Record<string, string | null>) {
	const q = new URLSearchParams(page.url.searchParams);
	for (const [k, v] of Object.entries(patch)) {
		if (v === null) q.delete(k);
		else q.set(k, v);
	}
	const s = q.toString();
	void goto(s ? `?${s}` : page.url.pathname, { replaceState: true, noScroll: true, keepFocus: true });
}
