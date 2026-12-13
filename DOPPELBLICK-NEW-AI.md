# Doppelblick — eigenständige KI-Software

## Ziel
Doppelblick wird eine eigenständige, modellunabhängige KI-Anwendung. ChatGPT und Claude sind austauschbare externe Denk- und Prüfpartner, nicht die Identität des Produkts.

## Was wir übernehmen können
- Bewährte Arbeitsabläufe und Prüfmethoden, die in den Projekten bereits entwickelt wurden.
- Nutzeroberfläche, Verlauf, Auftragsverwaltung, Rollen, Prüfregeln und Schnittstellen, soweit die jeweiligen Lizenzen und Rechte dies erlauben.
- Eigene Implementierungen kompatibler Funktionen auf Basis öffentlich dokumentierter Schnittstellen.

## Was wir nicht einfach übernehmen können
- Die proprietären Modellgewichte, Trainingsdaten oder internen Quellcodes von OpenAI oder Anthropic.
- Nicht öffentliche interne Prompts, Systemlogik oder geschützte Implementierungen.
- Fremde Software ohne Prüfung ihrer Lizenz und Nutzungsbedingungen.

## Produktkern
1. Ein Eingang für Nutzeraufträge.
2. Eigenständige Erstbewertung.
3. Unabhängige Zweitbewertung durch ein angebundenes Modell.
4. Strukturierter Vergleich von Aussagen, Belegen, Unsicherheiten und Widersprüchen.
5. Gezielte Rückfragen und weitere Prüfrunden.
6. Ergebnis mit sichtbaren offenen Punkten; keine erzwungene Einigkeit.
7. Modelladapter, die später weitere lokale oder externe Modelle aufnehmen können.

## Kosten- und Sicherheitsregeln
- Keine API-Aufrufe, bezahlten Dienste, zusätzlichen Abos oder Cloud-Ressourcen ohne vorherigen Nachweis kostenloser Nutzung.
- Keine Modell- oder Browser-Automatisierung entgegen den Anbieterbedingungen.
- Keine Geheimnisse im Repository; private Aufgabeninhalte nicht in öffentliche Repositories schreiben.
- Jede externe Anbindung wird separat geprüft und vom Nutzer autorisiert.

## Status dieser Implementierung
Der erste modellunabhängige Reconciliation-Kern ist als `src/consensus-engine.ts` implementiert. Er kann strukturierte Bewertungen vergleichen, Widersprüche markieren und falsche Einigkeit verhindern. Er ist noch kein eigenständiges Sprachmodell und noch keine veröffentlichte Endnutzer-App.


## Mailbox-Schnittstelle (12.12.2026)

- Die Claude-MCP-Werkzeuge liegen unter `/mcp/doppelblick` und laufen durch denselben OAuth-geschützten `/mcp`-Ressourcenpfad.
- Die iPhone-App-Schnittstelle liegt unter `/mcp/app/threads`: `POST` legt einen Auftrag an, `GET /mcp/app/threads/{uuid}` liest den Verlauf.
- Beide Wege verwenden dieselbe KV-Mailbox; die HTTP-Schnittstelle ist nur dann erreichbar, wenn der OAuth-Provider das Zugriffstoken geprüft hat.
- Gleichursprüngliche Browser-Anfragen von der Worker-Domain sind erlaubt; fremde Browser-Ursprünge bleiben gesperrt.
- Regressionstests decken Mailbox-HTTP, Größenlimits, ungültige Anfragen und Origin-Schutz ab.

## Noch offen

- Die neue HTTP-Schnittstelle ist noch keine fertige iPhone-Oberfläche.
- Es gibt weiterhin keinen automatischen Aufruf von ChatGPT Free aus der Anwendung.
- Claude muss die neue MCP-Schnittstelle tatsächlich verbinden und verwenden; die vorhandene RuFlo-Verbindung darf dafür nicht ohne Zustimmung ersetzt oder verändert werden.
- Keine Bereitstellung, kein Merge und keine neuen Cloudflare-Ressourcen wurden vorgenommen.
