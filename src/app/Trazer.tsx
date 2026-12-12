import { useState } from 'react'
import { textoDaTrava, comMotivo } from './explicar-trava'
import { Botao, CampoFalado, Icone } from '../ui'
import { linkCurto } from './estilo-dados'
import { normalizarLinkPrototipo, type PonteImportar, type Recebido, type ZipEscolhido } from './ponte-importar'
import type { PonteObras } from './ponte-obras'
import { conferirPacote, LISTA_VERIFICACAO, RECADO } from './trazer-dados'
import './trazer.css'

interface Props {
  obras: PonteObras
  importar: PonteImportar
  onVoltar: () => void
  /** Depois de conferido. A tela de ajustar o protótipo (F07) é do M16; até lá volta às obras. */
  /** Pacote guardado na obra: segue para as telas dela (antes voltava para a tela inicial; Luiz, 26/11/2026). */
  onConcluir?: (obra: { pasta: string; nome: string }) => void | Promise<void>
}

const MB = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)

const recadoDoErro = (e: unknown) => {
  switch (e instanceof Error ? e.message : '') {
    case 'tipo-nao-aceito': return 'Esse arquivo não é um .zip. Mande o prototipo-atlas.zip que a outra IA te devolveu.'
    case 'grande-demais': return 'Esse .zip é grande demais (o limite é 50 MB). Peça para a outra IA mandar sem vídeos nem arquivos pesados.'
    case 'muitas-entradas':
    case 'zip-bomba':
    case 'compressao-suspeita': return 'Esse .zip tem coisa demais ou está estranho, então eu não abri por segurança. Peça para a outra IA refazer só com as telas, os textos e as imagens.'
    case 'arquivo-nao-aceito': return 'Tem um arquivo dentro do .zip que eu não aceito (por exemplo um programa). Não abri nada. Peça para a outra IA mandar só telas, textos e imagens.'
    case 'caminho-inseguro':
    case 'link-nao-aceito': return 'O .zip tem um jeito de guardar arquivos que não é seguro, então eu não abri. Peça para a outra IA gerar de novo.'
    case 'zip-vazio': return 'Esse .zip está vazio. Peça para a outra IA mandar de novo.'
    case 'ja-recebido': return 'Essa obra já tem um protótipo guardado. Use outro nome de obra.'
    case 'indisponivel': return 'A importação ainda não está ligada neste computador. Quando estiver, este botão passa a funcionar; por enquanto, não há nada que você precise refazer.'
    default: return textoDaTrava(e, 'Não consegui receber esse arquivo.')
  }
}

/** F06c: trazer um protótipo feito em outra IA. Passo 1: recado para copiar. Passo 2: o .zip e o link que a IA devolveu.
 *  Um passo por tela desde 12/12/2026 (PLAN, Milestone 155; desenho em docs/prototipos/obra-nova). */
