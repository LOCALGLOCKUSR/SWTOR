; Steps added to the Tauri installer.

; Holocom 0.8 lived in the same folder, with .NET and Node.js next to the settings.
; Its program files are removed. config.json, overlay.html, holocom.log and game-icons-v2 stay.
!macro RemoveHolocom08
  ${If} ${FileExists} "$INSTDIR\unins000.exe"
  ${OrIf} ${FileExists} "$INSTDIR\runtime\node.exe"
    ; Lets Holocom close by itself when it started this installer.
    Sleep 1500
    nsExec::Exec '"$SYSDIR\taskkill.exe" /IM Holocom.exe /T /F'
    Pop $0
    Sleep 500
    RMDir /r "$INSTDIR\app"
    RMDir /r "$INSTDIR\runtime"
    RMDir /r "$INSTDIR\runtimes"
    RMDir /r "$INSTDIR\webview"
    RMDir /r "$INSTDIR\discord-assets"
    RMDir /r "$INSTDIR\cs"
    RMDir /r "$INSTDIR\de"
    RMDir /r "$INSTDIR\es"
    RMDir /r "$INSTDIR\fr"
    RMDir /r "$INSTDIR\it"
    RMDir /r "$INSTDIR\ja"
    RMDir /r "$INSTDIR\ko"
    RMDir /r "$INSTDIR\pl"
    RMDir /r "$INSTDIR\pt-BR"
    RMDir /r "$INSTDIR\ru"
    RMDir /r "$INSTDIR\tr"
    RMDir /r "$INSTDIR\zh-Hans"
    RMDir /r "$INSTDIR\zh-Hant"
    Delete "$INSTDIR\*.dll"
    Delete "$INSTDIR\*.cmd"
    Delete "$INSTDIR\*.cjs"
    Delete "$INSTDIR\Microsoft.*.xml"
    Delete "$INSTDIR\Holocom.deps.json"
    Delete "$INSTDIR\Holocom.runtimeconfig.json"
    Delete "$INSTDIR\createdump.exe"
    Delete "$INSTDIR\holocom.ico"
    Delete "$INSTDIR\README.md"
    Delete "$INSTDIR\discord-app-id.txt"
    Delete "$INSTDIR\version.txt"
    Delete "$INSTDIR\update.ps1"
    Delete "$INSTDIR\updating.lock"
    Delete "$INSTDIR\unins000.*"
    Delete "$SMPROGRAMS\Holocom\Holocom.lnk"
    Delete "$SMPROGRAMS\Holocom\Play SWTOR.lnk"
    RMDir "$SMPROGRAMS\Holocom"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3C2A71-6B14-4E90-9C2D-1A7B5E4D8F20}_is1"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro RemoveHolocom08
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; An update keeps the choice of a player who removed the shortcut.
  ${If} $UpdateMode <> 1
  ${AndIf} $NoShortcutMode <> 1
    CreateShortcut "$DESKTOP\Play SWTOR.lnk" "$INSTDIR\holocom.exe" "--play" "$INSTDIR\holocom.exe" 0
    CreateShortcut "$SMPROGRAMS\Play SWTOR.lnk" "$INSTDIR\holocom.exe" "--play" "$INSTDIR\holocom.exe" 0
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    Delete "$DESKTOP\Play SWTOR.lnk"
    Delete "$SMPROGRAMS\Play SWTOR.lnk"
    ; The saved launcher password never outlives Holocom.
    Delete "$INSTDIR\login.dat"
    ${If} $DeleteAppDataCheckboxState = 1
      Delete "$INSTDIR\config.json"
      Delete "$INSTDIR\fights.json"
      Delete "$INSTDIR\holocom.log"
      Delete "$INSTDIR\holocom.old.log"
      RMDir /r "$INSTDIR\game-icons-v2"
      RMDir "$INSTDIR"
    ${EndIf}
  ${EndIf}
!macroend
