// Perfis no aplicativo (Luiz, 13/12/2026): escolher como entrar, trocar pelo topo e as casas do representante e do
// administrador dentro do app (os mesmos painéis do site, com a barra de baixo e o login do próprio app).
import { Alca } from './Alca'
import { useState } from 'react'
import { Icone, type NomeIcone } from '../ui/Icone'
import { NOME_PERFIL, type IdPerfil } from './perfis'

const SOBRE: Record<IdPerfil, { sub: string; icone: NomeIcone; classe: string }> = {
  cliente: { sub: 'Minhas obras e meus sistemas', icone: 'obra', classe: 'pf-cor--cliente' },
  representante: { sub: 'Meus clientes, agenda e recebimentos', icone: 'pessoas', classe: 'pf-cor--rep' },
  admin: { sub: 'Painel do Atlas inteiro', icone: 'escudo', classe: 'pf-cor--admin' },
}
const subDe = (p: IdPerfil, consulta: boolean) => (p === 'representante' && consulta ? 'Ver o painel de um representante, só para consulta' : SOBRE[p].sub)

function BotaoPerfil({ p, consulta, ativo, onClick }: { p: IdPerfil; consulta: boolean; ativo?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`cel-cartao cel-item pf-perfil ${ativo ? 'pf-perfil--on' : ''}`} aria-current={ativo ? 'true' : undefined} onClick={onClick}>
      <span className={`pf-bola ${SOBRE[p].classe}`}><Icone nome={SOBRE[p].icone} /></span>
      <span className="cel-item__txt"><span className="cel-forte">{NOME_PERFIL[p]}</span><span className="cel-sub">{subDe(p, consulta)}</span></span>
      <Icone nome="chevron" />
    </button>
  )
}

export function EscolherPerfil({ perfis, consulta, onEscolher }: { perfis: IdPerfil[]; consulta: boolean; onEscolher: (p: IdPerfil, lembrar: boolean) => void }) {
  const [lembrar, setLembrar] = useState(true)
  return (
    <main className="cel">
      <div className="cel-corpo">
        <span className="cel-rotulo">ATLAS</span>
        <h1 className="cel-titulo">Como você quer entrar?</h1>
        <p className="cel-sub">{`O seu e-mail tem ${perfis.length} perfis. Você troca quando quiser, tocando no seu perfil no alto da tela.`}</p>
        <div role="group" aria-label="Perfis" className="pf-lista">
          {perfis.map((p) => <BotaoPerfil key={p} p={p} consulta={consulta} onClick={() => onEscolher(p, lembrar)} />)}
        </div>
        <button type="button" role="switch" aria-checked={lembrar} className="pf-chave" onClick={() => setLembrar(!lembrar)}>
          <span className={`pf-chave__trilho ${lembrar ? 'pf-chave__trilho--on' : ''}`} aria-hidden="true" />Da próxima vez, entrar direto no último que usei
        </button>
      </div>
    </main>
  )
}

export function ChipPerfil({ atual, onClick }: { atual: IdPerfil; onClick: () => void }) {
  return (
    <button type="button" className="pf-chip" aria-label={`Trocar de perfil (agora: ${NOME_PERFIL[atual]})`} onClick={onClick}>
      <span className={`pf-ponto ${SOBRE[atual].classe}`} aria-hidden="true" />{NOME_PERFIL[atual]}<Icone nome="chevron" tamanho={14} />
    </button>
  )
}

export function FolhaPerfis({ perfis, atual, consulta, onEscolher, onFechar, onSair }: { perfis: IdPerfil[]; atual: IdPerfil; consulta: boolean; onEscolher: (p: IdPerfil) => void; onFechar: () => void; onSair: () => void }) {
  return (
    <div className="cel-folha pf-folha" role="dialog" aria-label="Entrar como">
      <div className="cel-folha__fundo" onClick={onFechar} />
      <div className="cel-folha__in cel-folha__in--curta">
        <Alca onFechar={onFechar} />
        <div className="cel-folha__topo"><span className="cel-forte">Entrar como</span><button type="button" className="cel-voltar" aria-label="Fechar" onClick={onFechar}>✕</button></div>
        <div className="pf-lista">{perfis.map((p) => <BotaoPerfil key={p} p={p} consulta={consulta} ativo={p === atual} onClick={() => onEscolher(p)} />)}</div>
        <button type="button" className="pf-sair" onClick={onSair}>Sair deste celular</button>
      </div>
    </div>
  )
}

