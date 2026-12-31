; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Moonlight Love"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Moonlight Love"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MoonlightLove"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-MOONLIGHT-LOVE.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\MoonlightLove.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  ; Close the game if it is open, or its files could not be replaced. It saves by itself.
  nsExec::Exec 'taskkill /IM MoonlightLove.exe'
  Pop $0
  nsExec::Exec 'taskkill /IM MoonlightVows.exe'
  Pop $0
  nsExec::Exec 'taskkill /IM AdultLove.exe'
  Pop $0
  Sleep 1500
  ; The game was called Moonlight Vows before 1.1.0, and Adult Love before 2.0.0: take away the old program and its shortcuts.
  ; Love stories and settings (in AppData\Roaming\Moonlight Vows) stay, and Moonlight Love uses them.
  Delete "$SMPROGRAMS\Moonlight Vows.lnk"
  Delete "$DESKTOP\Moonlight Vows.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Moonlight Vows"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MoonlightVows"
  Delete "$SMPROGRAMS\Adult Love.lnk"
  Delete "$DESKTOP\Adult Love.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Adult Love"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AdultLove"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Moonlight Love.lnk" "$INSTDIR\MoonlightLove.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Moonlight Love.lnk" "$INSTDIR\MoonlightLove.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Moonlight Love"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Moonlight Love.lnk"
  Delete "$DESKTOP\Moonlight Love.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Moonlight Love"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
