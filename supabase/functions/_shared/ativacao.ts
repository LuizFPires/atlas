// Item 3 — ativação por e-mail + código de 6 dígitos. 1 licença = 1 computador ativo.
import { codigo6, hmac, iguais, sha256, tokenAleatorio } from './cripto.ts'
import { consumirLinkOuFalha, validarLink } from './links.ts'
import { COMPUTADORES } from './planos.ts'
import { type Deps, ErroRegra, type Finalidade, HASH_RE } from './tipos.ts'

export const VALIDADE_CODIGO_MS = 10 * 60_000
export const MAX_TENTATIVAS = 5
/** Emissão: no máximo 3 códigos a cada 15 min, por cliente e por IP. */
export const MAX_EMISSOES = 3
export const JANELA_LIMITE_MS = 15 * 60_000
/** Tentativas de conferir código por cliente+finalidade na janela (somando todos os códigos emitidos). */
export const MAX_TENTATIVAS_JANELA = 10

const norm = (e: string) => e.trim().toLowerCase()

/** HMAC do computador para o ledger de teste grátis (domínio 'dispositivo:'; sem o segredo não dá para reverter). */
export const hashDispositivo = (d: Deps, computadorHash: string) => hmac(d.segredo, `dispositivo:${computadorHash}`)
export const SINAIS_PARA_BARRAR = 2
const SINAL_RE = /^[0-9a-f]{64}$/
/** Até 4 sinais válidos (sha256 em hex, já feitos pelo app), sem repetir, como HMAC do domínio 'sinal:'. Lixo é ignorado. */
export async function hashSinais(d: Deps, bruto: unknown): Promise<string[]> {
  const validos = [...new Set((Array.isArray(bruto) ? bruto : []).filter((x): x is string => typeof x === 'string' && SINAL_RE.test(x)))].slice(0, 4)
  return Promise.all(validos.map((x) => hmac(d.segredo, `sinal:${x}`)))
}
/** A trava "1 teste por computador" vale só para teste grátis de verdade: cortesia E origem degustacao. Compra nunca entra. */
export const ehTesteGratis = (l: { tipo?: string; origem?: string | null }) => l.tipo === 'cortesia' && l.origem === 'degustacao'
export const MSG_JA_TESTOU = 'Este computador já usou o teste grátis do Atlas. Para continuar por aqui, é só assinar; seu teste fica por conta da casa, mas o próximo é pago.'

/** Hash do código com HMAC do servidor: sem o segredo, o banco vazado não deixa testar 10^6 códigos offline. */
const hashCodigo = (d: Deps, clienteId: string, f: Finalidade, codigo: string) => hmac(d.segredo, `codigo:${clienteId}:${f}:${codigo}`)

/**
 * Resposta neutra: não revela se o e-mail existe nem se o limite por cliente foi atingido.
 * O limite por IP vale para qualquer e-mail (429), então não vaza nada sobre contas.
 */
