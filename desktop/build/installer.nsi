; Hourmark installer for Windows: per-user install, no admin prompt.
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"

!define APPNAME "Hourmark"
!ifndef VERSION
  !define VERSION "0.2.66"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Hourmark"

Name "${APPNAME}"
OutFile "..\dist\Hourmark-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Hourmark"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Hourmark ${VERSION}"

!define MUI_ICON "..\assets\icon.ico"
!define MUI_UNICON "..\assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install Hourmark"
!define MUI_WELCOMEPAGE_TEXT "Hourmark keeps a quiet count of the hours you give to games, studies, focus, series and YouTube.$\r$\n$\r$\nThis installs the Hourmark app for Windows. While it runs, your games are tracked automatically and saved to your Hourmark account.$\r$\n$\r$\nClick Install to continue."
!define MUI_FINISHPAGE_TITLE "Hourmark is ready"
!define MUI_FINISHPAGE_TEXT "Sign in with your Hourmark account to start tracking. Hourmark keeps running next to the clock when you close its window."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Hourmark.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Hourmark now"

!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeShow
!define MUI_WELCOMEFINISHPAGE_BITMAP_NOSTRETCH
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Hourmark"
VIAddVersionKey "FileDescription" "Hourmark installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Hourmark"
VIAddVersionKey "LegalCopyright" "© 2026 Hourmark"

Function WelcomeShow
  ; The welcome page's Next button installs straight away (there are no other choices to make).
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:&Install"
FunctionEnd

Section "Hourmark" SecMain
  ; Close the running app (and its tray/helper processes) so Windows releases their file locks before we
  ; overwrite program files, so an update never lands half-old/half-new. Kill, wait, kill again.
  ; IMPORTANT: no /T (tree) here. A silent in-app update launches THIS installer as a CHILD of
  ; Hourmark.exe, so "taskkill /IM Hourmark.exe /T" would kill the installer itself mid-run — the
  ; update would abort before copying any files, leaving the old version in place with nothing to
  ; relaunch (the loop seen in 0.2.26). Match the app by image name only; the installer's own image
  ; name (Hourmark-Setup-*.exe) differs, so it is never caught.
  nsExec::Exec 'taskkill /IM Hourmark.exe /F'
  Sleep 1200
  nsExec::Exec 'taskkill /IM Hourmark.exe /F'
  Sleep 800
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall Hourmark.exe"
  CreateShortcut "$SMPROGRAMS\Hourmark.lnk" "$INSTDIR\Hourmark.exe"
  CreateShortcut "$DESKTOP\Hourmark.lnk" "$INSTDIR\Hourmark.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "Hourmark"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "Hourmark"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\Hourmark.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall Hourmark.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ; An update started from inside Hourmark runs silently; open the new version when it's done.
  IfSilent 0 +2
    Exec '"$INSTDIR\Hourmark.exe"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Hourmark.exe /F'
  Sleep 800
  Delete "$SMPROGRAMS\Hourmark.lnk"
  Delete "$DESKTOP\Hourmark.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Hourmark"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Hourmark"
  DeleteRegKey HKCU "${UNINSTKEY}"
  ; Fixed install folder (no folder picker), so removing it is safe.
  RMDir /r "$LOCALAPPDATA\Programs\Hourmark"
SectionEnd
