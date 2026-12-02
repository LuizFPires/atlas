// Canal de teste (revisão geral, Luiz 02/12/2026): cada versão nova do Atlas sobe primeiro em teste/ e em versoes-<sistema>/<versao>/
// (workflows do instalador). Só os testadores (marcados no admin) recebem a de teste. Este script, de hora em hora, LIBERA para
// todos a versão mais nova que já está há pelo menos HORAS horas no canal de teste: copia os arquivos dela para a raiz da pasta
// privada (o instalador da página e a atualização de todos). O manifesto vai por último (nunca aponta para arquivo que não subiu).
// Uso: SUPABASE_URL=… SUPABASE_KEY=… [HORAS=3] [AGORA=1] node scripts/promover-versao.cjs
'use strict'

const VERSAO_RE = /^\d{1,4}\.\d{1,4}\.\d{1,6}$/
const SISTEMAS = {
  windows: { pasta: 'versoes-windows', manifesto: 'atualizacao.json', arquivos: ['Atlas-Instalador.exe'] },
  mac: { pasta: 'versoes-mac', manifesto: 'atualizacao-mac.json', arquivos: ['Atlas.dmg', 'Atlas-mac.zip'] },
}

function comparar(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
  return 0
}

/** Qual versão liberar: a mais nova com pelo menos `horas` no canal de teste e mais nova que a liberada. `agora=true` ignora a espera.
 *  candidatas: [{ versao, publicadoEm (ISO) }]. Devolve a versão ou null. */
function escolher(candidatas, liberada, { agoraMs = Date.now(), horas = 3, jaAgora = false } = {}) {
  const prontas = candidatas
    .filter((c) => c && VERSAO_RE.test(String(c.versao)) && (jaAgora || Date.parse(c.publicadoEm) <= agoraMs - horas * 3600_000))
    .sort((a, b) => comparar(b.versao, a.versao))
  const v = prontas[0]
  if (!v) return null
  if (liberada && VERSAO_RE.test(liberada) && comparar(v.versao, liberada) <= 0) return null
  return v.versao
}

/** Versões antigas a apagar: fica a liberada e as `manter` mais novas. */
function paraApagar(versoes, liberada, manter = 10) {
  const ord = versoes.filter((v) => VERSAO_RE.test(v)).sort((a, b) => comparar(b, a))
  return ord.slice(manter).filter((v) => v !== liberada)
}

async function main() {
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_KEY
  if (!url || !chave) { console.log('Sem SUPABASE_URL/SUPABASE_KEY: nada a fazer.'); return }
  const base = `${url}/storage/v1`
  const auth = { Authorization: `Bearer ${chave}`, apikey: chave }
  const horas = Number(process.env.HORAS || 3)
  const jaAgora = process.env.AGORA === '1'
  const baixar = async (caminho) => { const r = await fetch(`${base}/object/instalador/${caminho}`, { headers: auth }); if (!r.ok) throw new Error(`baixar ${caminho}: HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()) }
  const lerJson = async (caminho) => { try { return JSON.parse((await baixar(caminho)).toString('utf8')) } catch { return null } }
  const enviar = async (caminho, buf, tipo) => { const r = await fetch(`${base}/object/instalador/${caminho}`, { method: 'POST', headers: { ...auth, 'Content-Type': tipo, 'x-upsert': 'true' }, body: buf }); if (!r.ok) throw new Error(`enviar ${caminho}: HTTP ${r.status} ${await r.text()}`) }
  const listar = async (prefixo) => { const r = await fetch(`${base}/object/list/instalador`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: prefixo, limit: 1000 }) }); return r.ok ? (await r.json()).map((x) => x.name) : [] }
  const apagar = async (caminhos) => { if (!caminhos.length) return; await fetch(`${base}/object/instalador`, { method: 'DELETE', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: caminhos }) }) }

  for (const [sistema, s] of Object.entries(SISTEMAS)) {
    const versoes = (await listar(`${s.pasta}/`)).filter((v) => VERSAO_RE.test(v))
    const candidatas = []
    for (const v of versoes) { const m = await lerJson(`${s.pasta}/${v}/${s.manifesto}`); if (m && m.versao === v && m.publicadoEm) candidatas.push({ versao: v, publicadoEm: m.publicadoEm }) }
    const liberada = (await lerJson(s.manifesto))?.versao ?? null
    const v = escolher(candidatas, liberada, { horas, jaAgora })
    console.log(`${sistema}: liberada ${liberada ?? '(nenhuma)'}; no canal de teste ${candidatas.map((c) => c.versao).join(', ') || '(nenhuma)'}; ${v ? `liberando ${v}` : 'nada a liberar agora'}`)
    if (v) {
      for (const a of s.arquivos) {
        let buf
        try { buf = await baixar(`${s.pasta}/${v}/${a}`) } catch { if (sistema === 'mac') continue; throw new Error(`${a} da versão ${v} não está no Storage`) }
        await enviar(a, buf, 'application/octet-stream')
      }
      await enviar(s.manifesto, await baixar(`${s.pasta}/${v}/${s.manifesto}`), 'application/json')
      console.log(`${sistema}: versão ${v} liberada para todos.`)
    }
    const velhas = paraApagar(versoes, v ?? liberada)
    await apagar(velhas.flatMap((x) => [...s.arquivos, s.manifesto].map((a) => `${s.pasta}/${x}/${a}`)))
    if (velhas.length) console.log(`${sistema}: apagadas versões antigas ${velhas.join(', ')}`)
  }
}

module.exports = { escolher, paraApagar, comparar }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