export async function solicitarCodigo(d: Deps, email: string, finalidade: Finalidade = 'ativacao', ip = 'desconhecido') {
  if (!(await d.store.tentarEvento(`emissao:ip:${ip}`, MAX_EMISSOES, JANELA_LIMITE_MS, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Você pediu códigos demais. Espere uns 15 minutos e tente de novo.', 429)
  }
  const cliente = await d.store.clientePorEmail(norm(email))
  if (cliente) await emitirCodigo(d, cliente, finalidade)
  return { ok: true }
}

/** Gera e manda o código, se a licença estiver ativa e o limite por cliente deixar. Silencioso quando não manda. */
async function emitirCodigo(d: Deps, cliente: { id: string; email_compra: string }, finalidade: Finalidade) {
  const lic = await d.store.licencaDoCliente(cliente.id)
  if (!lic || lic.status === 'cancelada') return
  if (!(await d.store.tentarEvento(`emissao:cliente:${cliente.id}:${finalidade}`, MAX_EMISSOES, JANELA_LIMITE_MS, d.agora()))) return
  const c = codigo6()
  await d.store.inserirCodigo(
    {
      cliente_id: cliente.id,
      finalidade,
      codigo_hash: await hashCodigo(d, cliente.id, finalidade, c),
      expira_em: new Date(d.agora().getTime() + VALIDADE_CODIGO_MS),
    },
    d.agora(),
  )
  // M31: licença em inglês recebe o código em inglês.
  await d.enviarCodigoPorEmail(cliente.email_compra, c, await d.store.idiomaDaLicenca(lic.id))
}

/** "ana@loja.com" -> "a***@loja.com": o suficiente para a pessoa reconhecer o próprio e-mail, sem expô-lo inteiro. */
export function mascararEmail(email: string): string {
  const [u, dom] = email.split('@')
  return `${(u ?? '').slice(0, 1)}***@${dom ?? ''}`
}

/**
 * Código automático pelo link do e-mail (decisão do Luiz, 22/11/2026): o app abre com o token do link, e o servidor manda o
 * código para o e-mail de quem recebeu o link. A pessoa só digita os 6 números; não precisa escrever o e-mail de novo.
 * O código continua obrigatório: o instalador (com o token no nome) pode ter sido repassado a outra pessoa.
 */
export async function solicitarCodigoPeloLink(d: Deps, token: string, ip = 'desconhecido') {
  if (!(await d.store.tentarEvento(`emissao:ip:${ip}`, MAX_EMISSOES, JANELA_LIMITE_MS, d.agora()))) {
    throw new ErroRegra('muitas_solicitacoes', 'Você pediu códigos demais. Espere uns 15 minutos e tente de novo.', 429)
  }
  const link = await validarLink(d, token)
  const cliente = await d.store.clientePorId(link.cliente_id)
  if (!cliente) throw new ErroRegra('link_invalido', 'Esse link não existe (pode ter sido copiado pela metade). Abra de novo pelo botão do e-mail ou peça um link novo.', 404)
  await emitirCodigo(d, cliente, 'ativacao')
  // M31: o app ainda não ativado passa a falar o idioma da licença já na tela do código.
  const lic = await d.store.licencaDoCliente(cliente.id)
  const idioma = lic ? await d.store.idiomaDaLicenca(lic.id) : 'pt'
  return { ok: true, email_mascarado: mascararEmail(cliente.email_compra), idioma }
}

/** Confere e consome o código (usado também pela troca de computador). Tudo por UPDATE atômico no store. */
export async function consumirCodigo(d: Deps, clienteId: string, finalidade: Finalidade, codigo: string) {
  const chave = `falhas:${clienteId}:${finalidade}`
  if (!(await d.store.tentarEvento(chave, MAX_TENTATIVAS_JANELA, JANELA_LIMITE_MS, d.agora()))) {
    throw new ErroRegra('muitas_tentativas', 'Muitas tentativas seguidas. Espere uns 15 minutos.', 429)
  }
  const c = await d.store.codigoAberto(clienteId, finalidade)
  if (!c || c.expira_em <= d.agora()) throw new ErroRegra('codigo_invalido', 'Código vencido ou inexistente. Peça um novo.', 400)
  if (c.tentativas >= MAX_TENTATIVAS) throw new ErroRegra('codigo_bloqueado', 'Muitas tentativas. Peça um novo código.', 429)
  // A tentativa é contada ANTES de comparar: quem chuta em paralelo gasta as mesmas 5 vagas.
  const t = await d.store.incrementarTentativa(c.id, MAX_TENTATIVAS, d.agora())
  if (!t) throw new ErroRegra('codigo_bloqueado', 'Muitas tentativas. Peça um novo código.', 429)
  if (!iguais(await hashCodigo(d, clienteId, finalidade, codigo.trim()), t.codigo_hash)) {
    throw new ErroRegra('codigo_invalido', 'Código incorreto. Confira os 6 números do e-mail mais recente (o código anterior deixa de valer) ou peça um novo.', 400)
  }
  if (!(await d.store.consumirCodigo(c.id, MAX_TENTATIVAS, d.agora()))) {
    throw new ErroRegra('codigo_invalido', 'Código vencido ou já usado. Peça um novo.', 400)
  }
  await d.store.limparEventos(chave)
}

export async function confirmarAtivacao(d: Deps, a: { email: string; codigo: string; token: string; computador_hash: string; /** Outros sinais do aparelho, já embaralhados pelo app (até 4). Só valem para o teste grátis. */ sinais?: unknown }) {
  if (!HASH_RE.test(a.computador_hash)) throw new ErroRegra('computador_invalido', 'O Atlas deste computador mandou uma identificação que o servidor não reconhece. Atualize o Atlas e tente de novo.')
  const link = await validarLink(d, a.token)
  // Sem e-mail (veio pelo link, com o código automático): o dono é quem recebeu o link.
  const cliente = a.email.trim() ? await d.store.clientePorEmail(norm(a.email)) : await d.store.clientePorId(link.cliente_id)
  if (!cliente || cliente.id !== link.cliente_id) throw new ErroRegra('codigo_invalido', 'E-mail ou código não conferem. Confira o e-mail e use o código da mensagem mais recente.', 400)
  const lic = await d.store.licencaDoCliente(cliente.id)
  // Planos (28/11/2026): assinatura encerrada não ativa computador novo; a mensagem leva a contratar de novo.
  if (lic && lic.status === 'cancelada') throw new ErroRegra('assinatura_encerrada', 'A sua assinatura do Atlas foi encerrada. Para voltar a usar, contrate de novo em atlas-ia.app.br, na parte de planos. As suas obras e o código continuam seus.', 403)
  if (!lic) throw new ErroRegra('sem_licenca', 'Não achamos essa licença. Confira se é o mesmo e-mail da compra.', 404)
  // Planos (0041): Start 1 computador, Team até 2, Master até 4. O mesmo computador ativando de novo não conta como outro.
  const atual = await d.store.ativacaoDoComputador(lic.id, a.computador_hash)
  let limite = 0
  if (!atual) {
    limite = COMPUTADORES[(await d.store.planoDaLicenca(lic.id)).plano]
    if ((await d.store.ativacoesAtivas(lic.id)).length >= limite) {
      throw new ErroRegra('outro_computador', limite === 1
        ? 'Essa licença já está em outro computador. Use "Trocar de computador" no portal.'
        : `O seu plano já está em ${limite} computadores, que é o limite dele. Desligue um no portal ("Trocar de computador") ou suba de plano.`, 409)
    }
  }
  // 1 degustação por computador (só teste grátis; compra e cortesia manual do gestor não entram). Antes de gastar o código.
  const dispositivo = ehTesteGratis(lic) ? await hashDispositivo(d, a.computador_hash) : null
  if (!atual && dispositivo && (await d.store.computadorJaTestou(dispositivo, lic.id))) {
    await d.store.registrarBarradaDispositivo(dispositivo, d.agora()) // alimenta a auto-auditoria (bloco C)
    throw new ErroRegra('ja_testou_neste_computador', MSG_JA_TESTOU, 409)
  }
  // Teste grátis repetido (04/12/2026): trocar o "número da máquina" é fácil. O app manda outros sinais do aparelho (placa,
  // disco, série), já embaralhados; aqui viram HMAC, como o computador. DOIS sinais que outro teste já usou = mesmo aparelho.
  // Um só não barra: há placas genéricas com o mesmo número em computadores diferentes.
  const sinais = dispositivo ? await hashSinais(d, a.sinais) : []
  if (!atual && sinais.length) {
    let iguais = 0
    for (const h of sinais) if (await d.store.computadorJaTestou(h, lic.id)) iguais++
    if (iguais >= SINAIS_PARA_BARRAR) {
      await d.store.registrarBarradaDispositivo(dispositivo!, d.agora())
      throw new ErroRegra('ja_testou_neste_computador', MSG_JA_TESTOU, 409)
    }
  }
  await consumirCodigo(d, cliente.id, 'ativacao', a.codigo)
  await consumirLinkOuFalha(d, link.id)
  // Segredo da ativação: devolvido uma única vez ao app; no banco fica só o hash.
  const token_dispositivo = tokenAleatorio()
  const tokenHash = await sha256(token_dispositivo)
  if (atual) await d.store.rotacionarToken(atual.id, tokenHash)
  else {
    if (dispositivo && !(await d.store.registrarDispositivoTeste(dispositivo, lic.id, d.agora()))) throw new ErroRegra('ja_testou_neste_computador', MSG_JA_TESTOU, 409)
    // 0081: a inserção confere o limite atomicamente; se a corrida encheu o plano, barra aqui.
    if (!(await d.store.inserirAtivacao(lic.id, a.computador_hash, d.agora(), tokenHash, limite))) {
      throw new ErroRegra('outro_computador', limite === 1
        ? 'Essa licença já está em outro computador. Use "Trocar de computador" no portal.'
        : `O seu plano já está em ${limite} computadores, que é o limite dele. Desligue um no portal ("Trocar de computador") ou suba de plano.`, 409)
    }
    // Os sinais entram no mesmo registro do computador (o primeiro teste que usou fica dono; os outros só contam).
    for (const h of sinais) await d.store.registrarDispositivoTeste(h, lic.id, d.agora()).catch(() => false)
  }
  // M31: o app passa a falar o idioma da licença (decidido na compra, fixo depois).
  const idioma = await d.store.idiomaDaLicenca(lic.id)
  return { licenca_id: lic.id, nome_tratamento: cliente.nome_tratamento, email: cliente.email_compra, token_dispositivo, idioma }
}
