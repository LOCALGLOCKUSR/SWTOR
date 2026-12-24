#define AppVersion GetEnv("HOLOCOM_VERSION")
#if AppVersion == ""
  #define AppVersion "0.5.1"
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
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Files]
Source: "..\dist\Holocom\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userdesktop}\Jouer a SWTOR"; Filename: "{app}\Holocom.exe"; Parameters: "--play"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"; Comment: "Lance SWTOR et Holocom"
Name: "{userdesktop}\Holocom"; Filename: "{app}\Holocom.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"; Comment: "Ouvre Holocom"
Name: "{group}\Holocom"; Filename: "{app}\Holocom.exe"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"
Name: "{group}\Jouer a SWTOR"; Filename: "{app}\Holocom.exe"; Parameters: "--play"; WorkingDir: "{app}"; IconFilename: "{app}\Holocom.exe"

[Run]
Filename: "{app}\Holocom.exe"; Description: "Ouvrir Holocom"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
