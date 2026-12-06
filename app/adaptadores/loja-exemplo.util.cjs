// SÓ PARA TESTES: uma versão de app mínima e completa (o que a conferência antes da montagem exige), para os testes das lojas.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

/** PNG de mentira: só o cabeçalho (assinatura + IHDR), que é o que a conferência lê. tipo 2 = cor sem transparência. */
function pngDeTeste(largura, altura, tipo = 2) {
  const b = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b)
  b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(largura, 16); b.writeUInt32BE(altura, 20); b[24] = 8; b[25] = tipo
  return b
}

function appDeExemplo(dir, pacote) {
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'store'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'app.json'), JSON.stringify({ expo: { name: 'Barbearia do Zé', slug: 'barbearia', version: '1.0.0', icon: './assets/icon.png', ios: { bundleIdentifier: pacote, config: { usesNonExemptEncryption: false } }, android: { package: pacote } } }))
  fs.writeFileSync(path.join(dir, 'eas.json'), JSON.stringify({ cli: { appVersionSource: 'remote' }, build: { preview: { distribution: 'internal' }, production: { autoIncrement: true } } }))
  fs.writeFileSync(path.join(dir, 'assets', 'icon.png'), pngDeTeste(1024, 1024))
  fs.writeFileSync(path.join(dir, 'store', 'textos.md'), '# Textos da loja\nNome: Barbearia do Zé\n')
  fs.writeFileSync(path.join(dir, 'store', 'privacidade.md'), '# Privacidade\n')
}

module.exports = { appDeExemplo, pngDeTeste }
