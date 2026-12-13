import { useState, type FormEvent } from 'react'
import { CampoFalado, Icone } from '../ui'
import { Monograma, NomeAtlas } from '../marca/Marca'
import { CampoSenha } from './Admin'
import { juntarFalaEmail } from './compra'
import './admin.css'

// Login único do site (Luiz, 07/12/2026; protótipo aprovado, tela 5). Representante e equipe do Atlas entram aqui; o Atlas
// descobre quem é: e-mail de administrador (o servidor decide pela lista) abre /admin; o resto abre o painel do representante.
type R = { ok: true } | { ok: false; mensagem: string }
export interface LoginAdmin { entrar(email: string, senha: string): Promise<R>; eu(): Promise<R>; sair(): void }
export interface LoginRep { entrar(email: string, senha: string): Promise<R>; recuperarSenha(email: string): Promise<R> }

export function Login({ admin, rep, ir }: { admin: LoginAdmin; rep: LoginRep; ir: (destino: '/admin' | '/representante') => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [info, setInfo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setOcupado(true); setErro(''); setInfo('')
    const a = await admin.entrar(email, senha)
    if (!a.ok) { setOcupado(false); setErro(a.mensagem); return }
    if ((await admin.eu()).ok) { ir('/admin'); return }
    admin.sair()
    const r = await rep.entrar(email, senha)
    if (!r.ok) { setOcupado(false); setErro(r.mensagem); return }
    ir('/representante')
  }
  const esqueci = async () => {
    setErro(''); setInfo('')
    const r = await rep.recuperarSenha(email)
    if (r.ok) setInfo('Se esse e-mail tiver conta, chega uma mensagem para você criar uma senha nova. Confira também a caixa de spam.')
    else setErro(r.mensagem)
  }

  return (
    <div className="ad-solo">
      <form className="ad-login" onSubmit={entrar} noValidate>
        <div className="ad-marca"><Monograma fundo="escuro" largura={40} altura={22} /><NomeAtlas fundo="escuro" largura={96} altura={14} /></div>
        <span className="ad-rotulo-lime">Login</span>
        <h1>Entre no seu painel</h1>
        <CampoFalado rotulo="E-mail" type="email" valor={email} onChange={setEmail} placeholder="voce@exemplo.com.br" juntar={juntarFalaEmail} />
        <CampoSenha id="lg-senha" rotulo="Senha" autoComplete="current-password" valor={senha} onChange={setSenha} />
        {erro && <p role="alert" className="ad-erro">{erro}</p>}
        {info && <p role="status" className="ad-mute">{info}</p>}
        <button type="submit" className="ad-botao ad-botao--lime" disabled={ocupado}>{ocupado ? 'Entrando…' : <>Entrar <Icone nome="seta" /></>}</button>
        <button type="button" className="ad-link ad-link--centro" disabled={ocupado} onClick={() => void esqueci()}>Esqueci minha senha</button>
        <p className="ad-mute2">Para representantes e para a equipe do Atlas. Quem é cliente entra pelo aplicativo do Atlas no computador ou pela conta, com um código no e-mail.</p>
        <a className="ad-link ad-link--centro" href="/conta">Sou cliente: entrar na minha conta</a>
      </form>
    </div>
  )
}
