// Planos (Luiz, 28/11/2026): quando o cliente toca em algo que o plano dele não libera, explica com calma o que é,
// em qual plano está e leva à página de planos. Nunca trava o resto do Atlas.
import { Icone } from '../ui'
import { NOME_PLANO, PAGINA_PLANOS, planoQueLibera, TEXTO_RECURSO, type PlanoAtlas, type RecursoPlano } from './plano-atlas'
import '../web/web.css'

export function AvisoPlano({ recurso, plano, onFechar }: { recurso: RecursoPlano; plano: PlanoAtlas; onFechar: () => void }) {
  const precisa = NOME_PLANO[planoQueLibera(recurso)]
  return (
    <div className="v-fundo" onClick={onFechar}>
      <div className="v-modal" role="dialog" aria-modal="true" aria-labelledby="aviso-plano-t" onClick={(e) => e.stopPropagation()}>
        <h2 id="aviso-plano-t">Disponível no plano {precisa}</h2>
        <p>{TEXTO_RECURSO[recurso]}</p>
        <p>O seu plano hoje é o <b>{NOME_PLANO[plano]}</b>. Para liberar, mude para o {precisa}: tudo o que você já fez continua igual.</p>
        <a className="v-acao" href={PAGINA_PLANOS} target="_blank" rel="noopener noreferrer">Ver os planos <Icone nome="seta" /></a>
        <button type="button" className="v-acao v-acao--contorno" onClick={onFechar} autoFocus>Agora não</button>
      </div>
    </div>
  )
}
