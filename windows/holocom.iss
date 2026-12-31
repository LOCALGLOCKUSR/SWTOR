#define AppVersion GetEnv("HOLOCOM_VERSION")
#if AppVersion == ""
  #define AppVersion "0.8.1"
#endif

[Setup]
AppId={{8F3C2A71-6B14-4E90-9C2D-1A7B5E4D8F20}
AppName=Holocom
AppVersion={#AppVersion}
AppPublisher=Holocom
DefaultDirName={localappdata}\Holocom
DefaultGroupName=Holocom
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=Holocom-Setup
SetupIconFile=..\windows\holocom.ico
UninstallDisplayIcon={app}\Holocom.exe
Compression=lzma
SolidCompression=yes
UninstallDisplayName=Holocom
CloseApplications=yes
WizardStyle=modern
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "..\dist\Holocom\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: filesandordirs; Name: "{app}\app"
Type: files; Name: "{app}\launch-game.cjs"
Type: files; Name: "{app}\updating.lock"
Type: files; Name: "{userdesktop}\Jouer à SWTOR.lnk"
Type: files; Name: "{userdesktop}\Jouer a SWTOR.lnk"
Type: files; Name: "{group}\Jouer à SWTOR.lnk"
Type: files; Name: "{group}\Jouer a SWTOR.lnk"

[Icons]
Name: "{userdesktop}\Play SWTOR"; Filename: "{app}\Holocom.exe"; Parameters: "--play"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"; Comment: "Start SWTOR and Holocom"
Name: "{userdesktop}\Holocom"; Filename: "{app}\Holocom.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"; Comment: "Open Holocom"
Name: "{group}\Holocom"; Filename: "{app}\Holocom.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"
Name: "{group}\Play SWTOR"; Filename: "{app}\Holocom.exe"; Parameters: "--play"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"

[Run]
Filename: "{app}\Holocom.exe"; Description: "Open Holocom"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
// Holocom keeps running in the notification area, with its own node.exe, and would lock the files.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM Holocom.exe /T /F', '', SW_HIDE, ewWaitUntilTerminated, Code);
  if Code = 0 then Sleep(1000);
  Result := '';
end;
