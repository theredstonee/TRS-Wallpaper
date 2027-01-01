# TRS Live Desktop

Animierte Hintergründe für Windows im **TheRedStonee**-Design: dunkel, rot und hinter deinen
Desktop-Icons. Mit dabei ist ein Hintergrund, der CPU, RAM, Speicher und Netzwerk live anzeigt.

![TRS System Monitor](wallpapers/trs-monitor/preview.png)

## Download

Die aktuelle Version gibt es unter [Releases](https://github.com/theredstonee/TRS-Live-Desktop/releases/latest):

- **`TRS-Live-Desktop-Setup-….exe`**: Installer, braucht keine Administratorrechte
- **`TRS-Live-Desktop-Portable-….zip`**: entpacken und starten

Benötigt Windows 10 oder 11 (64 Bit) und die
[WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), die in Windows 11 enthalten ist.

> Die Dateien sind nicht signiert, deshalb kann Windows SmartScreen warnen. Mit `SHA256SUMS.txt`
> kannst du prüfen, ob dein Download unverändert ist.

## Funktionen

- Zeigt Hintergründe hinter den Desktop-Icons an, auch unter Windows 11 24H2
- Videos, Bilder, GIFs und eigene HTML-Seiten als Hintergrund
- Ein Hintergrund auf allen Monitoren
- Pause, sobald eine Vollbild-App läuft
- Symbol im Infobereich und Start mit Windows

## Mitgelieferte Hintergründe

| Name | Beschreibung |
|------|--------------|
| TRS System Monitor | CPU, RAM, Speicher und Netzwerk live |
| TRS Logo Pulse | Logo mit pulsierenden Ringen |
| TRS Particle Network | Vernetzte Partikel |
| TRS Code Rain | Fallende Zeichen |
| TRS Red Waves | Fließende Wellen |
| TRS Hyperspace | Flug durch ein Sternenfeld |
| TRS Synthwave | Retro-Raster mit Sonne |
| TRS Aurora | Treibende Lichtschleier |
| TRS Clock | Große Uhr |
| TRS Equalizer | Animierte Balken (reagieren nicht auf Ton) |

## Eigene Hintergründe

Am einfachsten über **+ Hinzufügen** in der App. Von Hand ist ein Hintergrund ein Ordner unter
`%APPDATA%\TRS Live Desktop\wallpapers\<name>\` mit `project.json`, `index.html` und `preview.png` (16:9):

```json
{
  "title": "Mein Hintergrund",
  "type": "scene",
  "file": "index.html",
  "preview": "preview.png",
  "description": "Beschreibung",
  "author": "Dein Name",
  "liveStats": false
}
```

Mit `"liveStats": true` bekommt die Seite jede Sekunde Systemwerte:

```js
window.chrome.webview.addEventListener('message', e => {
  if (e.data.type === 'stats') {
    const { cpu, ram, disk, netDownMbps, netUpMbps } = e.data.data;
  }
  if (e.data.type === 'visibility') {
    // e.data.visible === false: Animation anhalten
  }
});
```

Verwende nur Videos, Bilder und Seiten, für die du die nötigen Rechte hast.

## Bauen

Benötigt das [.NET 10 SDK](https://dotnet.microsoft.com/download) und für den Installer
[Inno Setup 6.7 oder neuer](https://jrsoftware.org/isinfo.php).

```powershell
.\build.ps1                  # App, portable Version und Installer
.\build.ps1 -SkipInstaller   # ohne Installer
```

Die Ergebnisse liegen in `dist\`.

## Datenschutz

- Die App selbst hat keine Telemetrie, keine Konten und sendet keine Daten.
- Systemwerte werden nur lokal gelesen und angezeigt.
- Einstellungen und Hintergründe liegen unter `%APPDATA%\TRS Live Desktop`.
- Zur Anzeige wird die WebView2 Runtime von Microsoft verwendet. Für sie gilt die Datenschutzerklärung von Microsoft.
- Importierte HTML-Seiten können selbst Inhalte aus dem Internet laden.

## Rechtliches

TRS Live Desktop ist ein unabhängiges Projekt und steht in keiner Verbindung zu Microsoft oder zu
anderen Anbietern von Hintergrund-Software. Windows, .NET und WebView2 sind Marken von Microsoft.

Code, Logo und mitgelieferte Hintergründe stammen von TheRedStonee und stehen unter der
[MIT-Lizenz](LICENSE). Hinweise zu enthaltenen Komponenten stehen in
[THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
