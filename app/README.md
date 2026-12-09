# Doppelblick — lokaler iPhone-Prototyp

Dies ist zunächst nur eine statische Oberfläche. Sie enthält **keine KI-Anbindung**, führt keine API-Aufrufe aus und sendet keine Gesprächsdaten an einen Server.

## Funktionen

- Responsive Oberfläche für iPhone und Desktop.
- Lokale Gesprächsliste und Verlauf über `localStorage`.
- Manuelles Kopieren eines Gesprächs an ChatGPT oder Claude.
- Manuelles Einfügen der Antworten zurück in den Verlauf.
- Offline-Shell über einen Service Worker, sobald die App einmal über HTTPS geladen wurde.
- Keine externen JavaScript-Bibliotheken, Analytics oder eingebetteten Drittanbieter.

## Lokal testen

Die Dateien in `app/` können mit einem lokalen statischen HTTP-Server bereitgestellt werden. Für Service Worker und die iPhone-Installation ist HTTPS erforderlich (localhost ist für lokale Tests eine Ausnahme).

## Auf dem iPhone installieren (später, nach Freigabe einer Hosting-Variante)

1. Die App über eine HTTPS-Adresse in Safari öffnen.
2. Teilen → „Zum Home-Bildschirm“.
3. Die App über das neue Symbol starten.

Es wurde kein Hosting eingerichtet und nichts veröffentlicht.

## Datenschutz und Grenzen

- Der Gesprächsverlauf liegt im lokalen Browser-Speicher dieses Geräts.
- Löschen entfernt das ausgewählte Gespräch aus diesem lokalen Speicher.
- Es gibt noch keine Synchronisierung zwischen Geräten und keine Cloud-Sicherung.
- Die Übergabe an ChatGPT oder Claude ist manuell. Der Browser kopiert den Text nur nach einem ausdrücklichen Tastendruck.
- Ein automatischer Zwei-Modell-Betrieb ist nicht enthalten.
