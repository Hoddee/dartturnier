/**
 * Hält den Bildschirm wach (Screen Wake Lock API), solange die Seite sichtbar ist.
 * Wird beim Zurückkehren in den Tab automatisch neu angefordert. Gibt eine Aufräumfunktion zurück.
 */
export function keepAwake(): () => void {
	type Lock = { release: () => Promise<void> };
	const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
	if (!wl) return () => {};
	let lock: Lock | null = null;
	const request = async () => {
		try {
			lock = await wl.request('screen');
		} catch {
			/* z. B. Energiesparmodus – nicht schlimm */
		}
	};
	void request();
	const onVis = () => {
		if (document.visibilityState === 'visible') void request();
	};
	document.addEventListener('visibilitychange', onVis);
	return () => {
		document.removeEventListener('visibilitychange', onVis);
		void lock?.release();
	};
}
