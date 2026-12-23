# Dart-Turnier · SC Fornsbach × Milchhäusle

Turnier-Software für 32 Spieler und 4 Scheiben: Tablet-Eingabe an jeder Scheibe, Live-Seite für alle, TV-Ansicht und Turnierleitung. Alles läuft im Browser, die Daten liegen in Supabase und aktualisieren sich live.

| Adresse | Für wen | Was |
|---|---|---|
| `/` | alle (öffentlich) | Startmenü: Spielersuche, „Mein Spieler“, Kacheln zu allen Bereichen, laufende Spiele, Siegertreppchen nach dem Finale. Am Handy zusätzlich eine feste Leiste unten |
| `/live` | alle | Die 4 Scheiben live, was danach kommt, letzte Ergebnisse |
| `/spielplan`, `/tabellen`, `/ko`, `/statistik` | alle | Spielplan (Filter nach Status und Scheibe), Gruppen mit Tabelle und Spielen, KO-Runde (Handy: Runde für Runde, sonst Turnierbaum), Bestwerte |
| `/spiel/…` | alle | Ein Spiel im Detail: Live-Stand, Verlauf jedes Legs, Vergleich beider Spieler. Jedes Spiel auf der Seite ist antippbar |
| `/spieler`, `/spieler/…` | alle | Spielersuche; Profil mit kommenden Spielen, Ergebnissen und Statistik |
| `/tv` | Fernseher | Im Wechsel: Live-Fokus mit den laufenden Spielen groß (30 s), alle Gruppentabellen bzw. KO-Baum, nächste Spiele, Bestwerte; die 4 Scheiben laufen dabei oben als Leiste weiter. Ab dem Halbfinale größere Boards, beim Finale eine eigene Bühne, danach Siegerehrung mit Treppchen |
| `/board` | Tablets | Scheibe einrichten, danach Eingabe unter `/board/1` bis `/board/4` |
| `/admin` | Turnierleitung | Spieler, Gruppen, Spielplan, Spiele, Einstellungen |
| `/druck` | Turnierleitung | A4-Blätter zum Ausfüllen von Hand (Spielplan auf einer Seite, Spielzettel je Scheibe, Gruppentabellen, KO-Baum; A4 oder A3, mit Feldern zum Eintragen oder nur Paarungen) und QR-Code zur Live-Seite als Plakat, Tischkarten, PNG oder SVG. Adresse im Code: `src/lib/print/qr.ts` |

## Turnierablauf

- **28.12., Beginn 14:00 Uhr**, Finale geplant um **22:00 Uhr** (Zeiten unter Admin → Einstellungen → Zeitplan).
- Legs: Gruppenphase und Achtelfinale First to 3, Viertelfinale 4, Halbfinale 5, Spiel um Platz 3 5, Finale 6.
- **Zähler:** In der Gruppe zählt immer ein Gruppenmitglied, das gerade nicht spielt (fair verteilt: zwei Spieler zweimal, zwei einmal, möglichst nie direkt vor dem eigenen Spiel). Achtelfinale: Spieler der zweiten Welle zählen die erste, die Verlierer der ersten Welle zählen die zweite. Ab dem Viertelfinale ist der Zähler offen und kann unter Admin → Spiele eingetragen werden. Der Zähler gibt die Darts am Tablet ein.
- **Einblendungen:** Bei 180ern und High Finishes ab 100 fliegen die geworfenen Darts auf dem TV in ihre echten Felder, dann schlägt die Zahl ein. Auf der Live-Seite läuft das klein als Karte. Zum Ansehen `/tv?test=180` oder `/tv?test=finish` öffnen.
- **Spielende:** Das Ergebnis bleibt auf TV und Live-Seite 20 Sekunden stehen; das Tablet springt nach 30 Sekunden automatisch zum nächsten Spiel.
- **Bildschirm bleibt an:** Tablets und TV halten den Bildschirm wach (Wake Lock), solange die Seite offen ist.
- **Spielerfotos:** Admin → Spieler, auf den Kreis neben dem Namen tippen, dann verschieben, zoomen und drehen. Am Computer auch per Drag & Drop oder Einfügen; bei „Mehrere Fotos hinzufügen“ wird der Spieler am Dateinamen erkannt. Gespeichert werden 400 × 400 Pixel (Supabase Storage, Bucket `player-photos`).

## 1. Supabase einrichten

Das Projekt **Dartturnier_Software** (`https://ukqddtrmxxughmtrcjqr.supabase.co`) ist eingerichtet: alle Migrationen aus `supabase/migrations/` sind ausgeführt, die Board-PIN ist gesetzt (sie steht absichtlich nicht hier).

