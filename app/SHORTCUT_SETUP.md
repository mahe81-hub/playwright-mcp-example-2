# Doppelblick auf dem iPhone einmalig verbinden

Diese Einrichtung nutzt ausschließlich die offiziellen iPhone-Aktionen von Apple, ChatGPT und Claude. Sie benötigt **keinen API-Schlüssel, keinen eigenen Server und kein kostenpflichtiges Zusatzkonto**. Die Anfragen zählen zu den normalen Nutzungslimits deiner ChatGPT- und Claude-Konten. Bei ausgeschöpftem Limit kann der Ablauf abbrechen.

## Voraussetzungen

- ChatGPT und Claude sind auf dem iPhone installiert und angemeldet.
- Apple Intelligence und die ChatGPT-Erweiterung sind auf dem iPhone verfügbar und eingerichtet.
- Die Claude-App ist aktuell; ihre Aktion **„Ask Claude“** ist in Kurzbefehle verfügbar.

Apple bestätigt, dass die Kurzbefehle-Aktion **„Use Model“** das **„Extension Model“ (ChatGPT)** verwenden kann. Anthropic bestätigt die iOS-Kurzbefehle-Aktion **„Ask Claude“**. Die Verfügbarkeit einzelner Aktionen hängt von Gerät, iOS-Version, Sprache, Region und App-Version ab.

