# Changelog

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
