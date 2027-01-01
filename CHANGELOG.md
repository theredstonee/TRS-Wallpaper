# Changelog

## 1.5.0

**Neu**
- Zehn Panorama-Wallpaper: Ozean, Polarlicht, Umlaufbahn, Wolkenmeer, Seide, Tiefsee, Regenfenster, Flüssigmetall, Glaskugeln und Dünen. Jedes läuft als ein durchgehendes Bild über alle Monitore, auch wenn sie verschieden groß sind. Keines braucht Musik.
- Zwölf neue 3D-Wallpaper, ebenfalls über alle Monitore und ohne Musik:
  - Uhrwerk (zeigt deine Uhrzeit), Ringe und Murmelbahn
  - Miniaturstadt (Tag und Nacht nach deiner Uhr), Himmelsinseln und Maschine
  - Schwarzes Loch, Nachtzug und Aquarium (die Fische weichen der Maus aus)
  - Glasbänder, Samt und Keramik und Stabwellen
- Damit sind es 57 Wallpaper. Die Farben der neuen lassen sich in der App ändern.
- Filter „Panorama“ in der Übersicht.
- Eigene HTML-Wallpaper können mit `"span": true` ebenfalls über alle Monitore laufen.

**Verbessert**
- Alle neun Wechsel-Animationen sind neu gezeichnet: Glas mit Kanten und Spiegelungen, Papier mit Rückseite, Glut mit Funken und echte Schatten auf dem neuen Bild.
- Scherben, Kacheln, Lamellen, Feuer und Schmelzen laufen jetzt als eine Bewegung über alle Monitore.
- Die 3D-Wallpaper haben echte Schatten, Spiegelungen, runde Kanten und weicheres Leuchten.

## 1.4.2

**Behoben**
- Nach dem Schließen ließ sich das Fenster nicht mehr öffnen und meldete „Die Oberfläche kann nicht geladen werden“. Auch „Noch einmal versuchen“ half nicht.

## 1.4.1

**Behoben**
- `SHA256SUMS.txt` lässt sich jetzt auch unter Linux und in Git Bash direkt prüfen.

Die App ist sonst gleich wie 1.4.0.

## 1.4.0

**Neu**
- Drei Wallpaper für dein laufendes Lied: Pixelcover, Plattenspieler und Laufschrift. Dazu Skyline und Würfelwand in 3D.
- Noch mehr Musik: Bühne mit Lasern und Publikum, Kassette, Klangkugel, Helix und Taktleiste, deren Balken direkt aus der Taskleiste wachsen.
- Noch mehr 3D: Galaxie und Domino. Damit sind es 35 Wallpaper.
- Die Wallpaper kennen jetzt die Taskleiste. Texte, Cover und Balken stehen darüber, auch wenn du sie ausblendest oder verschiebst. Der Ersteller zeigt sie beim Bauen an.
- Musik anhalten, vor und zurück: oben in der App und im Menü neben der Uhr. Funktioniert mit Spotify und anderen Playern.
- Sieben weitere Wechsel-Animationen: Umblättern, Kugel, Umkippen, Lamellen, Verbrennen, Strudel und Schmelzen. Die App wählt passend zum Wallpaper, oder du legst für jedes Wallpaper fest, wie es kommt und geht.
- Ersteller: Cover, Liedtext, Fortschritt und 3D-Körper als neue Ebenen. Bilder und Cover gibt es auch als drehenden Würfel.
- Ersteller: Auftritts-Animationen, animierte Buchstaben, neue Bewegungen und Partikel. Ebenen können die Farbe des Covers annehmen und nur erscheinen, wenn Musik läuft.
- Ersteller: Rechtsklick-Menü, Ausrichten per Klick, Aussehen von einer Ebene auf die andere übertragen und vier neue Vorlagen.

**Verbessert**
- Wallpaper, die der Maus folgen, kippen nicht mehr zu weit, wenn die Maus auf einem anderen Monitor ist.
- Fremde HTML-Wallpaper bekommen beim Wechsel kein Bild mehr, auf dem ein Liedtitel zu sehen ist.

## 1.3.1

**Behoben**
- Direkt nach einem Update meldete das Fenster manchmal „Die Oberfläche kann nicht geladen werden“. Die App wartet jetzt, bis die alte Version ganz beendet ist.

## 1.3.0

