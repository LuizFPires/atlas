import { useEffect, useState, type FormEvent } from 'react'
import { Icone } from '../ui'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { CampoSenha } from './Admin'
import type { ConviteApi, ConviteRep } from './convite-api'
import './admin.css'

// Convite do representante (Luiz, 07/12/2026; protótipo aprovado às 22h08, telas 3 e 4).
// Passo 1: o resumo e o contrato inteiro; só segue com "Li o contrato inteiro e aceito as condições."
// Passo 2: cria a senha (o e-mail vem do convite). Aceitou: entra direto no painel do representante.
// Abrir esta página não gasta o convite; só o aceite usa.

const Marca = () => <div className="ad-marca"><Monograma fundo="escuro" largura={40} altura={22} /><NomeAtlas fundo="escuro" largura={96} altura={14} /></div>

export function Convite({ api, token: tokenInicial, entrar }: { api: ConviteApi; token: string; entrar: (email: string, senha: string) => Promise<boolean> }) {
  // O token é lido uma vez e apagado do endereço (não fica no histórico nem em print da tela).
  const [token] = useState(tokenInicial)
  useEffect(() => { if (window.location.hash) window.history.replaceState(null, '', window.location.pathname) }, [])
  const [c, setC] = useState<ConviteRep | null>(null)
  const [erro, setErro] = useState(() => (tokenInicial ? '' : 'Este link de convite está incompleto. Abra de novo pelo botão do e-mail.'))
  const [passo, setPasso] = useState<1 | 2>(1)
  const [li, setLi] = useState(false)
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [falha, setFalha] = useState('')

  useEffect(() => {
    let vivo = true
    if (!token) return
    api.ver(token).then((r) => { if (!vivo) return; if (r.ok) setC(r); else setErro(r.mensagem) })
    return () => { vivo = false }
  }, [api, token])

  const criar = async (e: FormEvent) => {
    e.preventDefault()
    if (!c) return
    if (senha.length < 8) { setFalha('A senha precisa ter pelo menos 8 caracteres.'); return }
    if (senha !== conf) { setFalha('As duas senhas não estão iguais.'); return }
    setOcupado(true); setFalha('')
    const r = await api.aceitar(token, c.contrato.versao, senha)
    if (!r.ok) { setOcupado(false); setFalha(r.mensagem); return }
    if (!(await entrar(r.email, senha))) { setOcupado(false); setFalha('Sua conta foi criada. Entre pelo Login com o seu e-mail e a senha que acabou de criar.') }
  }

  if (erro) {
    return (
      <div className="ad-solo"><div className="ad-login"><Marca />
        <h1>Convite</h1>
        <p role="alert" className="ad-erro">{erro}</p>
        <a className="ad-botao ad-botao--lime" href="/login">Ir para o Login</a>
      </div></div>
    )
  }
  if (!c) return <div className="ad-solo"><p role="status" className="ad-mute">Abrindo o seu convite…</p></div>

  return (
    <div className="ad-solo">
      <div className="ad-login ad-convite">
        <Marca />
        <span className="ad-rotulo-lime">Convite · passo {passo} de 2</span>
        {passo === 1 ? <>
          <h1>Bem-vindo, {c.nome}. Leia o contrato.</h1>
          <section className="ad-card" aria-label="Em resumo">
            <b>Em resumo</b>
            <ul className="ad-p">{c.contrato.resumo.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
          <section className="ad-convite-contrato" aria-label="Contrato" tabIndex={0}>
            {c.contrato.texto.split('\n').map((l, i) => (l.trim() ? <p key={i}>{l}</p> : null))}
          </section>
          <label className="ad-convite-aceite">
            <input type="checkbox" checked={li} onChange={(e) => setLi(e.target.checked)} />
            <span>Li o contrato inteiro e aceito as condições.</span>
          </label>
          <button type="button" className="ad-botao ad-botao--lime" disabled={!li} onClick={() => setPasso(2)}>Aceitar e continuar <Icone nome="seta" /></button>
        </> : (
          <form className="ad-convite-form" onSubmit={criar} noValidate>
            <h1>Crie a sua senha</h1>
            <div className="at-campo"><span className="at-campo-rotulo">E-mail</span><span className="ad-num">{c.email}</span></div>
            <CampoSenha id="cv-senha" rotulo="Senha" autoComplete="new-password" valor={senha} onChange={setSenha} />
            <CampoSenha id="cv-senha2" rotulo="Repita a senha" autoComplete="new-password" valor={conf} onChange={setConf} />
            <p className="ad-mute">Pelo menos 8 caracteres. Só você deve saber.</p>
            {falha && <p role="alert" className="ad-erro">{falha}</p>}
            <button type="submit" className="ad-botao ad-botao--lime" disabled={ocupado}>{ocupado ? 'Criando a sua conta…' : <>Criar a minha conta <Icone nome="seta" /></>}</button>
            <button type="button" className="ad-link ad-link--centro" disabled={ocupado} onClick={() => setPasso(1)}>Voltar ao contrato</button>
          </form>
        )}
      </div>
    </div>
  )
}
