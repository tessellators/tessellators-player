; Player: extra pages for the Windows installer (electron-builder NSIS include).

; The app was called "Tessellators Player for Music Assistant" up to 0.6.0. Its install folder and
; its settings folder keep that name. A folder called just "Player" could belong to another app, and
; the installer closes every program in the install folder and the uninstaller deletes the folder.
!undef APP_FILENAME
!define APP_FILENAME "Tessellators Player for Music Assistant"

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Welcome to Player"
  !define MUI_WELCOMEPAGE_TEXT "A focused player and remote for your Music Assistant server.$\r$\n$\r$\nClick Next to continue."
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Uninstaller: one opt-in choice to delete the app's own data. Unticked by default,
; so a reinstall keeps the server address and sign-in. Silent uninstalls (updates) never delete it.
!macro customUnWelcomePage
  Var DeleteSettingsBox
  Var DeleteSettings
  !define MUI_WELCOMEPAGE_TITLE "Remove Player"
  !define MUI_WELCOMEPAGE_TEXT "The app will be removed from this PC. Your Music Assistant server and its library are not touched."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.DeleteSettingsShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.DeleteSettingsLeave
  !insertmacro MUI_UNPAGE_WELCOME

  Function un.DeleteSettingsShow
    ${NSD_CreateCheckbox} 120u 120u 195u 30u "Also delete my settings (saved server address, sign-in, window position and theme)"
    Pop $DeleteSettingsBox
    SetCtlColors $DeleteSettingsBox "" "${MUI_BGCOLOR}"
  FunctionEnd

  Function un.DeleteSettingsLeave
    ${NSD_GetState} $DeleteSettingsBox $DeleteSettings
  FunctionEnd
!macroend

!macro customUnInstall
  ${if} $DeleteSettings == ${BST_CHECKED}
  ${andIfNot} ${isUpdated}
    ; Electron keeps app data per user, also for an all-users install
    ${if} $installMode == "all"
      SetShellVarContext current
    ${endif}
    ; the productName in package.json; never "$APPDATA\Player", which is not ours
    RMDir /r "$APPDATA\Tessellators Player for Music Assistant"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
  ${endif}
!macroend

; "Start with Windows" names the .exe, which was renamed after 0.6.0. The app corrects the entry
; when it starts, but Windows would not start it before that.
!macro customInstall
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
  ${if} $0 != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}" '"$appExe"'
  ${endif}
!macroend
