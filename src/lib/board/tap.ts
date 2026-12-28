/**
 * Tipp zählt sofort beim Berühren, nicht erst beim Loslassen. So geht nichts verloren, wenn der
 * Finger etwas verrutscht oder schon der nächste aufliegt.
 *
 * Der nachgereichte Klick des Browsers wird unterdrückt: Er könnte sonst auf einem Knopf landen,
 * der erst durch diesen Tipp erschienen ist. Tastatur und Vorlesefunktion (detail 0) gehen weiter.
 */
export function tap(node: HTMLButtonElement, action: () => void) {
	let run = action;
	const down = (e: PointerEvent) => {
		if (node.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
		run();
	};
	const click = (e: MouseEvent) => {
		if (e.detail === 0 && !node.disabled) run();
	};
	const end = (e: TouchEvent) => {
		if (e.cancelable) e.preventDefault();
	};
	node.addEventListener('pointerdown', down);
	node.addEventListener('click', click);
	node.addEventListener('touchend', end, { passive: false });
	return {
		update(next: () => void) {
			run = next;
		},
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('click', click);
			// touchend bleibt: Der Finger liegt oft noch auf, wenn der Knopf verschwindet
		}
	};
}
