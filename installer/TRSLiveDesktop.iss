#define MyAppName "TRS Live Desktop"
#define MyAppVersion "1.2.0"
#define MyAppPublisher "TheRedStonee"
#define MyAppURL "https://github.com/theredstonee/TRS-Live-Desktop"
#define MyAppExe "TRSLiveDesktop.exe"
#define OldAppExe "TRSWallpaper.exe"
#define Assets "..\build\installer"

[Setup]
; Die ID bleibt gleich, damit 1.0 ersetzt wird
AppId={{8F4C2D71-9A3E-4C5B-B1A7-TRSWALLENGINE}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
VersionInfoVersion={#MyAppVersion}
DefaultDirName={autopf}\TheRedStonee\{#MyAppName}
UsePreviousAppDir=no
UsePreviousGroup=no
DefaultGroupName=TheRedStonee
DisableProgramGroupPage=yes
DisableWelcomePage=yes
DisableReadyPage=yes
UninstallDisplayIcon={app}\{#MyAppExe}
UninstallDisplayName={#MyAppName}
OutputDir=..\dist
OutputBaseFilename=TRS-Live-Desktop-Setup-{#MyAppVersion}
SetupIconFile=..\src\TRSLiveDesktop\Assets\app.ico
LicenseFile=..\LICENSE
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern dark windows11
WizardBackColor=#120a0b
WizardImageFile={#Assets}\wizard.png
WizardSmallImageFile={#Assets}\wizard-small.png
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=no
ShowLanguageDialog=no

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
german.AutostartTask=Mit Windows starten
english.AutostartTask=Start with Windows

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "autostart"; Description: "{cm:AutostartTask}"; GroupDescription: "Autostart:"

[Files]
Source: "{#Assets}\TRSIntro.exe"; Flags: dontcopy
Source: "..\publish\{#MyAppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"; Tasks: desktopicon

[InstallDelete]
Type: files; Name: "{userprograms}\TheRedStonee\TRS Wallpaper*.lnk"
Type: files; Name: "{userprograms}\TheRedStonee\*TRS Wallpaper Engine*.lnk"
Type: files; Name: "{userdesktop}\TRS Wallpaper*.lnk"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "TRSLiveDesktop"; Flags: deletevalue uninsdeletevalue
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "TRSLiveDesktop"; ValueData: """{app}\{#MyAppExe}"" --silent"; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\{#MyAppExe}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/IM {#MyAppExe} /F"; Flags: runhidden; RunOnceId: "StopApp"

[Code]
const
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F4C2D71-9A3E-4C5B-B1A7-TRSWALLENGINE}}_is1';

var
  AutostartChecked: Boolean;

procedure PlayIntro;
var
  ResultCode: Integer;
begin
  try
    ExtractTemporaryFile('TRSIntro.exe');
    Exec(ExpandConstant('{tmp}\TRSIntro.exe'), '', '', SW_SHOWNORMAL, ewWaitUntilTerminated, ResultCode);
  except
    Log('Intro: ' + GetExceptionMessage);
  end;
end;

function SkipIntro: Boolean;
var
  I: Integer;
begin
  Result := False;
  for I := 1 to ParamCount do
    if CompareText(ParamStr(I), '/NOINTRO') = 0 then
      Result := True;
end;

function InitializeSetup: Boolean;
begin
  if not WizardSilent and not SkipIntro then
    PlayIntro;
  Result := True;
end;

procedure KeepAutostartChoice;
var
  Current: String;
begin
  if not RegValueExists(HKCU, UninstallKey, 'DisplayVersion') then
    exit;
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'TRSLiveDesktop', Current) then
    WizardSelectTasks('autostart')
  else
    WizardSelectTasks('!autostart');
end;

procedure InitializeWizard;
begin
  WizardForm.BringToFront;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = wpSelectTasks) and not AutostartChecked then
  begin
    AutostartChecked := True;
    if ExpandConstant('{param:TASKS|-}') = '-' then
      KeepAutostartChoice;
  end;
end;

procedure StopProcess(const ExeName: String);
var
  ResultCode: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM ' + ExeName + ' /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure RemoveOldVersion;
var
  OldDir, Uninstaller: String;
  ResultCode, Waited: Integer;
begin
  if not RegQueryStringValue(HKCU, UninstallKey, 'InstallLocation', OldDir) then
    exit;
  OldDir := RemoveQuotes(OldDir);
  if not FileExists(AddBackslash(OldDir) + '{#OldAppExe}') then
    exit;
  if not RegQueryStringValue(HKCU, UninstallKey, 'UninstallString', Uninstaller) then
    exit;

  Exec(RemoveQuotes(Uninstaller), '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Waited := 0;
  while FileExists(AddBackslash(OldDir) + '{#OldAppExe}') and (Waited < 15000) do
  begin
    Sleep(250);
    Waited := Waited + 250;
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopProcess('{#OldAppExe}');
  StopProcess('{#MyAppExe}');
  RemoveOldVersion;
  Sleep(500);
  Result := '';
end;
