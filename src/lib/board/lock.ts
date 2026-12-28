/**
 * Sperrt Zoomen (zwei Finger, Doppeltipp) und das Kontextmenü, solange eine Zählerseite offen ist.
 * iPads beachten die Zoomgrenze im Viewport nicht immer, deshalb werden die Gesten selbst abgefangen.
 * Mit `still` lässt sich die Seite auch nicht mehr verschieben.
 */
export function lockGestures({ still = false } = {}): () => void {
	const root = document.documentElement;
	const block = (e: Event) => {
		if (e.cancelable) e.preventDefault();
	};
	// Bei einem Finger nicht eingreifen: iPads verwerfen sonst Tipps, die leicht verrutschen
	const move = (e: TouchEvent) => {
		if (e.cancelable && e.touches.length > 1) e.preventDefault();
	};
	const kinds = ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu'];
	for (const k of kinds) document.addEventListener(k, block, { passive: false });
	document.addEventListener('touchmove', move, { passive: false });
	const cls = still ? 'still' : 'nozoom';
	root.classList.add(cls);
	const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
	const before = viewport?.content;
	if (viewport) viewport.content = `${before}, maximum-scale=1, user-scalable=no`;
	return () => {
		for (const k of kinds) document.removeEventListener(k, block);
		document.removeEventListener('touchmove', move);
		root.classList.remove(cls);
		if (viewport && before) viewport.content = before;
	};
}