**Neu**
- Wechsel direkt auf dem Monitor: Ein Kristall schlägt ein und das alte Bild zersplittert in 3D. Alternativ klappen Kacheln weg, oder es geht ohne Effekt.
- TRS Jukebox zeigt das laufende Lied mit Cover in 3D. Funktioniert mit Spotify und anderen Playern, ohne Anmeldung.
- Neue 3D-Wallpaper: Soundscape, Core, Tunnel und Planet. Crystals und Hex sind jetzt ebenfalls echtes 3D.
- Ersteller: Ebenen im Raum neigen, 3D-Schrift, Drehen und Wippen in 3D, dazu zwei neue Vorlagen.
- Die Monitore und Vorschaubilder in der App bewegen sich räumlich mit der Maus.
- Das Setup erkennt eine vorhandene Version und bietet ein Update an. Ordner, Autostart und Desktop-Symbol bleiben, die Wallpaper kommen danach von selbst wieder.

**Verbessert**
- Code Rain sieht wieder aus wie früher, ohne Schriftzug und ohne Schatten zwischen den Zeichen.

**Behoben**
- Beim Wechsel blieb manchmal das alte Wallpaper stehen.
- Musik-Wallpaper reagieren jetzt auch, wenn die Musik nicht über das Standardgerät läuft, zum Beispiel bei einem GoXLR. Der Ausgang lässt sich auch fest wählen.

## 1.2.0

**Neu**
- Ersteller: Bilder, Videos, Text, Uhr, Formen, Partikel, Wellen, Musikbalken und Systemwerte frei übereinanderlegen. Mit Vorlagen, Ebenen, Rückgängig und automatischem Speichern.
- Eigenes Wallpaper je Monitor. Zieh es einfach auf den Bildschirm in der App.
- Jedes mitgelieferte Wallpaper lässt sich anpassen: Farben, Texte, Tempo und mehr.
- Musik-Wallpaper folgen dem Ton, der gerade läuft.
- Acht neue Wallpaper: Circuit, Crystals, Embers, Hex, Lava, Peaks, Storm und Vinyl.
- Umbenennen, Duplizieren, Löschen in den Papierkorb und Teilen als `.trswall`-Datei.
- Dateien lassen sich direkt ins Fenster ziehen.
- Neue Oberfläche, die deine Monitore mit laufendem Hintergrund zeigt.

**Verbessert**
- Alle zehn bisherigen Wallpaper sind neu gebaut. Code Rain und die Uhr zeichnen nur noch so oft wie nötig.
- Bildrate wählbar: 30, 60 oder unbegrenzt.
- Animationen laufen auf jedem Monitor gleich schnell.

**Behoben**
- Der Installer übernimmt beim Update, ob „Mit Windows starten“ an oder aus ist.

## 1.1.0

Erste Veröffentlichung unter dem Namen **TRS Live Desktop** (vorher „TRS Wallpaper“).

**Neu**
- Installer mit animiertem Intro und dunklem Design. Ein Klick oder Tastendruck überspringt das Intro.
- Einstellungen und Wallpaper aus Version 1.0 werden automatisch übernommen.
- Ein zweiter Start öffnet das vorhandene Fenster, statt nichts zu tun.
- Der Schalter „Auf allen Monitoren“ wirkt sofort, ohne Neustart.
- Hinweis, wenn die WebView2 Runtime fehlt.
- Fehlerprotokoll unter `%APPDATA%\TRS Live Desktop\log.txt`.
- Umstieg auf .NET 10.

**Behoben**
- „Wallpaper stoppen“ bleibt jetzt auch nach einem Neustart aktiv.
- Der Autostart lässt sich im Installer wirklich abwählen.
- Kaputte Umlaute in der Oberfläche.
- Der HTML-Import kopiert nur noch verwendete Dateien und überschreibt die gewählte Datei nicht mehr.
- Große Importe frieren das Fenster nicht mehr ein.
- Importierte Videos können Ton abspielen.
- Bei einer Vollbild-App wird das verdeckte Wallpaper wirklich angehalten.
- Das Wallpaper kommt nach einem Explorer-Neustart oder Monitorwechsel zurück.
- Das aktive Wallpaper ist direkt nach dem Start markiert.
- Mitgelieferte Wallpaper werden bei Updates aktualisiert, eigene Änderungen bleiben erhalten.