Offizielle Anleitungen:
- [Apple: Apple Intelligence in Kurzbefehle verwenden](https://support.apple.com/guide/shortcuts/use-apple-intelligence-in-shortcuts-tpg3vrvwmclv/ios)
- [Anthropic: Claude-App-Intents und Kurzbefehle auf iOS](https://support.claude.com/en/articles/10263469-use-claude-app-intents-shortcuts-and-widgets-on-ios)

## Kurzbefehl erzeugen

1. Öffne Apples App **Kurzbefehle**.
2. Erstelle einen neuen Kurzbefehl und nenne ihn exakt **Doppelblick**.
3. Wenn deine Kurzbefehle-App das Erstellen durch Beschreibung anbietet, kannst du die folgende Anweisung verwenden. Falls diese Funktion fehlt, erstelle die Aktionen nach der anschließenden manuellen Anleitung.
4. Kontrolliere danach jede Aktion und ihre Eingabe-/Ausgabevariable. Eine automatisch erzeugte Kurzbefehlsfolge ist nicht allein deshalb korrekt, weil sie sich speichern lässt.

### Beschreibung zum Einfügen in „Kurzbefehl beschreiben“

Erstelle einen Kurzbefehl namens Doppelblick. Er erhält als Eingabe einen JSON-Text mit den Schlüsseln „question“ und „context“. Wandle die Eingabe mit „Get Dictionary from Input“ in ein Wörterbuch um und lies beide Werte aus. „question“ ist die letzte ursprüngliche Nutzerfrage; „context“ enthält den bisherigen Gesprächsverlauf mit Sprecherkennzeichnung. Falls „question“ fehlt oder leer ist, zeige eine verständliche Fehlermeldung und brich ab.

**Schritt 1 – ChatGPT antwortet zuerst:**
Verwende die Kurzbefehle-Aktion „Use Model“ und wähle ausdrücklich „Extension Model“ (ChatGPT). Übergib „question“ als eigentliche Aufgabe und „context“ als Hintergrund. Bitte ChatGPT, zuerst die letzte Nutzerfrage eigenständig zu beantworten; nutze den Verlauf nur als Kontext und übernimm frühere KI-Antworten nicht ungeprüft. Trenne Fakten und Annahmen, lege Unsicherheiten offen und erfinde keine Quellen, Tests oder Live-Prüfungen. Speichere die vollständige Ausgabe als „ChatGPT-Erstantwort“.

**Schritt 2 – Claude antwortet und prüft ChatGPT:**
Verwende die Claude-Aktion „Ask Claude“. Übergib „question“, „context“ und „ChatGPT-Erstantwort“. Die Anweisung an Claude muss ausdrücklich diese Reihenfolge enthalten:
1. Beantworte zuerst „question“ eigenständig und vollständig. Nutze „context“ nur als Gesprächshintergrund. Übernimm ChatGPTs Antwort nicht ungeprüft.
2. Vergleiche danach deine Antwort mit „ChatGPT-Erstantwort“.
3. Nenne konkrete Übereinstimmungen, Fehler, unbelegte Behauptungen, ausgelassene Risiken und echte Widersprüche. Begründe jeden Kritikpunkt. Bestätige ausdrücklich richtige Punkte.
4. Kennzeichne Unsicherheiten und fehlende Belege. Behaupte keine Prüfung, die du nicht ausgeführt hast.
Gib die eigenständige Antwort und die anschließende Gegenprüfung zusammen aus. Speichere die Ausgabe als „Claude-Gegenprüfung“.

**Schritt 3 – ChatGPT prüft Claude und formuliert das Ergebnis:**
Verwende erneut „Use Model“ mit „Extension Model“ (ChatGPT). Übergib „question“, „context“, „ChatGPT-Erstantwort“ und „Claude-Gegenprüfung“. Bitte ChatGPT, Claudes Einwände einzeln zu bewerten, berechtigte Korrekturen zu übernehmen und unbegründete Einwände zurückzuweisen. Es soll auch die ursprüngliche ChatGPT-Antwort kritisch prüfen, verbleibende Meinungsverschiedenheiten und Unsicherheiten nennen und eine verbesserte, vollständige Schlussantwort formulieren. Keine Einigkeit vortäuschen und keine Quellen oder Tests erfinden. Speichere die Ausgabe als „Doppelblick-Schlussantwort“.

**Schritt 4 – Ergebnis zurückgeben:**
Gib „Doppelblick-Schlussantwort“ als letzten Text-Ausgabewert des Kurzbefehls zurück. Öffne keine selbst zusammengesetzte URL und verwende keine zusätzliche URL-Kodierung. Die App startet den Kurzbefehl über Apples dokumentierte x-callback-URL. iOS hängt die Schlussantwort automatisch als Parameter „result“ an die Rücksprungadresse an und öffnet Doppelblick wieder. Bei Abbruch oder Fehler verwendet iOS die getrennten Rücksprungadressen für „x-cancel“ beziehungsweise „x-error“.

Der Kurzbefehl darf keine anderen Apps, Konten, Dateien oder Einstellungen verändern. Er darf keine API-Schlüssel, zusätzlichen Dienste oder kostenpflichtigen Aktionen verwenden.

### Manuelle Einrichtung – falls „Kurzbefehl beschreiben“ fehlt

Füge die folgenden Aktionen in genau dieser Reihenfolge hinzu. In der Suche der Kurzbefehle-App können Aktionsnamen je nach Systemsprache übersetzt angezeigt werden:

1. **Wörterbuch aus Eingabe abrufen** („Get Dictionary from Input“). Als Eingabe dient die übergebene Kurzbefehleingabe.
2. **Wörterbuchwert abrufen** („Get Dictionary Value“). Schlüssel: `question`. Speichere den Wert als ursprüngliche Frage. Füge eine zweite „Wörterbuchwert abrufen“-Aktion mit Schlüssel `context` hinzu und speichere den bisherigen Gesprächsverlauf.
3. **Modell verwenden** („Use Model“). Modell: **Extension Model / ChatGPT**. Eingabe: die Variable „question“ als Aufgabe und „context“ als Gesprächshintergrund; ChatGPT soll die letzte Nutzerfrage eigenständig beantworten. Folgefragen/Follow Up ausschalten. Ausgabe als „ChatGPT-Erstantwort“ weiterverwenden.
4. **Ask Claude**. Eingabe: ursprüngliche Frage, Gesprächskontext und „ChatGPT-Erstantwort“, mit der oben beschriebenen Reihenfolge: erst eigenständig antworten, dann ChatGPT kritisch prüfen. Ausgabe als „Claude-Gegenprüfung“ weiterverwenden.
5. **Modell verwenden** („Use Model“). Wieder **Extension Model / ChatGPT**. Eingabe: ursprüngliche Frage, Gesprächskontext, ChatGPT-Erstantwort und Claude-Gegenprüfung. ChatGPT soll die Kritik einzeln bewerten und die Schlussantwort formulieren. Folgefragen/Follow Up ausschalten.
6. **Text**. Füge als einzigen Inhalt die Ausgabe der zweiten „Use Model“-Aktion ein. Diese Text-Aktion muss die letzte Aktion sein, damit iOS die Schlussantwort als Kurzbefehls-Ergebnis zurückgeben kann.

Füge **keine** Aktion zum Öffnen einer URL hinzu. Die Rückkehr zur App übernimmt die x-callback-Adresse, mit der Doppelblick den Kurzbefehl startet.

## Danach

1. Öffne Doppelblick in Safari.
2. Schreibe deine Frage und tippe auf **An beide KIs senden**.
3. iOS sollte den Kurzbefehl **Doppelblick** öffnen.
4. Der Kurzbefehl führt die drei Modellschritte nacheinander aus: ChatGPT-Erstantwort, Claude-Gegenprüfung, ChatGPT-Schlussantwort.
5. Am Ende öffnet er die Doppelblick-Seite wieder. Die Schlussantwort sollte im Gespräch erscheinen.

## Vor dem ersten echten Einsatz testen

Nutze eine harmlose Testfrage, zum Beispiel: „Nenne drei Möglichkeiten, Wasser zu sparen.“ Prüfe dabei:
- Werden tatsächlich alle drei Modellaktionen ausgeführt?
- Erhält Claude sowohl die Frage als auch die ChatGPT-Erstantwort?
- Erhält ChatGPT im letzten Schritt Claudes vollständige Gegenprüfung?
- Öffnet sich am Ende die Doppelblick-Seite wieder und erscheint die Schlussantwort?

Wenn ein Schritt fehlt, nicht als funktionierend betrachten. Erst die betreffende Aktion und ihre Variablen korrigieren.

## Wichtige Grenzen

- Das ist eine native iPhone-Kurzbefehls-Orchestrierung, keine heimliche Steuerung der ChatGPT- oder Claude-Weboberflächen.
- ChatGPT wird über Apples „Use Model“ mit „Extension Model“ angesprochen; Claude über seine offizielle iOS-„Ask Claude“-Aktion.
- Die Modelle antworten nacheinander, nicht gleichzeitig. Claude sieht bei seiner Gegenprüfung die erste ChatGPT-Antwort; seine Antwort ist deshalb keine verblindete Erstbewertung.
- Die Nutzung zählt zu den jeweiligen Kontolimits. Bei ausgeschöpftem kostenlosen Kontingent kann der Ablauf abbrechen. Keine kostenpflichtigen Alternativen aktivieren.
- Die Antworten sind nicht automatisch wahr. Wichtige Aussagen müssen weiterhin anhand belastbarer Quellen geprüft werden.
- Die Web-App speichert Gespräch und Ergebnis lokal und unverschlüsselt in diesem Browser. Die Frage wird an die beiden Anbieter übermittelt; die Web-App selbst benötigt dafür keinen eigenen Server.
- Apple dokumentiert den x-callback-Mechanismus zur Rückgabe von Ergebnissen sowie Fehler-/Abbruchmeldungen: [Apple: x-callback-url mit Kurzbefehlen verwenden](https://support.apple.com/guide/shortcuts/apdcd7f20a6f/ios).
- Wenn „Use Model“, „Extension Model“ oder „Ask Claude“ auf deinem Gerät nicht angeboten wird, nicht durch API-Schlüssel oder kostenpflichtige Dienste ersetzen. Dann ist diese native Brücke auf dem Gerät nicht verfügbar.