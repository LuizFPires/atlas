import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './styles/tokens.css'
import { TemaProvider } from './tema/tema'
import { Painel } from './app/Painel'
import { criarPainelFixture } from './app/ponte-painel'
import { criarModoObraFixture } from './app/ponte-construcao'
import { criarNuvemFixture } from './app/ponte-nuvem'
const obra = { nome: 'LOCAPONTO', pasta: 'agenda' }
const pausada = new URLSearchParams(location.search).get('p') === '1'
localStorage.setItem('atlas:nuvem:confirmar', '1')
const painel = criarPainelFixture({ agora: () => new Date(2026, 10, 18, 14, 40) })
const nuvem = criarNuvemFixture({ escolha: 'nuvem', ligada: true, claudeAutorizado: true, noar: true, noarPerguntado: true }, { appInstalado: true })
;(async () => { if (pausada) await painel.pausar(obra.pasta)
  createRoot(document.getElementById('root')!).render(<TemaProvider><div style={{ background: 'var(--bg)', color: 'var(--text)', minHeight: '100vh', padding: 24 }}><Painel obra={obra} painel={painel} modos={criarModoObraFixture({ [obra.pasta]: 'automatico' })} nuvem={nuvem} sondagemMs={0} /></div></TemaProvider>) })()
