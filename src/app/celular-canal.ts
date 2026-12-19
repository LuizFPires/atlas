// M33 — o lado do notebook nas rotas do celular. As chamadas passam pelo processo principal (fetchPelaPonte), com a credencial
// da ativação só no cabeçalho X-Atlas-Dispositivo. A licença é decidida no servidor. Pedido com formato estranho é descartado.
import { cabecalhoDispositivo, lerAtivacao } from './ativacao-api'
import { ID_NOTEBOOK, TIPOS_PEDIDO_REMOTO, type CanalRemoto, type PedidoRemoto, type TipoPedido } from './celular-remoto'
import type { PonteDesktop } from './ponte'

const TIPOS: readonly TipoPedido[] = TIPOS_PEDIDO_REMOTO

function pedidoValido(x: unknown): x is PedidoRemoto {
  if (!x || typeof x !== 'object') return false
  const p = x as Record<string, unknown>
  return typeof p.id === 'string' && /^[0-9a-f]{32}$/.test(p.id) && TIPOS.includes(p.tipo as TipoPedido) && typeof p.obra_id === 'string' && /^[\w.-]{1,64}$/.test(p.obra_id)
    && !!p.dados && typeof p.dados === 'object' && !Array.isArray(p.dados)
}

export function criarCanalRemotoApi(ponte: Pick<PonteDesktop, 'cofre' | 'hashComputador'>, api: string, f: typeof fetch = fetch): CanalRemoto {
  const base = api.replace(/[/]+$/, '')
  async function postar(rota: string, corpo: Record<string, unknown>) {
    const ativ = await lerAtivacao(ponte.cofre)
    if (!ativ) throw new Error('sem-ativacao')
    const r = await f(`${base}${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await cabecalhoDispositivo(ponte.cofre)) },
      body: JSON.stringify({ email: ativ.email, computador_hash: await ponte.hashComputador(), ...corpo }),
    })
    if (!r.ok) throw new Error(`servidor-${r.status}`)
    return (await r.json().catch(() => null)) as Record<string, unknown> | null
  }
  return {
    async sinal(ocupado) {
      try {
        const d = await postar('/celular/sinal', { ocupado })
        return Array.isArray(d?.pedidos) ? d.pedidos.filter(pedidoValido) : []
      } catch { return [] }
    },
    async responder(id, estado, mensagem) { await postar('/celular/resposta', { pedido_id: id, estado, mensagem }) },
    async projeto(obraId, projeto, documento) { await postar('/celular/projeto', { obra_id: obraId, projeto, ...(documento ? { documento } : {}) }) },
    async referencia(id) {
      const d = await postar('/celular/referencia', { id })
      if (typeof d?.imagem !== 'string') throw new Error('referencia-invalida')
      return d.imagem
    },
    async arquivo(id) {
      const a = (await postar('/celular/referencia', { id }))?.arquivo as { k?: unknown; iv?: unknown; c?: unknown } | undefined
      if (!a || typeof a.k !== 'string' || typeof a.iv !== 'string' || typeof a.c !== 'string') throw new Error('referencia-invalida')
      return { k: a.k, iv: a.iv, c: a.c }
    },
    async status(obras) { await postar('/status-obras/publicar', { obras }) },
    async travas(eventos) { await postar('/status-obras/travas', { eventos }) },
    async saude(obras, versao) { await postar('/status-obras/saude', { obras, versao }) },
    async consumo(rodadas) { await postar('/status-obras/consumo', { rodadas }) },
    async momento(obraId, m) { await postar('/celular/momento', { obra_id: obraId, momento: m }) },
    async atividade(obraId, linhas) { const r = await postar('/celular/atividade', { obra_id: obraId, linhas }); return { assistindo: r?.assistindo === true } },
    async notebook(n) { await postar('/celular/momento', { obra_id: ID_NOTEBOOK, momento: n }) },
    async obrasVivas(vivas) { await postar('/celular/obras-vivas', { vivas }) },
    async prototipo(obraId, nome, documento) { await postar('/celular/prototipo', { obra_id: obraId, nome, documento }) },
    async teste(obraId, resumo) { await postar('/celular/teste', { obra_id: obraId, teste: resumo }) },
  }
}
