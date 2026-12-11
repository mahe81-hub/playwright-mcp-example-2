# Doppelblick Recovery v2.3 – Prüfstand

**Status:** isolierter Dokumentations-/Prüfstand, nicht veröffentlicht, nicht produktionsreif.  
**Basis:** `pages-iphone-test` (Commit `28bac2dcb2f0cc123381d14acfdfcc2a2c0c60a7`).  
**Abgrenzung:** PR #26 und alle bestehenden Branches bleiben unverändert.

## Dokumentierter Kandidat

Der frühere Arbeitsbericht beschreibt folgende v2.3-Änderungen:
- Strikte, verlustfreie Validierung gespeicherter Gespräche; ungültige Daten führen zu einem schreibgeschützten Zustand statt stiller Normalisierung.
- Konfliktschutz vor dem Schreiben; Web Locks werden verwendet, sofern verfügbar. Ohne Web Locks bleibt ein enges Race-Fenster.
- Private Notizen (`role: note`) werden aus Übergabetexten ausgeschlossen.
- Bei 50 Gesprächen keine automatische Löschung; weitere Anlage wird blockiert und eine manuelle Sicherung/Entscheidung verlangt.
- Rohdaten-Export zur Sicherung; beschädigtes JSON wird unverändert als Text exportiert.
- Rollback bei Speicherfehlern.
- Service-Worker-Cache v6 ohne erzwungenes sofortiges Aktivieren/Übernehmen.
- Keine KI-/API-Verbindung; manuelle Copy/Paste-Übergabe. CSP setzt `connect-src 'none'`.

## Wichtige Einschränkung dieses Branches

**Der vollständige v2.3-Quellcode ist NICHT in diesem GitHub-Branch enthalten.** Hier liegen nur Prüfstand-Dokumentation und Testergebnis. Der zuvor in der Unterhaltung erwähnte lokale ZIP-Stand ist in der aktuellen Arbeitsumgebung nicht mehr verfügbar und kann von hier aus nicht erneut verifiziert oder hochgeladen werden. Deshalb ist dieser Branch kein reproduzierbarer Quellcode-Release.

## Historisch dokumentierte automatisierte Prüfung

Der vorherige Arbeitsbericht dokumentiert 18 bestandene Tests (Node.js v22.16.0), Syntaxprüfungen, HTML-Strukturprüfung und ZIP-Integritätsprüfung. Die Testdateien und der vollständige Quellcode liegen in diesem Branch jedoch nicht vor; die Ergebnisse sind hier daher nicht unabhängig reproduzierbar.

## Grenzen

Keine Prüfung auf echtem iPhone/Safari/WebKit. Speicherlimits, privater Modus, reale Mehr-Tab-Rennen und Wiederherstellung wurden nicht auf einem Gerät getestet. localStorage ist unverschlüsselt. Der Kandidat ist nicht veröffentlicht und nicht freigegeben für produktiven Einsatz.

Keine Änderung an PR #26, kein Merge, kein Deployment und keine kostenpflichtige Aktion.
