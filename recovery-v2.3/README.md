# Doppelblick Recovery v2.3 – Quellcode-Prüfstand

**Status:** vollständiger Quellcode-Kandidat liegt jetzt in diesem Branch. Nicht veröffentlicht und nicht produktionsreif.  
**Branch:** `doppelblick-recovery-v2.3-source`  
**Basis der App:** PR-#26-Stand `security-hardening-next-20261210`.  
**Abgrenzung:** PR #26 und die aktive Pages-Quellbranch bleiben unverändert.

## Enthaltene Dateien

- `index.html`, `styles.css`, `manifest.webmanifest`
- `app.js`, `core.js`, `sw.js`
- `tests/core.test.js`
- `README.md`, `TEST-RESULTS.txt`

## Implementierte Schutzmaßnahmen

- Strenge Schema- und Typprüfung für Gespräche und Nachrichten; unbekannte Felder, doppelte IDs, ungültige Zeitstempel und Grenzwertüberschreitungen führen zu einem schreibgeschützten Fehlerzustand statt stiller Normalisierung.
- Gültige Daten werden nach der Validierung unverändert übernommen.
- Vergleich des aktuellen localStorage-Rohwerts mit dem zuletzt gelesenen Stand vor jedem Schreibvorgang; erkannte Änderungen anderer Tabs blockieren das Überschreiben.
- Storage-Events markieren geänderte Tabs als konfliktbehaftet.
- Private Notizen (`role: note`) werden aus Übergabetexten ausgeschlossen; nur die Anzahl wird erwähnt.
- Bei 50 Gesprächen wird keine automatische Löschung vorgenommen; weitere Anlage wird blockiert.
- Export des exakten localStorage-Rohwerts; ungültiges JSON wird unverändert als Text exportiert.
- Wiederherstellung aus einer JSON-Sicherung: strenge Validierung vor dem Import, Konfliktprüfung gegen den aktuellen Speicherstand, ausdrückliche Bestätigung vor dem Ersetzen und anschließendes Zurücklesen zur Prüfung des gespeicherten Inhalts. Die Sicherung wird als Rohtext übernommen.
- Schreibvorgänge prüfen Fehler und vorhandene App-Aktionen rollen fehlgeschlagene Änderungen zurück.
- Service-Worker-Cache v6 ohne erzwungenes `skipWaiting()` oder `clients.claim()`; nur explizit erlaubte lokale Assets werden abgefangen.
- CSP in der HTML-Datei enthält `connect-src 'none'`; keine KI-/API-Verbindung. Übergabe bleibt manuelles Copy/Paste.
- Leere bzw. nur aus Leerzeichen bestehende Gesprächstitel werden als ungültige gespeicherte Daten abgewiesen.

## Tests und Status

Die 26 Tests aus `tests/core.test.js` wurden lokal mit Node.js v22.16.0 ausgeführt: **26 bestanden, 0 fehlgeschlagen** (`node --test tests/core.test.js`). Zusätzlich wurde `core.js` mit `node --check core.js` syntaktisch geprüft. `app.js` und `core.js` wurden außerdem aus dem aktuellen Branch-Inhalt syntax-only geparst (ohne Ausführung); alle 16 in `app.js` verwendeten HTML-ID-Selektoren wurden im `index.html` gefunden. Zusätzliche Grenzfalltests wurden ergänzt. Ein früherer Test deckte auf, dass reine Leerzeichen als Gesprächstitel akzeptiert wurden; die Validierung wurde korrigiert. Danach wurden alle 26 Tests erfolgreich ausgeführt. Die 26 Tests wurden lokal mit den direkt aus diesem Branch abgerufenen Dateien `core.js` und `tests/core.test.js` ausgeführt. Die Testdateien wurden nach dem letzten Testlauf erweitert und erneut ausgeführt; kein Browser- oder Gerätetest.

## Nicht erledigt / Grenzen

- Kein echter iPhone-Safari-/WebKit-End-to-End-Test.
- Keine reale Prüfung von iOS-Speicherlimits, Private Browsing oder parallelen Tabs.
- Die Wiederherstellungsfunktion ist implementiert, aber ihr Datei-Auswahl- und Schreibablauf wurde noch nicht im Browser bzw. auf iPhone Safari getestet.
- `app.js` wurde nicht durch einen Browserlauf getestet.
- Der localStorage-Vergleich vor dem Schreiben verhindert viele Konflikte, kann aber ein extrem enges Race-Fenster ohne atomare Browser-Transaktion nicht vollständig ausschließen.
- localStorage ist unverschlüsselt; keine sensiblen Inhalte speichern.
- Kein Merge, kein Deployment, keine Produktionsfreigabe.
