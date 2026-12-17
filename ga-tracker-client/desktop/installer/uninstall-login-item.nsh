; Beim echten Deinstallieren den Eintrag "Mit Windows starten" entfernen
; (Wertname wie LOGIN_ITEM_NAME in lib/login-item.js). Bei Updates laeuft der alte
; Deinstaller mit --updated: dann bleibt der Eintrag stehen.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VFR Multitool Tracker"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "VFR Multitool Tracker"
  ${endIf}
!macroend
