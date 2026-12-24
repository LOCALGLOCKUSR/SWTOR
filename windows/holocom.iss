#define AppVersion GetEnv("HOLOCOM_VERSION")
#if AppVersion == ""
  #define AppVersion "0.3.0"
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
Name: "{userdesktop}\Jouer a SWTOR"; Filename: "{app}\Play-SWTOR.cmd"; WorkingDir: "{app}"; Comment: "Lance SWTOR et Holocom"
Name: "{userdesktop}\Holocom"; Filename: "{app}\Holocom.cmd"; WorkingDir: "{app}"; Comment: "Ouvre Holocom"
Name: "{group}\Holocom"; Filename: "{app}\Holocom.cmd"; WorkingDir: "{app}"
Name: "{group}\Jouer a SWTOR"; Filename: "{app}\Play-SWTOR.cmd"; WorkingDir: "{app}"

[Run]
Filename: "{app}\Holocom.cmd"; Description: "Ouvrir Holocom"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
