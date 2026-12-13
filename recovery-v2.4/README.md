# Doppelblick Recovery v2.4 – iPhone-Oberfläche

**Status:** Statische PWA-Oberfläche auf dem Branch `pages-iphone-test`; GitHub Pages veröffentlicht ausschließlich den Inhalt dieses Verzeichnisses im Seitenstamm, nachdem die Regressionstests bestanden sind.  
**Wichtige Grenze:** Es besteht weiterhin keine automatische ChatGPT- oder Claude-Verbindung. Übergaben erfolgen manuell. Es wurde kein echter Safari-/iPhone-Test bestätigt.  
**Isolation:** Die Anwendung bleibt auf diesem Branch und wird nicht in den Worker-Hauptzweig integriert.

## In v2.4 umgesetzte Korrekturen

- **F1 Export:** Wenn localStorage leer ist, aber noch Gesprächsdaten im Arbeitsspeicher existieren, wird eine ausdrücklich als RAM-Notfallkopie gekennzeichnete JSON-Sicherung angeboten. Bei leerem Speicher und leerem Arbeitsspeicher wird keine irreführende leere Sicherung erzeugt. Ungültige Rohdaten werden unverändert als TXT exportiert.
- **F2 Import:** Bei nicht lesbarem/beschädigtem Bestand weist die Bestätigungsabfrage auf den Fehler hin und nennt die Länge des Rohinhalts. Sie fordert vor dem Ersetzen ausdrücklich zum Export der Rohdaten auf.
- **F3 Import-Race:** Der Speicher wird unmittelbar nach dem Bestätigungsdialog erneut gelesen und gegen den ursprünglichen Snapshot geprüft. Bei Abweichung wird nicht geschrieben.
- **F4 Rollback:** Bei fehlgeschlagenem Rücklesetest oder Schreibfehler wird versucht, den vorherigen Rohwert wiederherzustellen und die Wiederherstellung erneut zu verifizieren. Wenn das nicht gelingt, wird ein kritischer Zustand angezeigt und weitere Änderungen werden blockiert.
- **F5 Vorab-Sicherung:** Noch nicht automatisch gelöst. Vor dem Import wird weiterhin ausdrücklich eine manuelle Sicherung verlangt; ein automatischer Download vor dem Ersetzen ist wegen der unterschiedlichen iOS-/Browser-Downloadabläufe noch nicht als zuverlässig implementiert.
- **F7 Dateiobergrenze:** Importdateien über 20 MiB werden vor `file.text()` abgewiesen.
- **F8 Übergabestatus:** Wenn ein Gespräch nur private Notizen enthält, wird kein irreführender erfolgreicher Übergabetext kopiert.
- **F9 Übergabelimit:** Der Übergabetext wird zentral in `core.js` aufgebaut und auf die exakte Zeichenobergrenze begrenzt.
- **F10 Emoji-Titel:** Titel werden anhand von Unicode-Codepoints gekürzt, nicht mitten in einem UTF-16-Surrogatpaar.
- **F11 echter Pfad:** `app.js` verwendet jetzt `DoppelblickCore.handoffMessages()` und `DoppelblickCore.buildHandoffText()`; die Core-Tests prüfen denselben Filter-/Builder-Code, den die App aufruft.
- **F12 iPhone-Hinweise:** Konflikt- und Wiederherstellungsmeldungen nennen das vollständige Schließen und erneute Öffnen der Home-Screen-App; im Browser wird alternativ das Neuladen des Tabs genannt. Ein realer iOS-PWA-Test bleibt offen.
- **F13 tote Hilfsfunktionen:** Nicht verwendete Hilfsfunktionen und Konstanten wurden aus der v2.4-App entfernt.
- **Mobile Bedienbarkeit:** Die wichtigsten Buttons, Gesprächskarten und Auswahlfelder erhalten auf schmalen Displays mindestens 44 px Höhe. Das ist eine CSS-Prüfung, keine echte iPhone-Bedienprüfung.
- **F14 Storage-Events:** Fremde Storage-Events werden nur berücksichtigt, wenn sie zum `localStorage`-Bereich gehören.
- **Privatsphäre:** Sicherungsexporte weisen darauf hin, dass private Notizen im Klartext enthalten sind und nicht an KI-Dienste gesendet werden sollen.
- **Service Worker:** v2.4 verwendet einen eigenen Cache-Namensraum, löscht damit keine fremden Doppelblick-Caches und ignoriert Query-Parameter beim Cache-Lookup.

