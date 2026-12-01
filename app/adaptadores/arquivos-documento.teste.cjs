// node --test app/adaptadores/arquivos-documento.teste.cjs — Eduardo (01/12/2026): o site da Caixa barrava o Atlas e não havia
// como entregar o zip do SINAPI para a obra. Agora o cliente envia o arquivo (zip, planilha, PDF...) e ele fica na pasta da obra,
// fora do git (pode ser grande e é dado do cliente).
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarArquivos } = require('./arquivos.cjs')

function montar(nome, bytes = 10) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-doc-'))
  fs.mkdirSync(path.join(raiz, 'orcamento'))
  const fora = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-doc-origem-'))
  const origem = path.join(fora, nome)
  fs.writeFileSync(origem, Buffer.alloc(bytes, 7))
  const dialog = { async showOpenDialog() { return { canceled: false, filePaths: [origem] } } }
  return { raiz, a: criarArquivos({ raiz, dialog }) }
}

test('documento: aceita zip, guarda em arquivos-do-cliente com um .gitignore que deixa a pasta fora do git', async () => {
  const { raiz, a } = montar('SINAPI_Preco_Ref_Insumos_MG_202510.zip')
  const e = await a.escolher('documento')
  const g = await a.guardar('orcamento', 'arquivos', e.token)
  assert.equal(g.nome, 'sinapi-preco-ref-insumos-mg-202510.zip')
  const dir = path.join(raiz, 'orcamento', 'arquivos-do-cliente')
  assert.ok(fs.existsSync(path.join(dir, g.nome)))
  assert.equal(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), '*\n')
})

test('documento: aceita planilha, PDF, Word, CSV, JSON e TXT; recusa programa e script', async () => {
  for (const n of ['a.xlsx', 'a.pdf', 'a.docx', 'a.csv', 'a.json', 'a.txt']) {
    const { a } = montar(n)
    assert.ok(await a.escolher('documento'), n)
  }
  for (const n of ['a.exe', 'a.bat', 'a.js', 'a.ps1', 'a.html']) {
    const { a } = montar(n)
    await assert.rejects(a.escolher('documento'), /tipo-nao-aceito/, n)
  }
})

test('documento: até 200 MB; só vai para arquivos-do-cliente', async () => {
  const { a } = montar('grande.zip', 10)
  const e = await a.escolher('documento')
  await assert.rejects(a.guardar('orcamento', 'estilo/referencias', e.token), /tipo-nao-aceito/)
  const { a: a2 } = montar('logo.png')
  const e2 = await a2.escolher('imagem')
  await assert.rejects(a2.guardar('orcamento', 'arquivos', e2.token), /tipo-nao-aceito/)
})
