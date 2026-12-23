/**
 * Vollbild für Android-Tablets an der Scheibe: blendet Statusleiste und Android-Tasten aus.
 *
 * Der Browser erlaubt das nur direkt nach einem Tipp. Deshalb schaltet der nächste Tipp ein,
 * auch nachdem jemand das Vollbild mit „Zurück“ verlassen hat. iPads bleiben außen vor:
 * Dort gibt es keine Tasten, dafür läge ein Schließen-Kreuz über der Anzeige.
 */
const OFF_KEY = 'dart-fullscreen-off';

export class Fullscreen {
	readonly available =
		typeof document !== 'undefined' &&
		document.fullscreenEnabled === true &&
		window.matchMedia('(any-pointer: coarse)').matches &&
		!/iPad|iPhone|Macintosh/.test(navigator.userAgent);
	wanted = $state(this.available && localStorage.getItem(OFF_KEY) !== '1');

	/** Bei jedem Tipp aufrufen. */
	enter = () => {
		if (this.wanted && !document.fullscreenElement) {
			document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
		}
	};

	toggle = () => {
		this.wanted = !this.wanted;
		if (this.wanted) localStorage.removeItem(OFF_KEY);
		else localStorage.setItem(OFF_KEY, '1');
		if (this.wanted) this.enter();
		else this.leave();
	};

	leave = () => {
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
	};
}