## Bewusste Grenzen / noch offene Risiken

- `localStorage` bietet keine atomare Compare-and-swap-Transaktion. Auch die zweite Prüfung kann ein extrem enges Race-Fenster nicht vollständig beseitigen.
- Das 20-MiB-Importlimit ist ein Schutz gegen übergroße Dateien; sehr große, aber legitime Sicherungen können damit nicht importiert werden.
- Ein Backup aus dem Arbeitsspeicher ist ausdrücklich keine Bestätigung, dass der Browser-Speicher intakt ist.
- Private Notizen sind weiterhin Teil einer vollständigen Sicherung und bleiben dort unverschlüsselt.
- Kein echter Browser-, Safari-, iPhone- oder PWA-Test wurde hier ausgeführt.
- Kein echter Zwei-Tab-, Storage-Quota-, Private-Browsing- oder Service-Worker-Update-Test wurde ausgeführt.
- Keine RuFlo-Funktion wurde verwendet oder verifiziert.
- Kein Cloudflare-Worker-Deployment, keine Installation, keine API-/Modellaufrufe und keine kostenpflichtigen Aktionen.

## v2.4.1 – zusätzliche Integritätsprüfung

- Ergänzt: JSON-Importe werden vor `JSON.parse` auf doppelte Objektschlüssel geprüft. Das ist nötig, weil `JSON.parse` doppelte Schlüssel sonst stillschweigend auf den letzten Wert reduziert.
- Doppelte Schlüssel werden auch nach Escape-Dekodierung erkannt (z. B. `id` und `\\u0069d`) und sowohl auf Gesprächs- als auch auf Nachrichtenebene abgewiesen.
- Die Prüfung verändert oder repariert keine Eingabedaten; mehrdeutige Sicherungen werden abgewiesen und können weiterhin als unveränderte Rohdaten exportiert werden.
- Neuer isolierter Branch: `doppelblick-recovery-v2.4.1-integrity`. Keine Änderung an `main`, PR #26 oder produktiven Pages-Dateien.

## Teststatus

Die Regressionstests in `tests/core.test.js` und `tests/app-contract.test.js` umfassen 44 Testfälle. In diesem Arbeitslauf wurden 44 entsprechende lokale Node-Prüfungen (37 Core-Logiktests und 7 App-Vertragsprüfungen) auf lokal rekonstruierten Arbeitskopien der Branch-Logik ausgeführt: **44 bestanden, 0 fehlgeschlagen**; außerdem liefen `node --check` für die rekonstruierten `core.js`- und `app.js`-Dateien erfolgreich. Einschränkung: Das Repository wurde in dieser Umgebung nicht per Git ausgecheckt; der Testlauf erfolgte nicht direkt auf den unveränderten GitHub-Dateien. Die im Branch gespeicherten Testdateien gelten daher weiterhin als noch nicht direkt im Repository ausgeführt. Vor einer Freigabe müssen die Branch-Dateien selbst mit `node --test recovery-v2.4/tests/core.test.js recovery-v2.4/tests/app-contract.test.js` ausgeführt und der vollständige Browser-/iPhone-Testplan abgearbeitet werden.

## v2.4.2 – Review-Härtung (12.12.2026)

**Integrationszweig:** `release/doppelblick-recovery-v2.4.2-integration`  
**Ausgangscommit:** `d854bd7efd5ac6112f428d0e1c9dc4a5c6fd6ff5`

