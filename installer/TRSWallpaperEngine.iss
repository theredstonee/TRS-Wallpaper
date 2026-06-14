; ============================================================
;  TRS Wallpaper Engine — Inno Setup script
;  Builds: dist\TRS-Wallpaper-Engine-Setup.exe
; ============================================================

#define MyAppName "TRS Wallpaper"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "TheRedStonee"
#define MyAppURL "https://theredstonee.de"
#define MyAppExe "TRSWallpaper.exe"
#define SrcDir "..\publish"
#define AssetsDir "..\src\TRSWallpaperEngine\Assets"

[Setup]
AppId={{8F4C2D71-9A3E-4C5B-B1A7-TRSWALLENGINE}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
DefaultDirName={autopf}\TheRedStonee\{#MyAppName}
DefaultGroupName=TheRedStonee
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\{#MyAppExe}
UninstallDisplayName={#MyAppName}
OutputDir=..\dist
OutputBaseFilename=TRS-Wallpaper-Setup
SetupIconFile={#AssetsDir}\app.ico
LicenseFile=..\LICENSE
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; Per-user install: no admin rights, no UAC prompt — runs straight through.
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
WizardImageStretch=yes
DisableWelcomePage=no
ShowLanguageDialog=no

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "autostart"; Description: "TRS Wallpaper mit Windows starten"; GroupDescription: "Autostart:"

[Files]
Source: "{#SrcDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "..\THIRD-PARTY-NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"; Tasks: desktopicon

[Registry]
; Start with Windows (silently, straight into the tray).
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; \
  ValueType: string; ValueName: "TRSWallpaper"; \
  ValueData: """{app}\{#MyAppExe}"" --silent"; \
  Flags: uninsdeletevalue; Tasks: autostart
; Remove the old pre-rename autostart entry if present.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; \
  ValueType: none; ValueName: "TRSWallpaperEngine"; Flags: deletevalue uninsdeletevalue

[Run]
Filename: "{app}\{#MyAppExe}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; \
  Flags: nowait postinstall skipifsilent

[UninstallRun]
; Make sure the engine isn't running while we remove it.
Filename: "{sys}\taskkill.exe"; Parameters: "/IM {#MyAppExe} /F"; \
  Flags: runhidden skipifdoesntexist; RunOnceId: "KillEngine"

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