Für ein neues Projekt die Dateien in `supabase/migrations/` der Reihe nach im **SQL Editor** ausführen.

Danach in Supabase von Hand (geht nicht per SQL):
1. **Authentication → Sign In / Providers:** „Allow new users to sign up“ ausschalten. Sonst kann sich jeder registrieren und hätte Admin-Rechte.
2. **Authentication → Users → Add user:** Admin-Account mit „Auto Confirm User“ anlegen.

## 2. Lokal starten

```bash
npm install
npm run dev
```

Dann `http://localhost:5173` öffnen. Mit deiner `.env` (Supabase-URL und anon-Key) arbeitet die App mit der echten Datenbank.

**Demo-Modus:** Ohne `.env`, oder mit `?demo=1` am Ende der Adresse, läuft alles nur im Browser (Board-PIN `demo`, Login mit beliebigen Daten). Unter Admin → Spielplan gibt es dann Knöpfe, die Spiele automatisch durchsimulieren. Mit `?demo=0` geht es zurück zur echten Datenbank.

## 3. Online stellen (Vercel, kostenlos)

Damit iPads, Handys und der Fernseher die Seite erreichen, muss sie im Internet stehen.

1. Projekt in ein GitHub-Repository hochladen (die `.env` bleibt draußen, das regelt `.gitignore`).
2. Auf vercel.com mit GitHub anmelden, **Add New → Project**, das Repository auswählen. Vercel erkennt SvelteKit automatisch.
3. Unter **Environment Variables** eintragen:
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_ANON_KEY`
4. **Deploy**. Nach ein bis zwei Minuten hast du eine Adresse wie `dart-turnier.vercel.app`. Jeder spätere Push auf GitHub wird automatisch veröffentlicht.

Andere Anbieter (Netlify, Cloudflare Pages) funktionieren genauso.

## 4. Vorbereitung vor dem Turnier

1. **Admin-Login:** `/admin` mit dem Account aus Supabase (Authentication → Users).
2. **Spieler:** 32 Namen einfügen, ein Name pro Zeile. Doppelte Namen werden angezeigt.
3. **Gruppen:** Spieler per Drag & Drop in die Gruppen ziehen (oder antippen und Gruppe antippen), „Rest zufällig auslosen“ füllt freie Plätze. In eine volle Gruppe auf einen Spieler ziehen = tauschen. Namen lassen sich unter „Spieler“ jederzeit ändern.
4. **Spielplan:** „Spielplan erstellen“ legt die 48 Gruppenspiele (12 pro Scheibe) und den KO-Baum an. Gruppen A+E spielen auf Scheibe 1, B+F auf 2, C+G auf 3, D+H auf 4. Kein Spieler hat zwei Spiele direkt hintereinander.
5. **Einstellungen:** Legs pro Runde (First to: Gruppe 3, Achtelfinale 3, Viertelfinale 4, Halbfinale 5, Spiel um Platz 3: 5, Finale 6), Reihenfolge der Tiebreaker, Turniername. Hier änderst du auch die **Board-PIN**.
6. **Tablets:** auf jedem Tablet `/board` öffnen, Scheibe wählen, PIN eingeben. iPad: Safari „Teilen → Zum Home-Bildschirm“, dann **Geführter Zugriff** (Einstellungen → Bedienungshilfen). Android: Chrome „Zum Startbildschirm hinzufügen“, dann **App anheften** (Einstellungen → Sicherheit).
7. **Fernseher:** `/tv` im Browser öffnen, „Vollbild“ drücken.
8. **Probelauf:** ein, zwei Spiele mit echten Tablets durchspielen und danach unter Admin → Spiele wieder zurücksetzen.

**Supabase pausiert kostenlose Projekte** nach rund einer Woche ohne Zugriffe. Vor dem Turnier (und am Turniertag morgens) einmal die Seite öffnen; falls „Turnierdaten konnten nicht geladen werden“ erscheint, im Supabase-Dashboard „Restore project“ drücken.

## 5. Ablauf am Turniertag

**An der Scheibe:** Das Tablet zeigt automatisch das nächste Spiel. Beide Spieler drücken „Bereit“, danach wird nach dem Ausbullen gewählt, wer anwirft. Eingabe Dart für Dart: erst Double oder Triple antippen (falls nötig), dann die Zahl. „25“ ist Single-Bull, mit Double wird daraus Bull (50). „Rückgängig“ nimmt den letzten Dart zurück, auch nach Spielende. Bust, Legwechsel, Anwurfwechsel und Checkout-Vorschläge macht die App selbst. Nach dem Sieg „Weiter zum nächsten Spiel“.

**Wenn das WLAN wackelt:** Die Eingabe läuft weiter, oben steht „x Eingaben werden gesendet“. Sobald das Netz zurück ist, wird nachgesendet, nichts zählt doppelt. Ein Handy-Hotspot als Ersatz-WLAN ist trotzdem eine gute Idee.

**Achtelfinale:** Sobald eine Gruppe fertig ist, unter Admin → Spielplan „Achtelfinale eintragen“ drücken (geht auch gruppenweise). Ab da rücken Sieger automatisch weiter.

**Gleichstand:** Bleiben zwei Spieler nach allen Kriterien gleich (Punkte, direkter Vergleich, Leg-Differenz, gewonnene Legs), wird die Gruppe gelb markiert. Unter Admin → Spielplan legst du die Reihenfolge fest, z. B. nach einem Ausbullen.

**Notfälle (Admin → Spiele):**
- *Falsch eingegeben, Undo reicht nicht:* „Zurücksetzen“ startet das Spiel an der Scheibe neu.
- *Tablet ausgefallen:* „Ergebnis eintragen“ zählt für die Tabelle, nur ohne Darts für die Statistik.
- *Scheibe kaputt:* noch nicht begonnenes Spiel per Auswahl auf eine andere Scheibe legen.

## Regeln im Code

- 501, Double Out (Double 1-20 oder Bullseye). Bust bei Überwerfen, Rest 1 oder Rest 0 ohne Double: Rest springt zurück, der Gegner ist dran.
- Average = Punkte pro Dart × 3, eine Bust-Aufnahme zählt als 3 Darts mit 0 Punkten. Die laufende Aufnahme fließt erst nach ihrem Ende ein.
- First 9 Average = Average der ersten drei Aufnahmen jedes Legs.
- Checkout-Quote = gewonnene Legs ÷ Darts auf Doppel. Als Dart auf Doppel zählt jeder Wurf bei Rest 2–40 (gerade); bei Rest 50 nur, wenn er das Bull trifft oder der letzte der Aufnahme ist.
- Anwurf wechselt jedes Leg.
- 1 Punkt pro Sieg (einstellbar unter Admin → Einstellungen; auf die Platzierung hat der Wert keinen Einfluss). Die ersten zwei jeder Gruppe kommen weiter.
- Achtelfinale A1–B2, C1–D2, E1–F2, G1–H2 oben, B1–A2, D1–C2, F1–E2, H1–G2 unten: Spieler aus derselben Gruppe treffen frühestens im Finale wieder aufeinander.

## Entwicklung

```bash
npm test        # Tests: Spielregeln, Checkouts, Tabellen, KO-Baum, komplettes Turnier, Datenbank-Funktionen
npm run check   # Typprüfung
npm run build   # Produktions-Build
```

Die Datenbank-Tests führen die Migrationen in einem echten Postgres (PGlite) aus und prüfen Absicherung und Ablauf der Funktionen.

```
src/lib/engine/       Spielregeln: Dart, Bust, Legs, Statistik, Checkout-Vorschläge
src/lib/tournament/   Gruppen, Spielplan, Tabelle mit Tiebreakern, KO-Baum
src/lib/logic/        Abgeleitete Daten (Stände, Tabellen, Bestwerte), Pläne für die Turnierleitung, Simulation
src/lib/data/         Supabase-Anbindung, Demo-Speicher, Live-Store
src/lib/board/        iPad: Zahlenfeld, Anzeige, Sende-Warteschlange
src/lib/admin/        Bereiche der Turnierleitung
src/lib/print/        KO-Baum und QR-Code für die Druckseite
src/lib/components/   Live-Karte, Spiel-Karte, Suche, Tabelle, Turnierbaum, Bestwerte, Einblendungen
src/app.css           Designsystem: Farben, Schrift, Grundbausteine (Regel dazu steht oben in der Datei)
src/lib/fx/           Animation der Einblendungen: Dartscheibe, Partikel
src/routes/           Seiten (öffentlich, /tv, /board, /admin)
supabase/migrations/  Datenbank
```

**Datenmodell:** Jeder Dart ist ein Eintrag in `darts`. Der Spielstand wird immer aus diesen Einträgen berechnet; Undo heißt, den letzten Eintrag zu löschen. Die Tabelle `matches` hält nur die Zusammenfassung (Legs, Status, Sieger) für schnelle Tabellen.

**Zugriff:** Lesen ist öffentlich. Schreiben darf nur die eingeloggte Turnierleitung. Die iPads schreiben ausschließlich über die Funktionen `board_*`, die den Board-Schlüssel prüfen.
