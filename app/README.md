# Doppelblick — iPhone-PWA mit nativer Kurzbefehle-Brücke

Doppelblick speichert Gespräche lokal im Browser und kann nach einer einmaligen Einrichtung den offiziellen iOS-Kurzbefehl Doppelblick starten.

## Geplanter Ablauf

1. ChatGPT (Apple-Kurzbefehle-Aktion „Use Model“ / „Extension Model“) beantwortet die letzte Nutzerfrage eigenständig; der bisherige Gesprächsverlauf wird separat als Kontext übergeben.
2. Die offizielle Claude-iOS-Aktion „Ask Claude“ beantwortet die Frage und prüft zusätzlich ChatGPTs Antwort.
3. ChatGPT bewertet Claudes Einwände und formuliert die Schlussantwort.
4. Apples x-callback-URL gibt das Ergebnis an das ursprüngliche Doppelblick-Gespräch zurück.

Das ist eine native, vom Nutzer gestartete iOS-Automation. Es ist keine Steuerung angemeldeter ChatGPT-/Claude-Weboberflächen, kein API-Relay und kein Hintergrunddienst. Die Modelle laufen nacheinander, nicht gleichzeitig.

## Einmalige Einrichtung

Siehe SHORTCUT_SETUP.md. Die Einrichtung muss auf dem iPhone in Apples Kurzbefehle-App erfolgen. Doppelblick kann einen iOS-Kurzbefehl nicht selbst installieren oder signieren.

Voraussetzungen und Aktionsverfügbarkeit hängen von Gerät, iOS-Version, Sprache, Region und App-Version ab. Wenn „Extension Model“ oder „Ask Claude“ nicht verfügbar ist, ist diese Verbindung auf dem Gerät nicht einsatzbereit. Keine API-Schlüssel, kostenpflichtigen Dienste oder Browser-Automation als Ersatz verwenden.

## Kosten und Datenfluss

- Keine Modell-API-Schlüssel, API-Aufrufe, eigenen Server oder zusätzlichen kostenpflichtigen Dienste.
- Die Modellanfragen laufen über die offiziellen ChatGPT-/Claude-/Apple-Funktionen und zählen zu den jeweiligen Kontolimits. Bei ausgeschöpftem Free-Kontingent kann ein Schritt abbrechen.
- Die Frage und der Gesprächsverlauf werden an die jeweiligen Anbieter übermittelt.
- Gespräch und Ergebnis werden lokal und unverschlüsselt in diesem Browser gespeichert. Keine Passwörter oder besonders vertraulichen Inhalte speichern.
- Es gibt keine automatische Synchronisierung oder Cloud-Sicherung.

## Verifikation

Automatisierte Tests prüfen die Erzeugung der Shortcuts-URL, die korrekte Kodierung der Rücksprungparameter sowie Erfolg-, Abbruch- und Fehlerauswertung. Sie ersetzen keinen echten iPhone-Test. Die komplette Aktionenkette muss auf dem Zielgerät einmal praktisch getestet werden.

## Lokal testen

Die Dateien in app/ können mit einem lokalen statischen HTTP-Server bereitgestellt werden. Für Service Worker und iPhone-Installation ist HTTPS erforderlich (localhost ist für lokale Tests eine Ausnahme).
