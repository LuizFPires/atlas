// Pendência (Luiz, 04/12/2026): o arquivo que a obra pediu numa parada, mandado pelo celular (o notebook já destrancou).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { criarArquivos } = require('./arquivos.cjs')

function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-doc-'))
  fs.mkdirSync(path.join(raiz, 'barbearia'))
  return { raiz, a: criarArquivos({ raiz, dialog: {} }) }
}
const B64 = Buffer.from('nome;preco\ncorte;40\n').toString('base64')

test('guardarDocumento: vai para arquivos-do-cliente com o nome saneado, sem sobrescrever', async () => {
  const { raiz, a } = montar()
  const r1 = await a.guardarDocumento('barbearia', 'Tabela DER-MG 2026.CSV', B64)
  const r2 = await a.guardarDocumento('barbearia', 'Tabela DER-MG 2026.CSV', B64)
  assert.equal(r1.nome, 'tabela-der-mg-2026.csv')
  assert.equal(r2.nome, 'tabela-der-mg-2026-2.csv')
  assert.equal(fs.readFileSync(path.join(raiz, 'barbearia', 'arquivos-do-cliente', r1.nome), 'utf8'), 'nome;preco\ncorte;40\n')
})

test('guardarDocumento: só formato de dado (nada que execute), até 5 MB, só em obra que existe', async () => {
  const { a } = montar()
  for (const nome of ['virus.exe', 'pagina.html', 'script.js', 'sem-extensao', '../../fora.pdf.sh']) await assert.rejects(a.guardarDocumento('barbearia', nome, B64), /tipo-nao-aceito/, nome)
  await assert.rejects(a.guardarDocumento('barbearia', 'grande.pdf', Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64')), /grande-demais/)
  await assert.rejects(a.guardarDocumento('barbearia', 'x.pdf', 'não é base64!'), /tipo-nao-aceito/)
  await assert.rejects(a.guardarDocumento('nao-existe', 'x.pdf', B64), /pasta-invalida/)
  await assert.rejects(a.guardarDocumento('../fora', 'x.pdf', B64), /pasta-invalida/)
  assert.equal((await a.guardarDocumento('barbearia', '../../fora.pdf', B64)).nome, 'fora.pdf', 'o caminho do nome é jogado fora')
})
