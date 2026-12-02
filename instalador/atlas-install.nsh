; Include do NSIS (electron-builder). A logica de instalacao vive em passos.ts (executada por executar.mjs).
; Nada de segredo aqui; o kit (agentes/skills) NAO vai para o repositorio do cliente.

!macro customInstall
  ; 1) Pasta das obras: sempre em %USERPROFILE%\Atlas\Obras (nunca Desktop/Documentos, por causa do OneDrive)
  CreateDirectory "$PROFILE\Atlas"
  CreateDirectory "$PROFILE\Atlas\Obras"

  ; 2) Node e Claude Code: bootstrap em PowerShell + executarPlano (refazivel sem estragar nada)
  DetailPrint "Preparando o seu computador..."
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\instalador\instalar.ps1"'
  Pop $0
  StrCmp $0 "0" +2 0
    MessageBox MB_ICONINFORMATION "Falta pouco: o Atlas termina de preparar o seu computador quando abrir (você acompanha cada passo na tela). Clique em OK." /SD IDOK

  ; 3) Atalho na Área de Trabalho, chamado só "Atlas" (pedido do Luiz, 24/11/2026), SEM flag. O nome antigo sai ao instalar e ao atualizar.
  Delete "$DESKTOP\Atlas · minhas obras.lnk"
  CreateShortCut "$DESKTOP\Atlas.lnk" "$INSTDIR\Atlas.exe" "" "$INSTDIR\Atlas.exe" 0

  ; 4) So nesta primeira instalacao: abre o app direto na ativacao (F02)
  ; $EXEFILE = nome do instalador baixado (Atlas-Instalador-<codigo>.exe): o app tira dele o codigo do link do e-mail.
  Exec '"$INSTDIR\Atlas.exe" --tela=F02 "--instalador=$EXEFILE"'
!macroend

!macro customUnInstall
  Delete "$DESKTOP\Atlas.lnk"
  Delete "$DESKTOP\Atlas · minhas obras.lnk"
  ; A pasta das obras é do cliente: NUNCA é apagada.
!macroend
