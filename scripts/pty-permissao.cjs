// node-pty 1.1.0 vem com o spawn-helper do Mac sem permissão de executar ("posix_spawnp failed"). Roda depois do npm install
// (postinstall) para o pacote do Atlas já sair com ele executável. Sem node-pty (Linux, onde ele é opcional), não faz nada.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
for (const arq of ['darwin-arm64', 'darwin-x64'].map((d) => path.join(__dirname, '..', 'node_modules', 'node-pty', 'prebuilds', d, 'spawn-helper'))) {
  try { fs.chmodSync(arq, 0o755) } catch { /* não tem: nada a fazer */ }
}
