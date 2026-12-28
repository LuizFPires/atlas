// O agente de sucesso no celular (Luiz, 27/12/2026): percebe a dificuldade aqui mesmo, de graça; quem investiga é o Claude do dono,
// no notebook. Também mostra o que o computador percebeu com a pessoa longe dele.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ID_NOTEBOOK } from '../app/celular-remoto'
import { AgenteSucesso } from '../app/sucesso/AgenteSucesso'
import type { AcaoSucesso, AvisoSucesso, PonteSucesso } from '../app/sucesso/ponte-sucesso'
import type { PapelDaTela } from '../app/sucesso/sinais'
import type { ApiCelular, EstadoCelular } from './api'

export interface TelaDoCelular {
  tela: string
  papel: PapelDaTela
  obraId: string | null
  estado: EstadoCelular | null
  pausado: boolean
  abrirContas: () => void
  abrirObra: (id: string) => void
  abrirNotebook: () => void
  conversar: (obra: string | null, mensagem: string) => void
}
const CHAVE_VISTO = 'atlas:agente-visto'
const lerVisto = () => { try { return localStorage.getItem(CHAVE_VISTO) ?? '' } catch { return '' } }
const VALE_MS = 30 * 60_000

export function AgenteCelular({ t, api, esperarMs = 2000, agora = () => Date.now() }: { t: TelaDoCelular; api: Pick<ApiCelular, 'pedir'>; esperarMs?: number; agora?: () => number }) {
  const atual = useRef(t)
  useEffect(() => { atual.current = t })
  const [visto, setVisto] = useState(lerVisto)
  const ponte = useMemo<PonteSucesso>(() => ({
    async investigar(p) {
      const x = atual.current
      // Sem o notebook ligado (ou com um Atlas antigo) não há quem olhe: a tela já diz isso, e ninguém é incomodado.
      if (!x.estado?.computador.ligado || !x.estado.notebook?.olha) return null
      const { id } = await api.pedir('olhar', x.obraId ?? ID_NOTEBOOK, { sinal: p.sinal, tela: p.tela, texto: p.texto.slice(0, 2000), detalhe: p.detalhe ?? '' })
      const fim = Date.now() + 150_000
      while (Date.now() < fim) {
        const r = atual.current.estado?.notebook?.percebeu
        if (r?.pedido === id) return r.aviso ?? null
        await new Promise((ok) => setTimeout(ok, esperarMs))
      }
      return null
    },
  }), [api, esperarMs])
  const p = t.estado?.notebook?.percebeu
  const [aberto] = useState(agora)
  const novo = p && !p.pedido && p.aviso && p.em > visto && aberto - Date.parse(p.em) < VALE_MS ? p : null
  const verVisto = () => { if (!p) return; setVisto(p.em); try { localStorage.setItem(CHAVE_VISTO, p.em) } catch { /* só não lembra */ } }
  const obra = novo?.obra ?? t.obraId
  const acoes: Partial<Record<AcaoSucesso, () => void>> = {
    'cel-contas': t.abrirContas, 'cel-notebook': t.abrirNotebook, ...(obra ? { 'cel-obra': () => t.abrirObra(obra) } : {}),
  }
  return <AgenteSucesso celular ponte={ponte} tela={t.tela} papel={t.papel} acoes={acoes} pausado={t.pausado} chegou={novo?.aviso ?? null} onVisto={verVisto}
    onConversar={(a: AvisoSucesso) => t.conversar(obra, `O Atlas percebeu: ${a.titulo}. ${a.texto} Me ajude a resolver.`)} />
}
