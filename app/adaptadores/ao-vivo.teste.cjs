// node --test app/adaptadores/ao-vivo.teste.cjs — Luiz (01/12/2026): a construção não abria navegador nenhum, então "repetir o passo
// do cliente no sistema de verdade" não tinha como acontecer (caso do Rafael: miniaturas em branco só com dados reais). O kit ganha
// .claude/hooks/ao-vivo.cjs: abre o sistema num navegador de verdade (Edge/Chrome do computador, perfil novo e vazio), faz os passos
// e conta o que quebrou: erros na página, chamadas com erro, imagens que não carregaram, e um print.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { execFile } = require('node:child_process')

const HOOK = path.join(__dirname, '..', '..', '.claude', 'hooks', 'ao-vivo.cjs')
const { acharNavegador } = require(HOOK)

const PAGINA = `<!doctype html><html><head><title>Banco de imagens</title></head><body>
<input placeholder="Buscar desenhos"><button onclick="buscar()">Buscar</button><div id="r"></div>
<script>
console.error('falhou ao montar a galeria')
function buscar(){ const t=document.querySelector('input').value
  fetch('/api/miniatura?u=thumb').then(r=>{ document.getElementById('r').innerHTML='<p>Resultados para '+t+'</p><img src="/api/miniatura?u=thumb" alt="mini">' }) }
</script></body></html>`

function servidor() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      if (req.url.startsWith('/api/miniatura')) { res.writeHead(400, { 'content-type': 'application/json' }); res.end('{"erro":"endereco"}'); return }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(PAGINA)
    }).listen(0, '127.0.0.1', () => ok(s))
  })
}
const rodar = (args, cwd) => new Promise((ok) => execFile(process.execPath, [HOOK, ...args], { cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd }, timeout: 120_000 }, (e, out, err) => ok({ codigo: e ? e.code : 0, out, err })))

test('abre o sistema, faz os passos do cliente e conta o que quebrou (erro na página, chamada 400, imagem em branco) com print', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const s = await servidor()
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  fs.writeFileSync(path.join(obra, 'passos.json'), JSON.stringify([{ escrever: { campo: 'Buscar desenhos', texto: 'cachorro' } }, { clicar: 'Buscar' }, { esperar: 1500 }]))
  const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'passos.json'], obra)
  s.close()
  assert.equal(r.codigo, 0, r.err)
  assert.match(r.out, /Resultados para cachorro/)
  assert.match(r.out, /falhou ao montar a galeria/)
  assert.match(r.out, /400 .*\/api\/miniatura/)
  assert.match(r.out, /Imagens que não carregaram: 1/)
  const dir = r.out.match(/Relatório: (\S+)/)[1]
  const rel = JSON.parse(fs.readFileSync(path.join(obra, dir, 'relatorio.json'), 'utf8'))
  assert.equal(rel.passos.every((p) => p.ok), true)
  assert.ok(fs.statSync(path.join(obra, dir, 'tela-final.png')).size > 1000)
})

test('passo que não acha o botão diz qual foi, sem travar', { skip: !acharNavegador() && 'sem Edge/Chrome neste computador' }, async () => {
  const s = await servidor()
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  fs.writeFileSync(path.join(obra, 'p.json'), JSON.stringify([{ clicar: 'Comprar agora' }]))
  const r = await rodar([`http://127.0.0.1:${s.address().port}/`, '--passos', 'p.json'], obra)
  s.close()
  assert.equal(r.codigo, 0, r.err)
  assert.match(r.out, /Comprar agora.*NÃO ACHEI/)
})

test('sem endereço válido, explica e não abre nada', async () => {
  const obra = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-aovivo-'))
  const r = await rodar(['file:///etc/passwd'], obra)
  assert.notEqual(r.codigo, 0)
  assert.match(r.out + r.err, /endereço/i)
})
