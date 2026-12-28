; Hourmark's small update: a tiny installer that carries only Hourmark's own code (resources\app.asar).
; It works like the full installer, which Windows already trusts on people's PCs: the app downloads it, checks
; its fingerprint, starts it with /S and closes. This then waits for Hourmark to close, keeps the old file next
; to the new one, opens Hourmark and waits up to a minute for the new version to say it started (it deletes
; update-pending.txt). If it doesn't, the old file goes back, update-failed.txt tells the app to offer the full
; update, and Hourmark opens again. Every step is written to update-log.txt in Hourmark's data folder.
; Build: node build/make-patch.mjs (after the Windows build), which passes VERSION and ASARSIZE.
Unicode true
!ifndef VERSION
  !error "VERSION is not set"
!endif
!ifndef ASARSIZE
  !error "ASARSIZE is not set"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Hourmark"

Name "Hourmark update"
OutFile "..\dist\Hourmark-Update-${VERSION}.exe"
Icon "..\assets\icon.ico"
InstallDir "$LOCALAPPDATA\Programs\Hourmark"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Hourmark"
VIAddVersionKey "FileDescription" "Hourmark small update"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Hourmark"
VIAddVersionKey "LegalCopyright" "© 2026 Hourmark"

Var DATA
Var RES
Var N

!macro Note TEXT
  FileOpen $9 "$DATA\update-log.txt" a
  FileSeek $9 0 END
  FileWrite $9 "small update ${VERSION}: ${TEXT}$\r$\n"
  FileClose $9
!macroend

; $R0: why. Puts nothing back by itself: callers restore first.
Function Fail
  !insertmacro Note "$R0"
  FileOpen $9 "$DATA\update-failed.txt" w
  FileWrite $9 "${VERSION}"
  FileClose $9
  Delete "$DATA\update-pending.txt"
  Exec '"$INSTDIR\Hourmark.exe"'
  SetErrorLevel 1
  Quit
FunctionEnd

Section
  StrCpy $DATA "$APPDATA\Hourmark"
  StrCpy $RES "$INSTDIR\resources"
  CreateDirectory "$DATA"
  !insertmacro Note "waiting for Hourmark to close"
  Sleep 1500
  nsExec::Exec 'taskkill /IM Hourmark.exe /F'
  Pop $0
  Sleep 1200
  nsExec::Exec 'taskkill /IM Hourmark.exe /F'
  Pop $0
  Sleep 600
  IfFileExists "$RES\app.asar" found
    StrCpy $R0 "Hourmark isn't installed in the usual place; nothing was changed"
    Call Fail
  found:
  Delete "$RES\app.asar.old"
  Delete "$RES\app.asar.new"
  ; move the current version aside, trying for up to 10 seconds (a file can stay busy just after a program closes)
  StrCpy $N 0
  move:
    ClearErrors
    Rename "$RES\app.asar" "$RES\app.asar.old"
    IfErrors 0 moved
    IntOp $N $N + 1
    IntCmp $N 40 cantmove 0 cantmove
    Sleep 250
    Goto move
  cantmove:
    StrCpy $R0 "could not move the old file aside; nothing was changed"
    Call Fail
  moved:
  SetOutPath "$RES"
  SetOverwrite try
  ClearErrors
  File "..\dist\win-unpacked\resources\app.asar"
  ; the new file must be complete: exactly the size it was built with
  StrCpy $8 0
  ClearErrors
  FileOpen $9 "$RES\app.asar" r
  IfErrors +3
  FileSeek $9 0 END $8
  FileClose $9
  StrCmp $8 "${ASARSIZE}" placed
    Delete "$RES\app.asar"
    Rename "$RES\app.asar.old" "$RES\app.asar"
    StrCpy $R0 "could not put the new file in place (got $8 bytes); the old version was kept"
    Call Fail
  placed:
  !insertmacro Note "swapped; opening the new version"
  Exec '"$INSTDIR\Hourmark.exe"'
  StrCpy $N 0
  waitstart:
    IfFileExists "$DATA\update-pending.txt" 0 started
    IntOp $N $N + 1
    IntCmp $N 120 notstarted 0 notstarted
    Sleep 500
    Goto waitstart
  notstarted:
    !insertmacro Note "the new version did not start properly; putting the old one back"
    nsExec::Exec 'taskkill /IM Hourmark.exe /F'
    Pop $0
    Sleep 1500
    Delete "$RES\app.asar.bad"
    Rename "$RES\app.asar" "$RES\app.asar.bad"
    Rename "$RES\app.asar.old" "$RES\app.asar"
    StrCpy $R0 "restored the previous version"
    Call Fail
  started:
  !insertmacro Note "the new version started"
  Sleep 2000
  Delete "$RES\app.asar.old"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
SectionEnd
