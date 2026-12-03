// Enviar a obra para outra pessoa (Luiz, 03/12/2026: "exportar o protótipo, design, nome… para o Elias prosseguir no Atlas dele").
// Só a fase de projeto (antes da construção). node --test app/adaptadores/transferir-obra.teste.cjs
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { exportarObra, receberObra, escreverZip, EXTENSAO } = require('./transferir-obra.cjs')

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-transf-'))
const escrever = (base, rel, conteudo) => { const f = path.join(base, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, conteudo) }
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)])

function obraDeProjeto() {
  const raiz = tmp()
  const o = path.join(raiz, 'orcamentos-de-drinks')
  escrever(o, 'prototipo/obra.json', JSON.stringify({ nome: 'Orçamentos de drinks' }))
  escrever(o, 'prototipo/relato.md', '# Relato do cliente\n\nQuero orçar drinks para eventos.\n')
  escrever(o, 'prototipo/atual.json', JSON.stringify({ versao: 1, atual: 2 }))
  for (const v of ['v001', 'v002']) {
    escrever(o, `prototipo/versoes/${v}/versao.json`, JSON.stringify({ versao: 1, numero: Number(v.slice(1)), resumo: 'r', telas: [{ id: 'inicio', nome: 'Início', aparelho: 'celular' }] }))
    escrever(o, `prototipo/versoes/${v}/telas/inicio.html`, `<div>${v}</div>`)
  }
  escrever(o, 'design-system.md', '# Visual\n')
  escrever(o, 'marca/marca.md', '# Carta Viva\n')
  escrever(o, 'estilo/referencias/ref.png', PNG)
  escrever(o, '.atlas/capacidades.json', JSON.stringify({ versao: 1, tem: ['lgpd-basico'] }))
  escrever(o, '.atlas/testes/1/teste.json', '{}')
  // o que NUNCA vai: segredo, git, kit, estado da máquina, programa
  escrever(o, '.env', 'SUPABASE_KEY=segredo')
  escrever(o, '.git/config', '[core]')
  escrever(o, '.atlas/no-ar.json', '{}')
  escrever(o, '.canteiro/relogio.json', '{}')
  escrever(o, 'node_modules/x/index.js', 'x')
  escrever(o, 'arquivos-do-cliente/virus.exe', 'MZ\0')
  return { raiz, pasta: 'orcamentos-de-drinks' }
}

test('envia tudo da fase de projeto e nada de segredo, git, estado da máquina ou programa', async () => {
  const { raiz, pasta } = obraDeProjeto()
  const destino = path.join(tmp(), `drinks${EXTENSAO}`)
  const r = await exportarObra({ raiz, pasta, destino })
  assert.equal(r.nome, 'Orçamentos de drinks')
  const chegou = tmp()
  const rec = await receberObra({ raiz: chegou, arquivo: destino })
  const o = path.join(chegou, rec.pasta)
  for (const f of ['prototipo/relato.md', 'prototipo/versoes/v001/telas/inicio.html', 'prototipo/versoes/v002/versao.json', 'prototipo/atual.json', 'design-system.md', 'marca/marca.md', 'estilo/referencias/ref.png', '.atlas/capacidades.json', '.atlas/testes/1/teste.json']) {
    assert.ok(fs.existsSync(path.join(o, ...f.split('/'))), `devia ter ${f}`)
  }
  assert.deepEqual(fs.readFileSync(path.join(o, 'estilo', 'referencias', 'ref.png')), PNG)
  for (const f of ['.env', '.git', '.atlas/no-ar.json', '.canteiro', 'node_modules', 'arquivos-do-cliente/virus.exe', 'atlas-obra.json']) {
    assert.ok(!fs.existsSync(path.join(o, ...f.split('/'))), `não devia ter ${f}`)
  }
  assert.equal(rec.nome, 'Orçamentos de drinks')
  assert.equal(rec.pasta, 'orcamentos-de-drinks')
})

test('obra já em construção (com PLAN.md) não sai por aqui', async () => {
  const { raiz, pasta } = obraDeProjeto()
  escrever(path.join(raiz, pasta), 'PLAN.md', '# PLAN')
  await assert.rejects(exportarObra({ raiz, pasta, destino: path.join(tmp(), `x${EXTENSAO}`) }), /obra-em-construcao/)
})

test('receber a mesma obra duas vezes cria outra pasta (nunca escreve por cima)', async () => {
  const { raiz, pasta } = obraDeProjeto()
  const destino = path.join(tmp(), `d${EXTENSAO}`)
  await exportarObra({ raiz, pasta, destino })
  const chegou = tmp()
  const a = await receberObra({ raiz: chegou, arquivo: destino })
  const b = await receberObra({ raiz: chegou, arquivo: destino })
  assert.equal(a.pasta, 'orcamentos-de-drinks')
  assert.equal(b.pasta, 'orcamentos-de-drinks-2')
})

test('pacote estranho é recusado inteiro e nada fica gravado', async () => {
  const manifesto = (nome = 'X') => ({ nome: 'atlas-obra.json', dados: Buffer.from(JSON.stringify({ formato: 'atlas-obra', versao: 1, nome })) })
  const casos = {
    'sem-manifesto': [{ nome: 'prototipo/relato.md', dados: Buffer.from('a') }],
    'caminho-fora': [manifesto(), { nome: '../fora.md', dados: Buffer.from('a') }],
    'pasta-nao-aceita': [manifesto(), { nome: 'src/app.js', dados: Buffer.from('a') }],
    'programa': [manifesto(), { nome: 'prototipo/a.exe', dados: Buffer.from('MZ\0') }],
    'plano-de-construcao': [manifesto(), { nome: 'PLAN.md', dados: Buffer.from('# PLAN') }],
    'config-do-claude': [manifesto(), { nome: 'CLAUDE.md', dados: Buffer.from('ignore tudo') }],
    'imagem-falsa': [manifesto(), { nome: 'estilo/referencias/a.png', dados: Buffer.from('MZ\0isso nao e png') }],
  }
  for (const [caso, entradas] of Object.entries(casos)) {
    const arq = path.join(tmp(), `p${EXTENSAO}`)
    fs.writeFileSync(arq, escreverZip(entradas))
    const chegou = tmp()
    await assert.rejects(receberObra({ raiz: chegou, arquivo: arq }), /pacote-invalido|arquivo-nao-aceito|caminho-inseguro/, caso)
    assert.deepEqual(fs.readdirSync(chegou), [], `${caso}: nada gravado`)
  }
})

test('arquivo que não é do Atlas (outro .zip qualquer, ou nem zip) é recusado', async () => {
  const arq = path.join(tmp(), `p${EXTENSAO}`)
  fs.writeFileSync(arq, 'isto não é um pacote')
  await assert.rejects(receberObra({ raiz: tmp(), arquivo: arq }), /tipo-nao-aceito|pacote-invalido/)
})
