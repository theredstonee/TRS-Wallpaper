#ifndef MyAppName
  #define MyAppName "TRS Live Desktop"
  #define MyAppGuid "8F4C2D71-9A3E-4C5B-B1A7-TRSWALLENGINE"
  #define MyAppExe "TRSLiveDesktop.exe"
  #define MyRunValue "TRSLiveDesktop"
  #define MyMutex "TRSLiveDesktop_SingleInstance"
  #define Payload "..\publish"
#endif
#ifndef MyAppVersion
  #define MyAppVersion "1.3.1"
#endif
#define MyAppPublisher "TheRedStonee"
#define MyAppURL "https://github.com/theredstonee/TRS-Live-Desktop"
#define OldAppExe "TRSWallpaper.exe"
#define Assets "..\build\installer"

[Setup]
; Die ID bleibt gleich, damit 1.0 ersetzt wird
AppId={{{#MyAppGuid}}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
VersionInfoVersion={#MyAppVersion}
DefaultDirName={code:InstallDir}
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
german.UpdateTitle=Update bereit
english.UpdateTitle=Update ready
german.RepairTitle=Bereits installiert
english.RepairTitle=Already installed
german.UpdateHint={#MyAppName} ist schon auf diesem PC.
english.UpdateHint={#MyAppName} is already on this PC.
german.UpdateVersions=Version %1 wird auf %2 aktualisiert.
english.UpdateVersions=Version %1 will be updated to %2.
german.RepairVersions=Version %1 wird noch einmal frisch installiert.
english.RepairVersions=Version %1 will be installed again.
german.KeepInfo=Das bleibt, wie es ist:%n%n     •  deine eigenen Wallpaper%n     •  deine Farben, Texte und Monitore%n     •  Autostart und Desktop-Symbol%n%nDie Wallpaper sind kurz weg und kommen danach von selbst wieder.
english.KeepInfo=These stay as they are:%n%n     •  your own wallpapers%n     •  your colors, texts and monitors%n     •  autostart and desktop icon%n%nYour wallpapers disappear briefly and come back on their own.
german.UpdateButton=Aktualisieren
english.UpdateButton=Update
german.RepairButton=Neu installieren
english.RepairButton=Reinstall
german.NewerInstalled=Auf diesem PC ist schon die neuere Version %1. Willst du wirklich auf die ältere Version %2 zurück?
english.NewerInstalled=The newer version %1 is already on this PC. Do you really want to go back to the older version %2?

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "autostart"; Description: "{cm:AutostartTask}"; GroupDescription: "Autostart:"

[Files]
Source: "{#Assets}\TRSIntro.exe"; Flags: dontcopy
Source: "{#Payload}\{#MyAppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"; Check: WantsDesktopIcon

[InstallDelete]
Type: files; Name: "{userprograms}\TheRedStonee\TRS Wallpaper*.lnk"
Type: files; Name: "{userprograms}\TheRedStonee\*TRS Wallpaper Engine*.lnk"
Type: files; Name: "{userdesktop}\TRS Wallpaper*.lnk"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "{#MyRunValue}"; Flags: deletevalue uninsdeletevalue
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "{#MyRunValue}"; ValueData: """{app}\{#MyAppExe}"" --silent"; Flags: uninsdeletevalue; Check: WantsAutostart

[Run]
Filename: "{app}\{#MyAppExe}"; Parameters: "--silent"; Flags: nowait; Check: WasRunning
Filename: "{app}\{#MyAppExe}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/IM {#MyAppExe} /T /F"; Flags: runhidden; RunOnceId: "StopApp"

[Code]
const
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{{#MyAppGuid}}}_is1';
  RunKey = 'Software\Microsoft\Windows\CurrentVersion\Run';

var
  TasksVisited, Updating, AppWasRunning, HadAutostart: Boolean;
  OldVersion, OldDir: String;
  VersionOrder: Integer;
  UpdatePage: TWizardPage;

// Version
function NextNumber(var Text: String): Integer;
var
  Dot: Integer;
begin
  Dot := Pos('.', Text);
  if Dot = 0 then
    Dot := Length(Text) + 1;
  Result := StrToIntDef(Copy(Text, 1, Dot - 1), 0);
  Delete(Text, 1, Dot);
end;

function CompareVersions(A, B: String): Integer;
var
  I, X, Y: Integer;
begin
  Result := 0;
  for I := 1 to 4 do
  begin
    X := NextNumber(A);
    Y := NextNumber(B);
    if X <> Y then
    begin
      if X < Y then
        Result := -1
      else
        Result := 1;
      exit;
    end;
  end;
end;

procedure FindInstalled;
begin
  if not RegQueryStringValue(HKCU, UninstallKey, 'DisplayVersion', OldVersion) then
    exit;
  if not RegQueryStringValue(HKCU, UninstallKey, 'InstallLocation', OldDir) then
    exit;
  OldDir := RemoveBackslashUnlessRoot(RemoveQuotes(OldDir));
  Updating := FileExists(AddBackslash(OldDir) + '{#MyAppExe}');
  VersionOrder := CompareVersions(OldVersion, '{#MyAppVersion}');
end;

function InstallDir(Param: String): String;
begin
  if Updating then
    Result := OldDir
  else
    Result := ExpandConstant('{autopf}\TheRedStonee\{#MyAppName}');
end;

// Auswahl
function TasksGiven: Boolean;
begin
  Result := (ExpandConstant('{param:TASKS|-}') <> '-') or (ExpandConstant('{param:MERGETASKS|-}') <> '-');
end;

function KeepsChoices: Boolean;
begin
  Result := Updating and not TasksGiven;
end;

function WantsAutostart: Boolean;
begin
  if KeepsChoices then
    Result := HadAutostart
  else
    Result := WizardIsTaskSelected('autostart');
end;

function WantsDesktopIcon: Boolean;
begin
  if KeepsChoices then
    Result := FileExists(ExpandConstant('{autodesktop}\{#MyAppName}.lnk'))
  else
    Result := WizardIsTaskSelected('desktopicon');
end;

function WasRunning: Boolean;
begin
  Result := AppWasRunning;
end;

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
  Result := True;
  FindInstalled;
  if Updating and (VersionOrder > 0) then
  begin
    Log('Newer version installed: ' + OldVersion);
    Result := not WizardSilent
      and (MsgBox(FmtMessage(CustomMessage('NewerInstalled'), [OldVersion, '{#MyAppVersion}']), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES);
    if not Result then
      exit;
  end;
  if not WizardSilent and not SkipIntro then
    PlayIntro;
end;

procedure KeepAutostartChoice;
var
  Current: String;
begin
  if not RegValueExists(HKCU, UninstallKey, 'DisplayVersion') then
    exit;
  if RegQueryStringValue(HKCU, RunKey, '{#MyRunValue}', Current) or RegQueryStringValue(HKCU, RunKey, 'TRSWallpaper', Current)
    or RegQueryStringValue(HKCU, RunKey, 'TRSWallpaperEngine', Current) then
    WizardSelectTasks('autostart')
  else
    WizardSelectTasks('!autostart');
end;

procedure AddLine(const Text: String; Top, Size: Integer; Bold: Boolean);
var
  Line: TNewStaticText;
begin
  Line := TNewStaticText.Create(UpdatePage);
  Line.Parent := UpdatePage.Surface;
  Line.AutoSize := False;
  Line.WordWrap := True;
  Line.Top := ScaleY(Top);
  Line.Width := UpdatePage.SurfaceWidth;
  Line.Height := UpdatePage.SurfaceHeight - Line.Top;
  Line.Font.Size := Size;
  if Bold then
    Line.Font.Style := [fsBold];
  Line.Caption := Text;
end;

procedure InitializeWizard;
begin
  WizardForm.BringToFront;
  if not Updating then
    exit;
  if VersionOrder = 0 then
  begin
    UpdatePage := CreateCustomPage(wpWelcome, CustomMessage('RepairTitle'), CustomMessage('UpdateHint'));
    AddLine(FmtMessage(CustomMessage('RepairVersions'), [OldVersion]), 4, 12, True);
  end
  else
  begin
    UpdatePage := CreateCustomPage(wpWelcome, CustomMessage('UpdateTitle'), CustomMessage('UpdateHint'));
    AddLine(FmtMessage(CustomMessage('UpdateVersions'), [OldVersion, '{#MyAppVersion}']), 4, 12, True);
  end;
  AddLine(CustomMessage('KeepInfo'), 44, 9, False);
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := Updating and ((PageID = wpLicense) or (PageID = wpSelectDir) or ((PageID = wpSelectTasks) and not TasksGiven));
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if Updating and (CurPageID = UpdatePage.ID) then
  begin
    if VersionOrder = 0 then
      WizardForm.NextButton.Caption := CustomMessage('RepairButton')
    else
      WizardForm.NextButton.Caption := CustomMessage('UpdateButton');
  end;
  if (CurPageID = wpSelectTasks) and not TasksVisited then
  begin
    TasksVisited := True;
    if not TasksGiven then
      KeepAutostartChoice;
  end;
end;

procedure StopProcess(const ExeName: String);
var
  ResultCode: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM ' + ExeName + ' /T /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure RemoveOldVersion;
var
  Uninstaller: String;
  ResultCode, Waited: Integer;
begin
  if OldDir = '' then
    exit;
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
  AppWasRunning := CheckForMutexes('{#MyMutex}');
  HadAutostart := RegValueExists(HKCU, RunKey, '{#MyRunValue}');
  StopProcess('{#OldAppExe}');
  StopProcess('{#MyAppExe}');
  RemoveOldVersion;
  Sleep(500);
  Result := '';
end;
