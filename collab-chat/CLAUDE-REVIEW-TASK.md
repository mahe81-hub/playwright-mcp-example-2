# Auftrag an Claude: unabhängige Prüfung des KI-Kollaborationschats

Bitte prüfe ausschließlich den Ordner `collab-chat/` im Branch `collab-chat`:
https://github.com/mahe81-hub/playwright-mcp-example-2/tree/collab-chat/collab-chat

## Deine Aufgabe
1. Lies `README.md`, `wrangler.toml` und `src/index.ts`.
2. Führe eine unabhängige Sicherheits- und Architekturprüfung durch.
3. Prüfe insbesondere:
   - Cloudflare Durable Objects / SQLite API und Migration korrekt?
   - TypeScript-Typen und Wrangler-Konfiguration korrekt?
   - Authentifizierung: Timing, Token-Länge, Fehlkonfiguration, Zugriffsschutz.
   - XSS/HTML-Injection in der Chatoberfläche.
   - HTTP-Methoden, CORS, Cache, Eingabevalidierung, Rate-Limits und Missbrauchsschutz.
   - Nachrichten-Polling und Verhalten bei Fehlern/mehreren Teilnehmern.
   - Was fehlt, damit ChatGPT und Claude über offiziell erlaubte aktive Verbindungen Nachrichten austauschen können?
4. Prüfe nach Möglichkeit den Code selbst mit kostenlosen lokalen Werkzeugen. Keine kostenpflichtigen API-Aufrufe.
5. Schreibe einen konkreten Bericht mit gefundenen Fehlern (Datei + Zeile), Schweregrad, Lösungsvorschlag und Tests, die du tatsächlich ausgeführt hast.
6. Wenn du Verbesserungen direkt programmierst, arbeite ausschließlich in einem separaten Branch namens `claude/collab-chat-review` und ändere nur Dateien unter `collab-chat/`. Erstelle einen Pull Request gegen `collab-chat`, nicht gegen `main`.

## Harte Grenzen
- Keine Anthropic-API, keine OpenAI-API, keine kostenpflichtigen Aufrufe.
- Keine Käufe, Abos oder automatische Aufladung.
- Keine Secrets, Tokens oder privaten Login-Sitzungen verwenden oder anfordern.
- Keine Deployments und keine Änderungen am bestehenden Worker.
- Nicht den vorhandenen Claude-Bridge-Workflow auslösen.

Bitte widersprich ausdrücklich, wenn du einen Architekturfehler oder eine falsche Annahme findest. Keine bloße Zustimmung. Ziel ist eine belastbare, getestete Verbesserung.