export function TrazerPrototipo({ obras, importar, onVoltar, onConcluir }: Props) {
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [nome, setNome] = useState('')
  const [zip, setZip] = useState<ZipEscolhido | null>(null)
  const [recebido, setRecebido] = useState<Recebido | null>(null)
  // .zip escolhido e conferido antes de a obra ter nome: fica esperando o nome para ser guardado.
  const [pendente, setPendente] = useState(false)
  const [avisoZip, setAvisoZip] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [linkTxt, setLinkTxt] = useState('')
  const [link, setLink] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [passo, setPasso] = useState<1 | 2>(1)
  const [verRecado, setVerRecado] = useState(false)
  const [verLink, setVerLink] = useState(false)
  const [verLista, setVerLista] = useState(false)

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(RECADO)
      setCopiado(true)
      setAviso('')
    } catch (e) {
      setCopiado(false)
      setVerRecado(true) // sem copiar sozinho, o texto fica à vista para a pessoa selecionar
      setAviso(comMotivo(e, 'Não consegui copiar sozinho. Selecione o texto do recado, copie e cole na outra conversa.'))
    }
  }

  // Guarda o .zip já conferido dentro da pasta da obra (só cria a pasta quando há nome e o pacote passou).
  const guardar = async (z: ZipEscolhido) => {
    const { pasta } = await obras.criarSubpasta(nome.trim())
    const r = await importar.receber(pasta, z.token)
    setRecebido(r)
    setPendente(false)
    setAvisoZip('')
    return r
  }

  // Luiz (26/11/2026): o botão abre o arquivo a qualquer hora. Sem nome ainda, o Atlas confere o .zip e espera o nome.
  const escolherZip = async () => {
    setErro('')
    setOcupado(true)
    try {
      const z = await importar.escolherZip()
      if (!z) return
      setZip(z)
      setRecebido(null)
      await importar.validar(z.token) // só cria a pasta da obra se o pacote passar
      if (nome.trim()) await guardar(z)
      else { setPendente(true); setAvisoZip('Arquivo conferido. Agora escreva o nome da obra e toque em "Abrir no Atlas e ajustar".') }
    } catch (e) {
      setZip(null)
      setRecebido(null)
      setPendente(false)
      setAvisoZip('')
      setErro(recadoDoErro(e))
    } finally { setOcupado(false) }
  }

  const seguir = async () => {
    let r = recebido
    if (!r && pendente && zip) {
      if (!nome.trim()) { setErro('Escreva o nome da obra primeiro. Pode ser o nome do seu sistema.'); return }
      setErro('')
      setOcupado(true)
      try { r = await guardar(zip) } catch (e) { setErro(recadoDoErro(e)); return } finally { setOcupado(false) }
    }
    if (!onConcluir || !r) { onVoltar(); return }
    setOcupado(true)
    try { await onConcluir({ pasta: r.pasta, nome: nome.trim() }) } catch (e) { setErro(textoDaTrava(e, 'Não consegui abrir as telas trazidas.')) } finally { setOcupado(false) }
  }

  const conferencia = recebido ? conferirPacote(recebido, link) : []

  const anotarLink = () => {
    if (!linkTxt.trim()) return
    const l = normalizarLinkPrototipo(linkTxt)
    if (!l) { setErro('Esse link não parece certo. Cole o endereço completo do protótipo no ar (começa com https).'); return }
    setErro('')
    setLink(l)
  }

  // Luiz (12/12/2026): um passo por tela. Passo 1: o recado para a outra IA. Passo 2: o arquivo que ela devolveu.
  if (passo === 1) {
    return (
      <div className="at-trazer at-trazer--centro">
        <button type="button" className="at-trazer__voltar" onClick={onVoltar}>← Voltar</button>
        <span className="at-trazer__rotulo">JÁ TENHO UM PROTÓTIPO · 1 DE 2</span>
        <h1>Peça o protótipo para a IA que fez</h1>
        <p className="at-trazer__sub">Copie o recado e cole na conversa onde você fez o protótipo (Claude, ChatGPT, Codex, Lovable ou qualquer outra). Ela devolve um arquivo .zip.</p>
        <button type="button" className="at-trazer__copiar" onClick={copiar}>
          <Icone nome={copiado ? 'check' : 'clipe'} tamanho={18} />{copiado ? 'Copiado' : 'Copiar o recado'}
        </button>
        {copiado && <p className="at-trazer__aviso" role="status">Recado copiado. Cole na conversa da outra IA e volte aqui com o arquivo.</p>}
        {aviso && <p className="at-nova__erro" role="alert">{aviso}</p>}
        <button type="button" className="at-trazer__sublink" aria-expanded={verRecado} onClick={() => setVerRecado((v) => !v)}>{verRecado ? 'Esconder o recado' : 'Ver o que o recado diz'}</button>
        {verRecado && <pre className="at-trazer__recado" tabIndex={0} aria-label="Recado para a outra IA">{RECADO}</pre>}
        <div className="at-trazer__rodape-centro">
          <button type="button" className="at-trazer__sublink at-trazer__sublink--forte" onClick={() => { setPasso(2); setAviso('') }}>Já tenho o arquivo .zip →</button>
        </div>
      </div>
    )
  }

  return (
    <div className="at-trazer at-trazer--centro">
      <button type="button" className="at-trazer__voltar" onClick={() => { setPasso(1); setErro('') }}>← Voltar</button>
      <span className="at-trazer__rotulo">JÁ TENHO UM PROTÓTIPO · 2 DE 2</span>
      <h1>Traga o arquivo que a IA devolveu</h1>
      <button type="button" className={`at-trazer__solta${zip ? ' at-trazer__solta--ok' : ''}`} onClick={escolherZip} disabled={ocupado} aria-label="prototipo-atlas.zip: escolher arquivo">
        <span className="at-trazer__solta-ic"><Icone nome={recebido || pendente ? 'check' : 'caixa'} tamanho={26} /></span>
        <b>{zip?.nome ?? 'Escolher o arquivo .zip'}</b>
        <span>{ocupado ? 'Conferindo com cuidado…' : recebido && zip ? `recebido · ${MB(zip.tamanho)}` : pendente && zip ? 'conferido · falta o nome da obra' : 'O arquivo prototipo-atlas.zip que a IA te mandou'}</span>
      </button>
      <div className="at-trazer__campo">
        <CampoFalado rotulo="Nome da obra" obs="(como você quer chamar o seu sistema)" valor={nome} onChange={setNome} placeholder="Ex.: Agenda da Barbearia do Zé" />
      </div>
      {avisoZip && !erro && <p className="at-trazer__aviso" role="status">{avisoZip}</p>}
      {erro && <p className="at-nova__erro" role="alert">{erro}</p>}

      {recebido && (
        <section className="at-trazer__conferido" aria-label="O Atlas conferiu o que chegou">
          <b>O Atlas conferiu o que chegou</b>
          <ul className="at-trazer__checks" aria-label="O que chegou">
            {conferencia.map((c) => (
              <li key={c.id} className="at-trazer__check">
                <span className={`at-trazer__check-ic ${c.tipo === 'falta' ? 'at-trazer__check-ic--aviso' : ''}`} aria-label={c.tipo === 'ok' ? 'Tudo certo' : 'Atenção'}>{c.tipo === 'ok' ? <Icone nome="check" tamanho={14} /> : '!'}</span>
                <div><b>{c.titulo}</b><span>{c.txt}</span></div>
              </li>
            ))}
          </ul>
          <div className="at-trazer__guardado">Tudo foi guardado na pasta da obra: <b>Atlas\Obras\{recebido.pasta}</b>. Você não precisa mexer nela.</div>
        </section>
      )}

      <Botao disabled={ocupado || !(recebido || (pendente && nome.trim()))} onClick={() => { void seguir() }}>Abrir no Atlas e ajustar →</Botao>
      {!recebido && <p className="at-trazer__sub">O Atlas confere o que chegou e completa o que faltar, no mesmo estilo.</p>}

      {link
        ? <p className="at-trazer__aviso" role="status">Link anotado: <b>{linkCurto(link)}</b></p>
        : <button type="button" className="at-trazer__sublink" aria-expanded={verLink} onClick={() => setVerLink((v) => !v)}>Tem também o link do protótipo no ar? <b>Colar o link</b></button>}
      {verLink && !link && (
        <form className="at-trazer__link" onSubmit={(e) => { e.preventDefault(); anotarLink() }}>
          <CampoFalado rotulo="Link do protótipo" obs="(o endereço que a IA te mandou)" valor={linkTxt} onChange={setLinkTxt} placeholder="agenda-ze.lovable.app" />
          <Botao type="submit" variante="secundario">Anotar link</Botao>
        </form>
      )}
      {!recebido && <button type="button" className="at-trazer__sublink" aria-expanded={verLista} onClick={() => setVerLista((v) => !v)}>{verLista ? 'Esconder a lista' : 'Ver o que o arquivo precisa ter'}</button>}
      {verLista && !recebido && (
        <ul className="at-trazer__checks at-trazer__checks--lista" aria-label="O que o .zip deve ter">
          {LISTA_VERIFICACAO.map((i) => (
            <li key={i.id} className="at-trazer__check"><div><b>{i.nome}{i.obrigatorio ? '' : ' (opcional)'}</b><span>{i.desc}</span></div></li>
          ))}
        </ul>
      )}
    </div>
  )
}
