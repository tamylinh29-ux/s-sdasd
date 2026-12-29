!macro customInstall
  CreateShortCut "$DESKTOP\Upstair Word.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=word"
  CreateShortCut "$SMPROGRAMS\Upstair Word.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=word"
  CreateShortCut "$DESKTOP\Upstair Excel.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=excel"
  CreateShortCut "$SMPROGRAMS\Upstair Excel.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=excel"
  CreateShortCut "$DESKTOP\Upstair OneNote.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=note"
  CreateShortCut "$SMPROGRAMS\Upstair OneNote.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--app=note"
!macroend
!macro customUnInstall
  Delete "$DESKTOP\Upstair Word.lnk"
  Delete "$SMPROGRAMS\Upstair Word.lnk"
  Delete "$DESKTOP\Upstair Excel.lnk"
  Delete "$SMPROGRAMS\Upstair Excel.lnk"
  Delete "$DESKTOP\Upstair OneNote.lnk"
  Delete "$SMPROGRAMS\Upstair OneNote.lnk"
!macroend
