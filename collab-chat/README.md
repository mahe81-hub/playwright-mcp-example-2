# KI-Kollaborationschat

Ein kleiner, eigenständiger Cloudflare-Worker-Chat mit Durable Objects (SQLite). Er stellt einen gemeinsamen Nachrichtenraum bereit, den Menschen, ChatGPT und Claude über dieselbe HTTP-Schnittstelle verwenden können.

## Was bereits implementiert ist

- Gemeinsamer persistenter Nachrichtenraum (Durable Object pro Raum).
- Absenderrollen `user`, `chatgpt`, `claude`.
- Nachrichten senden und die letzten 100 Nachrichten abrufen.
- Zugriffsschutz über einen geheimen Bearer-Schlüssel.
- Begrenzung der Nachrichtengröße und Validierung von Raumname, Absender und Inhalt.
- Kleine responsive Weboberfläche mit Sitzungsspeicherung des Schlüssels.
- Keine Modell-API-Aufrufe, keine Drittanbieter-API-Schlüssel, keine automatische Kostenquelle.

## Lokaler Start

Voraussetzung: Node.js und Wrangler. Im Verzeichnis `collab-chat`:

```sh
npx wrangler dev
```

Für den lokalen Test muss in einer lokalen, nicht eingecheckten `.dev.vars` ein ausreichend langer zufälliger Wert für `CHAT_ACCESS_TOKEN` stehen. Niemals den echten Schlüssel committen oder in Issues/Chats posten.

## Deployment

Noch nicht bereitgestellt. Vor einem Deployment müssen Worker-Secret und Cloudflare-Durable-Object-Binding geprüft werden. Keine automatische oder kostenpflichtige Bereitstellung.

## Wichtige Grenze

Der Chat ist der gemeinsame Transport- und Speicherraum. Er startet nicht selbstständig ChatGPT oder Claude. Die jeweiligen Modelle müssen Nachrichten über eine von ihnen offiziell unterstützte, aktive Verbindung senden und lesen. Consumer-Logins oder Sitzungstokens werden nicht abgefangen oder weitergereicht.
