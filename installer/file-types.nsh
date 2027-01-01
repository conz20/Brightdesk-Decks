; Offers Brightdesk Decks under "Open with" in Windows for the files it can open.
; It never changes which program opens a file that already has one, such as Microsoft Office or another Brightdesk product.
; SHCTX is this person or the whole computer, as chosen in the installer.

!macro offerFor EXT KIND LABEL
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Decks.${KIND}" "" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Decks.${KIND}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Decks.${KIND}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Decks.${KIND}" ""
!macroend

!macro forgetFor EXT KIND
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Decks.${KIND}"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}"
  DeleteRegKey SHCTX "Software\Classes\Brightdesk.Decks.${KIND}"
!macroend

; Windows looks at the list of file types again.
!macro tellWindowsAboutFileTypes
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customInstall
  !insertmacro offerFor "pptx" "Pptx" "PowerPoint presentation"
  !insertmacro offerFor "ppt" "Ppt" "PowerPoint 97-2003 presentation"
  !insertmacro offerFor "pps" "Pps" "PowerPoint 97-2003 show"
  !insertmacro offerFor "bdesk" "Project" "Brightdesk project"
  !insertmacro tellWindowsAboutFileTypes
!macroend

!macro customUnInstall
  !insertmacro forgetFor "pptx" "Pptx"
  !insertmacro forgetFor "ppt" "Ppt"
  !insertmacro forgetFor "pps" "Pps"
  !insertmacro forgetFor "bdesk" "Project"
  !insertmacro tellWindowsAboutFileTypes
!macroend