- Der JSON-Scanner begrenzt die gleichzeitig geöffneten JSON-Objekte und Arrays auf 64 Ebenen (Wurzel eingeschlossen). Die Grenze gilt einheitlich für Objekt-, Array- und gemischte Verschachtelung.
- Doppelte Schlüssel werden erst gemeldet, wenn der vollständige JSON-Text syntaktisch durchlaufen wurde. Fehlerhafte oder abgeschnittene Dokumente bleiben `invalid-json`; ein vorher gefundener doppelter Schlüssel macht sie nicht zu gültigem Duplikat-JSON.
- Schlüssel werden nach JSON-Escape-Dekodierung verglichen. Getrennte Geschwisterobjekte dürfen denselben Schlüssel verwenden.
- Der Scanner validiert JSON-Skalartokens (insbesondere Zahlen, `true`, `false`, `null`) vor der Duplikatklassifikation. Damit wird ein zuvor gefundener doppelter Schlüssel nicht fälschlich als solcher gemeldet, wenn später ein ungültiger Skalar folgt.
- Importdateien werden mit fataler UTF-8-Dekodierung gelesen. Ungültige Bytefolgen werden nicht stillschweigend durch Ersatzzeichen umgewandelt.
- Vor dem Backup-Export erscheint eine ausdrückliche Klartextwarnung; nach dem Download wird nur der Start des Exports gemeldet und der Nutzer muss die tatsächliche Speicherung prüfen.
- Bei normalen Speicherungen wird der geschriebene Rohwert jetzt zurückgelesen und bytegenau verglichen. Bei Abweichung oder Lesefehler wird der vorherige Rohwert über die geprüfte Rollback-Funktion wiederhergestellt; bei unbestätigter Wiederherstellung wird ein kritischer Zustand angezeigt.
- Bei einem fehlgeschlagenen Restore wird vor einem Rollback-Schreibversuch zuerst geprüft, ob der vorherige Rohwert bereits unverändert vorhanden ist. Das vermeidet einen unnötigen Schreibversuch, etwa nach einem Quota-Fehler.
- Die Rollback-Verifikation liegt als Core-Funktion vor und ist mit Storage-Mocks getestet: unveränderter Altwert ohne Schreibzugriff, Wiederherstellung eines geänderten Werts, Entfernung bei zuvor fehlendem Schlüssel sowie Lese-/Schreibfehler.
- Zusätzlich erkennen Tests auch Storage-Implementierungen, die Schreib- oder Löschoperationen stillschweigend nicht ausführen; der Rollback wird dann nicht fälschlich als erfolgreich gemeldet.
- Die Meta-CSP steht jetzt direkt nach der Zeichensatzdeklaration; Form-Übermittlungen sind gesperrt und Worker/Manifest sind auf dieselbe Herkunft begrenzt.

### Prüfstand des Review-Zweigs

- 66 Core-Testfälle und 15 App-Vertragstests wurden auf dem Integrationszweig mit dem nativen Node-22-Testlauf in GitHub Actions ausgeführt: **81 bestanden, 0 fehlgeschlagen**.
- Zusätzlich wurden `app.js` und `sw.js` syntaktisch geparst: **2 bestanden**.
- Ergänzend: 12.000 deterministische Mutationsfälle gegen `parseStored`: **0 Ausnahmen, 0 fälschlich als Duplikat klassifizierte ungültige JSON-Texte, 0 ungültige Texte angenommen**. Ein zusätzlicher Test mit 100.000 Verschachtelungsebenen wurde kontrolliert als `invalid-json` abgewiesen.
- Der native Node-Testlauf ist durch GitHub Actions für Commit `9f464994d2eaae0165d4ad01ff70a7e2e00ab714` bestätigt. Dependency-Audit, Type-Check, Worker-Build, MCP-Sicherheitstests und Recovery-Tests waren erfolgreich. CodeQL-Analyse und Build-Check waren für den Integrations-PR erfolgreich.
- Reale Browser-, Safari-, iPhone-, PWA-, Quota- und Mehrtabtests sind weiterhin offen.
- Die CSP kann `frame-ancestors` nicht über ein Meta-Element erzwingen. Dafür ist ein HTTP-Response-Header am späteren Hosting erforderlich.

## GitHub-Pages-Auslieferung

Die Recovery-App liegt isoliert unter `/recovery-v2.4/`. Der Pages-Testbranch enthält `.nojekyll` und einen GitHub-Actions-Workflow für die kostenfreie statische Auslieferung des öffentlichen Repositories. Eine Veröffentlichung gilt erst als bestätigt, wenn ein Lauf für den aktuellen Branch-Commit erfolgreich ist und die URL erreichbar ist. Reale iPhone-/Safari-Abnahme bleibt separat erforderlich.
