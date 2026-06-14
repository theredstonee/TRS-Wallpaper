# TRS Wallpaper

Eine eigene Live-Wallpaper-App für Windows im **TheRedStonee**-Design — dunkel, rot,
poliert. Spielt animierte Wallpaper hinter den Desktop-Icons ab und bringt ein
eingebautes **System-Monitor-Wallpaper** (CPU / RAM / Speicher / Netzwerk) im RedMonitor-Look mit.

![TRS System Monitor](wallpapers/trs-monitor/preview.png)

## Features

- **Echte Wallpaper-Engine** — rendert hinter den Desktop-Icons (WorkerW / Progman, inkl. Windows 11 24H2).
- **Universeller Renderer** über WebView2 — jeder Wallpaper-Typ ist ein HTML-Bundle:
  Video, Web/HTML, GIF/Bild und eigene TRS-Szenen.
- **Live System-Monitor** — CPU, RAM, Speicher und Netzwerk als Ring-Gauges plus Uhr.
- **10 vorgefertigte TRS-Wallpaper** (siehe unten).
- **Multi-Monitor** — ein Wallpaper auf allen Bildschirmen.
- **Pause bei Vollbild-App** — spart Leistung bei Games/Videos.
- **System-Tray** + Autostart mit Windows.
- **Installer** mit Desktop-Verknüpfung und Autostart-Option.

## Mitgelieferte Wallpaper

| # | Name | Typ |
|---|------|-----|
| 1 | TRS System Monitor | monitor (live) |
| 2 | TRS Logo Pulse | scene |
| 3 | TRS Particle Network | web (interaktiv) |
| 4 | TRS Matrix Rain | scene |
| 5 | TRS Red Waves | scene |
| 6 | TRS Hyperspace | scene |
| 7 | TRS Synthwave | scene |
| 8 | TRS Aurora | scene |
| 9 | TRS Clock | scene |
| 10 | TRS Equalizer | scene |

## Bauen

Voraussetzungen: **.NET 8 SDK**, **WebView2 Runtime** (auf Windows 11 vorhanden),
optional **Inno Setup 6** für den Installer (`winget install JRSoftware.InnoSetup`).

```powershell
# App + Installer bauen
.\build.ps1

# Nur die App (ohne Installer)
.\build.ps1 -SkipInstaller
```

Ergebnis:
- **Portable App:** `publish\TRSWallpaperEngine.exe` — **eine einzige Datei** (~68 MB,
  self-contained, Wallpaper eingebettet, braucht kein installiertes .NET). Doppelklick genügt.
- **Installer:** `dist\TRS-Wallpaper-Engine-Setup.exe` — eine Setup-EXE mit Wizard,
  installiert pro Benutzer (kein Admin/UAC nötig), legt Verknüpfungen an und richtet Autostart ein.

> Erststart kann ein paar Sekunden dauern (die Single-File-EXE entpackt sich einmalig).
> Bei der SmartScreen-Meldung: „Weitere Informationen" → „Trotzdem ausführen".

## Eigene Wallpaper hinzufügen

Ein Wallpaper ist ein Ordner unter
`%APPDATA%\TRS Wallpaper\wallpapers\<name>\` mit:

```
project.json     # Metadaten (siehe unten)
index.html       # Einstiegspunkt — alles rendert über WebView2
preview.png      # Vorschaubild (16:9)
```

`project.json`:

```json
{
  "title": "Mein Wallpaper",
  "type": "scene",
  "file": "index.html",
  "preview": "preview.png",
  "description": "Beschreibung",
  "author": "TheRedStonee",
  "liveStats": false
}
```

Setzt du `"type": "monitor"` oder `"liveStats": true`, schickt die Engine jede Sekunde
Live-Systemwerte an das Wallpaper:

```js
window.chrome.webview.addEventListener('message', e => {
  if (e.data.type === 'stats') {
    const d = e.data.data; // { cpu, ram, ramUsedGb, ramTotalGb, disk, net, netDownMbps, ... }
  }
  if (e.data.type === 'visibility') {
    // e.data.visible === false  ->  pausieren (Vollbild-App aktiv)
  }
});
```

### Video oder GIF als Wallpaper

`index.html` mit `<video src="clip.mp4" autoplay loop muted>` bzw.
`<img src="anim.gif">`, Datei in den Ordner legen, fertig.

## Technik

- **C# / .NET 8 / WPF** + **WinForms** (nur Tray / Screen / Netzwerk).
- **WebView2** als universeller Renderer.
- Desktop-Hooking via P/Invoke (`SetParent` in die WorkerW/Progman-Ebene, `HWND_BOTTOM`).
- System-Werte ohne Fremdbibliotheken (PerformanceCounter, GlobalMemoryStatusEx, NetworkInterface).

## Datenschutz

TRS Wallpaper ist **vollständig offline**:

- **Keine Telemetrie, kein Tracking, keine Konten.** Die App sendet keinerlei Daten ins Internet.
- System-Werte (CPU, RAM, Speicher, Netzwerk) werden **nur lokal** gelesen und auf deinem
  eigenen Desktop angezeigt — sie verlassen das Gerät nie.
- Einstellungen und Wallpaper liegen lokal unter `%APPDATA%\TRS Wallpaper`.
- WebView2 lädt ausschließlich **lokale** Wallpaper-Inhalte; Hintergrund-Netzwerk
  (Telemetrie, SmartScreen-, Update-Pings) ist deaktiviert.
- Selbst importierte HTML-Wallpaper können eigene Netzwerkzugriffe machen — das liegt dann
  beim jeweiligen Wallpaper, nicht bei der App.

## Namensrechte

- „TRS Wallpaper" und „TheRedStonee" sind eigene Bezeichnungen. Logo und alle mitgelieferten
  Wallpaper wurden selbst erstellt.
- Es werden keine fremden Marken- oder Produktnamen verwendet.
- Verwendete Komponenten (Microsoft .NET, WebView2, Segoe-Systemschriften) werden im Rahmen
  ihrer jeweiligen Lizenzen genutzt.

## Lizenz

**MIT License** — © 2026 TheRedStonee (siehe [LICENSE](LICENSE)).
Fremdkomponenten unterliegen ihren eigenen Lizenzen (siehe
[THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt)).

---

© TheRedStonee · TRS Wallpaper v1.0
