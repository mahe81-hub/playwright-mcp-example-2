# Doppelblick auf dem iPhone einmalig verbinden

Diese Einrichtung nutzt die offiziellen iPhone-Aktionen von Apple, ChatGPT und Claude. Sie benötigt **keinen API-Schlüssel, keinen eigenen Server und kein kostenpflichtiges Zusatzkonto**. Die Anfragen zählen aber zu den normalen Nutzungslimits deiner ChatGPT- und Claude-Konten.

## Voraussetzungen

- ChatGPT und Claude sind auf dem iPhone installiert und angemeldet.
- Apple Intelligence ist auf dem iPhone verfügbar und die ChatGPT-Erweiterung ist eingerichtet.
- Die Claude-App ist aktuell und die Aktion **„Ask Claude“** ist in Kurzbefehle verfügbar.
- iCloud-/Apple-Kurzbefehle ist aktiviert.

Apple dokumentiert in Kurzbefehle die Aktion **„Use Model“** mit dem Modell **„Extension Model“ (ChatGPT)**. Claude dokumentiert die iOS-Aktion **„Ask Claude“**. Die Aktionen können Ausgaben an nachfolgende Schritte übergeben.

## Kurzbefehl erzeugen

1. Öffne Apples App **Kurzbefehle**.
2. Erstelle einen neuen Kurzbefehl. Unter iOS 27 kannst du die Funktion zum Beschreiben/Erstellen eines Kurzbefehls verwenden.
3. Nenne ihn exakt **Doppelblick**.
4. Lass ihn den folgenden Ablauf erstellen. Kontrolliere anschließend, dass die beiden „Use Model“-Aktionen wirklich **Extension Model / ChatGPT** verwenden und die Claude-Aktion wirklich **Ask Claude** ist.

### Beschreibung zum Einfügen in „Kurzbefehl beschreiben“

> Erstelle einen Kurzbefehl namens Doppelblick. Er erhält als Eingabe einen JSON-Text mit den Schlüsseln „question“ und „returnUrl“. Wandle die Eingabe mit „Get Dictionary from Input“ in ein Wörterbuch um und lies beide Werte aus.
>
> Schritt 1: Verwende die Kurzbefehle-Aktion „Use Model“ und wähle als Modell ausdrücklich „Extension Model“ (ChatGPT). Übergib den Wert „question“. Bitte ChatGPT, die Aufgabe eigenständig zu beantworten, Fakten und Annahmen zu trennen, Unsicherheiten offenzulegen und keine Quellen oder Tests zu erfinden. Speichere die Antwort als „ChatGPT-Erstantwort“.
>
> Schritt 2: Verwende die Claude-Aktion „Ask Claude“. Übergib die ursprüngliche Frage und die ChatGPT-Erstantwort. Bitte Claude, die Antwort kritisch zu prüfen, konkrete Fehler und unbelegte Behauptungen zu benennen, richtige Punkte zu bestätigen und eine verbesserte Antwort vorzuschlagen. Speichere das Ergebnis als „Claude-Prüfung“.
>
> Schritt 3: Verwende erneut „Use Model“ mit „Extension Model“ (ChatGPT). Übergib die ursprüngliche Frage, die ChatGPT-Erstantwort und die Claude-Prüfung. Bitte ChatGPT, Claudes Kritik Punkt für Punkt zu bewerten, berechtigte Korrekturen zu übernehmen, unbegründete Einwände zurückzuweisen und eine abschließende Antwort zu formulieren. Kennzeichne verbleibende Meinungsverschiedenheiten und Unsicherheiten. Erfinde keine Überprüfung.
>
> Schritt 4: Verwende „URL kodieren“ für die abschließende ChatGPT-Antwort. Erstelle mit einer Text-Aktion die URL: Wert „returnUrl“, direkt gefolgt von „?doppelblick_result=“ und dem URL-kodierten Ergebnis. Öffne diese URL mit „URLs öffnen“, damit die Antwort in die Doppelblick-Web-App zurückkehrt.
>
> Der Kurzbefehl soll bei fehlenden Eingabewerten mit einer verständlichen Fehlermeldung abbrechen. Er soll keine anderen Apps, Konten, Dateien oder Einstellungen verändern.

## Danach

1. Öffne Doppelblick wieder in Safari.
2. Schreibe deine Frage und tippe auf **Nachricht hinzufügen**.
3. Tippe auf **Doppelblick starten**.
4. iOS startet den Kurzbefehl. ChatGPT antwortet zuerst, Claude prüft diese Antwort, ChatGPT erstellt daraus die Schlussantwort.
5. Der Kurzbefehl öffnet Doppelblick wieder; die Schlussantwort erscheint im Gespräch.

## Wichtige Grenzen

- Der Ablauf ist eine native iPhone-Kurzbefehls-Orchestrierung, keine heimliche Steuerung der ChatGPT- oder Claude-Oberflächen.
- ChatGPT wird über Apples „Use Model“-Aktion und die ChatGPT-Erweiterung angesprochen; Claude über seine offizielle iOS-„Ask Claude“-Aktion.
- Das ist keine Garantie für identische Modelle oder unbegrenzte Nutzung. Kostenlose Konten haben Nutzungslimits; wenn ein Limit erreicht ist, kann der Ablauf abbrechen.
- Die Antworten sind nicht automatisch wahr. Wichtige Aussagen müssen weiterhin anhand belastbarer Quellen geprüft werden.
- Die Web-App speichert Gespräch und Ergebnis lokal im Browser. Der Kurzbefehl übergibt die Frage an die beiden Anbieter und bringt nur das Endergebnis zurück.
- Wenn „Use Model“, „Extension Model“ oder „Ask Claude“ auf deinem Gerät nicht angeboten wird, nicht durch API-Schlüssel oder kostenpflichtige Dienste ersetzen. Dann ist diese native Brücke auf dem Gerät nicht verfügbar.
