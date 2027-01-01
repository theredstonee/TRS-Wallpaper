# Changelog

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
