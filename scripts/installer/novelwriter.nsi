Unicode true

!include "MUI2.nsh"
!include "FileFunc.nsh"

!ifndef APP_VERSION
  !define APP_VERSION "0.1.0"
!endif
!ifndef STAGE_DIR
  !define STAGE_DIR "release\NovelWriter-win32-x64"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "release\NovelWriter-Setup.exe"
!endif

!define APP_NAME "NovelWriter"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\NovelWriter"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\NovelWriter"
InstallDirRegKey HKCU "Software\NovelWriter" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\start.bat"
!define MUI_FINISHPAGE_RUN_TEXT "启动 NovelWriter"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "${STAGE_DIR}\*.*"

  WriteRegStr HKCU "Software\NovelWriter" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateShortcut "$DESKTOP\NovelWriter.lnk" "$INSTDIR\start.bat" "" "$INSTDIR\runtime\node.exe" 0
  CreateDirectory "$SMPROGRAMS\NovelWriter"
  CreateShortcut "$SMPROGRAMS\NovelWriter\NovelWriter.lnk" "$INSTDIR\start.bat" "" "$INSTDIR\runtime\node.exe" 0
  CreateShortcut "$SMPROGRAMS\NovelWriter\卸载 NovelWriter.lnk" "$INSTDIR\uninstall.exe"

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "NovelWriter"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "NovelWriter"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\runtime\node.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" "$\"$INSTDIR\uninstall.exe$\" /S"
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\NovelWriter.lnk"
  Delete "$SMPROGRAMS\NovelWriter\NovelWriter.lnk"
  Delete "$SMPROGRAMS\NovelWriter\卸载 NovelWriter.lnk"
  RMDir "$SMPROGRAMS\NovelWriter"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\NovelWriter"
SectionEnd
