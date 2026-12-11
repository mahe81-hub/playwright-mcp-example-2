# Doppelblick Recovery v2.3 – Prüfstand

**Status:** isolierter Kandidat, nicht veröffentlicht, nicht produktionsreif.  
**Basis:** `pages-iphone-test` (Commit `28bac2dcb2f0cc123381d14acfdfcc2a2c0c60a7`).  
**Abgrenzung:** PR #26 und alle bestehenden Branches bleiben unverändert.

## Inhalt des Kandidaten

- Strikte, verlustfreie Validierung gespeicherter Gespräche; ungültige Daten führen zu einem schreibgeschützten Zustand statt stiller Normalisierung.
- Konfliktschutz vor dem Schreiben; Web Locks werden verwendet, sofern verfügbar. Ohne Web Locks bleibt ein enges Race-Fenster.
- Private Notizen (`role: note`) werden aus Übergabetexten ausgeschlossen.
- Bei 50 Gesprächen keine automatische Löschung; weitere Anlage wird blockiert und eine manuelle Sicherung/Entscheidung verlangt.
- Rohdaten-Export zur Sicherung; beschädigtes JSON wird unverändert als Text exportiert.
- Rollback bei Speicherfehlern.
- Service-Worker-Cache v6 ohne erzwungenes sofortiges Aktivieren/Übernehmen.
- Keine KI-/API-Verbindung; manuelle Copy/Paste-Übergabe. CSP setzt `connect-src 'none'`.

## Automatisierte Prüfung

- 18 Tests bestanden, 0 fehlgeschlagen (Node.js v22.16.0).
- Syntaxprüfung für app.js, core.js und sw.js bestanden.
- HTML-Strukturprüfung und ZIP-Integritätsprüfung bestanden.
- Statischer Scan ohne XMLHttpRequest, WebSocket, eval, innerHTML oder fetch in app.js/core.js.

## Grenzen

Keine Prüfung auf echtem iPhone/Safari/WebKit. Speicherlimits, privater Modus, reale Mehr-Tab-Rennen und Wiederherstellung wurden nicht auf einem Gerät getestet. localStorage ist unverschlüsselt. Der Kandidat ist nicht veröffentlicht und nicht freigegeben für produktiven Einsatz.

Der vollständige lokale Paketstand wurde in der Unterhaltung als `doppelblick-recovery-v2.3.zip` bereitgestellt. Dieser GitHub-Prüfstand dokumentiert den Kandidaten; er ersetzt nicht die lokale ZIP-Datei.
