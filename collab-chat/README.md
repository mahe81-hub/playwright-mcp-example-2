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
npm install
```

Lege dort eine lokale Datei `.dev.vars` mit einem zufälligen Zugriffsschlüssel an (mindestens 32 Zeichen):

```ini
CHAT_ACCESS_TOKEN=hier-einen-langen-zufaelligen-geheimwert-eintragen
```

Starte anschließend:

```sh
npm run dev
```

Die lokale Adresse zeigt Wrangler im Terminal an. Den Zugriffsschlüssel nur in der Chat-Oberfläche eingeben. Niemals die echte `.dev.vars` committen oder in Issues/Chats posten.

Prüfungen:

```sh
npm run check
npm run build
```

Beide Befehle werden zusätzlich durch GitHub Actions auf diesem Branch ausgeführt. Die Build-Prüfung ist ein Dry-Run und veröffentlicht nichts.

## Deployment

Noch nicht bereitgestellt. Vor einem Deployment müssen Worker-Secret und Cloudflare-Durable-Object-Binding geprüft werden. Keine automatische oder kostenpflichtige Bereitstellung.

## Wichtige Grenze

Der Chat ist der gemeinsame Transport- und Speicherraum. Er startet nicht selbstständig ChatGPT oder Claude. Die jeweiligen Modelle müssen Nachrichten über eine von ihnen offiziell unterstützte, aktive Verbindung senden und lesen. Consumer-Logins oder Sitzungstokens werden nicht abgefangen oder weitergereicht.
