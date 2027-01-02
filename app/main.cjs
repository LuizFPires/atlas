// Processo principal do app Atlas (Electron). Reaproveita o front (dist-app/, gerado por `npm run build:app`).
'use strict'
const { app, BrowserWindow, dialog, ipcMain, Menu, net, Notification, powerSaveBlocker, session, shell, WebContentsView } = require('electron')
// Voz mais rápida (23/11/2026): libera o SharedArrayBuffer para o Whisper usar vários núcleos do processador.
// Precisa vir antes do app ficar pronto. O app carrega só arquivos locais e nunca páginas de fora.
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer')
// Luiz (29/12/2026 08h11): "Notebook está ligado e olha a mensagem no celular". Com o Atlas atrás de outra janela, o Chromium segurava
// os relógios (de 20 s para 1 min ou mais): o celular perdia o sinal do notebook e os pedidos esperavam. As animações continuam
// parando com a janela escondida (a página ainda sabe que está escondida), então o canteiro 3D não gasta bateria à toa.
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
const crypto = require('node:crypto')
const os = require('node:os')
const path = require('node:path')
const { execFileSync, spawn } = require('node:child_process')
// Mac (M46): aberto pelo Finder, o app recebe um PATH mínimo e não acharia claude, gh, git nem node. Acrescenta as pastas certas
// (as do próprio Atlas primeiro). Vale para o app e para tudo o que ele roda (a linha de produção herda este PATH).
if (process.platform === 'darwin') {
  const { pastasDeProgramasMac, pathCompleto } = require('./plataforma.cjs')
  process.env.PATH = pathCompleto(process.env.PATH, pastasDeProgramasMac({ home: os.homedir(), dadosApp: app.getPath('userData') }))
}
// Windows (Elias, 02/12/2026): as ferramentas portáteis que o Atlas baixa (preparar-windows.cjs) e as pastas onde Node, Git,
// GitHub e Claude Code costumam ficar entram no PATH, mesmo quando o PATH herdado ainda é o de antes do instalador.
if (process.platform === 'win32') {
  const { pastasDeProgramasWindows, pathCompleto } = require('./plataforma.cjs')
  process.env.ATLAS_FERRAMENTAS = path.join(app.getPath('userData'), 'ferramentas')
  process.env.PATH = pathCompleto(process.env.PATH, pastasDeProgramasWindows({ env: process.env, dadosApp: app.getPath('userData') }), ';')
}
// ATUALIZAÇÃO PRIMEIRO (Luiz, 02/12/2026, caso do Matheus): a atualização automática liga antes de todo o resto. Se algo quebrar
// enquanto o Atlas abre (até um arquivo que falta), o socorro busca a versão corrigida e instala na hora, sem o cliente
// precisar baixar o instalador de novo. Aqui em cima, só o mínimo e o que não depende de mais nada.
const { criarCofre } = require('./cofre.cjs')
const { criarAtualizador, PRIMEIRA_CONFERENCIA_MS, INTERVALO_CONFERENCIA_MS } = require('./adaptadores/atualizador.cjs')
const { criarSocorro } = require('./adaptadores/socorro-inicio.cjs')
// Endereço do servidor do Atlas: vem do config.json gravado na hora de empacotar (scripts/gerar-config-app.mjs).
// ATLAS_API_URL (ambiente) continua valendo no desenvolvimento. Sem nenhum dos dois, licença e kit negam (falha fechada).
// Contra pirataria (04/12/2026): no Atlas INSTALADO as variáveis de ambiente não trocam o servidor nem apontam um kit do disco
// (servidor-endereco.cjs). Quem lê process.env.ATLAS_API_URL daqui para baixo já recebe o endereço certo, ou nenhum.
let chaveServidor = null // chave pública do servidor (confere a assinatura do "licença em dia"); só a gravada no pacote
{
  let configDoApp = null
  try { configDoApp = require('./config.json') } catch { /* sem config */ }
  // Se este arquivo faltar numa versão quebrada, o Atlas ainda abre (o socorro logo abaixo busca a correção): vale só o config.
  let destino = { api: configDoApp && typeof configDoApp.api === 'string' && /^https:\/\//.test(configDoApp.api) ? configDoApp.api : null, kitLocal: null }
  try { const regra = require('./adaptadores/servidor-endereco.cjs'); const onde = { empacotado: app.isPackaged, ambiente: process.env, config: configDoApp }; destino = regra.enderecoDoServidor(onde); chaveServidor = regra.chaveDoServidor(onde) } catch { /* fica o config; sem chave, no instalado a licença nega */ }
  if (destino.api) process.env.ATLAS_API_URL = destino.api; else delete process.env.ATLAS_API_URL
  if (destino.kitLocal) process.env.ATLAS_KIT_PLUGIN = destino.kitLocal; else delete process.env.ATLAS_KIT_PLUGIN
}
const cofre = criarCofre()
// Atualização automática (atualizador.cjs): Atlas instalado no Windows ou no Mac. Confere 10 s depois de abrir e a cada 2 min;
// baixa em silêncio e instala quando o Atlas fecha (decisão do Luiz, 22/11/2026).
const atualizaAqui = app.isPackaged && (process.platform === 'win32' || process.platform === 'darwin')
const atualizador = criarAtualizador({
  versaoAtual: app.getVersion(), cofre, api: process.env.ATLAS_API_URL,
  // Impressão digital: o id da máquina nunca sai em claro, só o SHA-256 (idDaMaquina fica lá embaixo; é function, já existe aqui).
  hashComputador: async () => crypto.createHash('sha256').update(`atlas:${idDaMaquina()}`).digest('hex'),
  pasta: path.join(app.getPath('userData'), 'atualizacao'),
  executar: (cmd, args) => spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref(),
  // Mac (M48): a versão do Mac é um .zip do Atlas.app; ao fechar, um processo à parte troca o app (plataforma.cjs).
  sistema: process.platform === 'darwin' ? 'mac' : 'windows',
  trocarApp: (zip, o) => require('./plataforma.cjs').trocarAppMac(zip, o),
})
const socorro = criarSocorro({ atualizador, sair: () => app.quit(), avisar: (titulo, detalhe) => dialog.showErrorBox(titulo, detalhe) })
const erroAoAbrir = (e) => { void socorro.falhou(e) }
if (atualizaAqui) {
  process.on('uncaughtException', erroAoAbrir)
  const conferir = () => { void atualizador.verificarEBaixar().catch(() => {}) }
  setTimeout(conferir, PRIMEIRA_CONFERENCIA_MS)
  setInterval(conferir, INTERVALO_CONFERENCIA_MS).unref()
  app.on('before-quit', () => { atualizador.instalarAoSair() })
}

const { criarObras } = require('./adaptadores/obras.cjs')
const { criarArquivos } = require('./adaptadores/arquivos.cjs')
const { criarClaude } = require('./adaptadores/claude.cjs')
const { criarModo } = require('./adaptadores/modo.cjs')
const { criarConstrucao } = require('./adaptadores/construcao.cjs')
const { criarPainel, perguntaAberta, kitDirDoApp } = require('./adaptadores/painel.cjs')
const { criarRetomar } = require('./adaptadores/retomar.cjs')
const { criarDisparo } = require('./adaptadores/projeto-comum.cjs')
const { criarEstilo } = require('./adaptadores/estilo.cjs')
const { criarPrototipo } = require('./adaptadores/prototipo.cjs')
const { criarLinkCelular } = require('./adaptadores/link-celular.cjs')
const { criarModelo } = require('./adaptadores/modelo.cjs')
const { criarBatismo } = require('./adaptadores/batismo.cjs')
const { criarConsulta } = require('./adaptadores/consulta.cjs')
const { criarNomes } = require('./adaptadores/nomes.cjs')
const { criarPosObra } = require('./adaptadores/posobra.cjs')
const { criarLicenca } = require('./adaptadores/licenca.cjs')
const { criarCota } = require('./adaptadores/cota.cjs')
const { criarOcorrencias } = require('./adaptadores/ocorrencias.cjs')
const { criarNavegador, urlPermitida } = require('./adaptadores/navegador.cjs')
const { criarCelular } = require('./adaptadores/celular.cjs')
const { criarImportar } = require('./adaptadores/importar.cjs')
const { criarAjuda, criarCasos } = require('./adaptadores/ajuda.cjs')
const { criarPublicar } = require('./adaptadores/publicar.cjs')
const { criarKit } = require('./adaptadores/kit.cjs')
const { criarVigia } = require('./adaptadores/vigia.cjs')
const { criarContasCli, rodarProcesso, comandoGh } = require('./adaptadores/contas-cli.cjs')
const { criarTravasAcoes, SITE_DA_TRAVA } = require('./adaptadores/travas-acoes.cjs')
const { criarPlanilhaObra } = require('./adaptadores/planilha-obra.cjs')
const { criarTampa } = require('./adaptadores/tampa.cjs')
const { envMinimo } = require('./seguro.cjs')
const { criarServidor } = require('./adaptadores/servidor.cjs')
const { tokenDoLink, comToken } = require('./link-instalacao.cjs')
const { abrirExterno } = require('./seguro.cjs')
const { HOSTS_PAGAMENTO } = require('./seguro-puro.cjs')


const argv = process.argv.slice(1)
// O que a tela enxerga dos argumentos: o código do link (atlas://ativar?t=... ou --token=) vira sempre `--token=<código>`.
let argvTela = comToken(argv, tokenDoLink(argv))
let bloqueio = null
let janelaPrincipal = null

// Adaptadores reais (um por porta do front). Pendentes: ver app/PENDENTE-ENTREGAR.md.
const obras = criarObras({ shell, pararLinha: (pasta) => construcao.linha.parar(pasta) }) // construcao existe quando alguém excluir
const arquivos = criarArquivos({ raiz: obras.raiz(), dialog, janela: () => janelaPrincipal })
// Ao terminar o login do Claude Code (o cliente clicou em Autorizar no navegador), traz o Atlas de volta para a frente.
// Ao conectar (ou trocar de conta do Claude, 03/12/2026): traz o Atlas para a frente e confere logo as obras paradas por cota
// (a conta nova pode ter cota; o vigia da cota faz o teste barato e só religa se o Claude responder).
const claude = criarClaude({ shell, aoConectar: () => { const j = janelaPrincipal; if (j && !j.isDestroyed()) { if (j.isMinimized()) j.restore(); j.show(); j.focus() } setTimeout(() => { cota.vigiar().catch(() => {}) }, 5_000).unref(); setTimeout(() => { void vigia.rodada().catch(() => {}) }, 3_000).unref() /* Luiz, 11/12/2026: a obra que parou porque o Claude saiu da conta volta na hora */ } })
// Plano do Claude (pro|max) visto por último: a construção da obra só usa o Opus no Max (economia de tokens, 24/11/2026).
// Opções do Claude instalado (lidas do --help uma vez, sem token): só liga --tools/--exclude-dynamic… se ele conhecer.
const recursosClaude = require('./adaptadores/recursos-claude.cjs').criarRecursosClaude()
setTimeout(() => { void recursosClaude.carregar() }, 3_000).unref?.()
let planoClaude = null
const estadoClaude = async () => { const e = await claude.estado(); if (e && (e.plano === 'pro' || e.plano === 'max')) planoClaude = e.plano; return e }
const modos = criarModo({ raiz: obras.raiz() })
// Kit por obra (PonteKit): plugin numa pasta temporária do app (fora da obra e do repositório), descartado ao fechar. Sem API configurada, vale ATLAS_KIT_PLUGIN.
const kit = criarKit({ dadosApp: app.getPath('userData'), cofre, hashComputador: async () => hash(), licencaEmDia: app.isPackaged ? async () => licenca.verificar() : null })
// Modelo do Claude: fixo (Opus 5.5; na construção, Sonnet no plano Pro). O cliente não escolhe (Luiz, 02/12/2026).
const modelo = criarModelo()
// Contas ligadas a este computador (tela C1): gh, Vercel e Supabase. A chave do Supabase fica só no cofre e chega à linha pelo ambiente.
const contasCli = criarContasCli({ dadosApp: app.getPath('userData'), cofre, env: envMinimo(), apiSupabase: (m, c, corpo, token) => require('./adaptadores/no-ar-rede.cjs').pedirApiSupabase(m, c, corpo, token), apiFly: (m, c, token) => require('./adaptadores/no-ar-rede.cjs').pedirApiFly(m, c, token), cartaoFly: (token) => require('./adaptadores/no-ar-rede.cjs').cartaoFly(token), apiVercel: (m, c, token) => require('./adaptadores/no-ar-rede.cjs').pedirApiVercel(m, c, token) })
// A chave do Supabase só pode ser lida do cofre DEPOIS do "ready": no Windows o safeStorage (DPAPI) não está disponível antes e a
// leitura falhava em silêncio. Com isso, depois de fechar e abrir o Atlas a linha rodava sem a chave e dizia "o Supabase saiu
// deste computador", embora a tela das contas mostrasse "Ligado" (Guilherme, 27/11/2026).
app.whenReady().then(() => contasCli.recarregar())
const { criarDiario } = require('./adaptadores/diario.cjs')
const { criarObjetivo } = require('./adaptadores/objetivo.cjs')
const diario = criarDiario() // M41: diário da obra (.atlas/diario.jsonl), escrito pela linha e pelo vigia
/** Marco do Colocar no ar no diário da obra (vai ao servidor e ao celular pelo canal das travas). Nunca derruba a publicação. */
const anotarEntrega = (pasta, tipo, texto) => { try { diario.registrar(require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta)), { tipo, texto }) } catch { /* sem diário */ } }
const { criarAvisoCelular, textoDoAviso } = require('./adaptadores/aviso-celular.cjs')
// M41: aviso no celular do dono (a cota voltou, a obra parou, a obra ficou pronta). Nunca trava a obra.
// M31 (Task 7): o idioma da licença (gravado no cofre na ativação). Quem comprou em inglês recebe em inglês tudo o que o Claude
// escreve. A linha de produção liga sem esperar, então lê o último valor guardado (relido a cada pedido ao Claude e a cada minuto).
let idiomaDoDono = 'pt'
const lerIdiomaDoDono = async () => {
  try { idiomaDoDono = JSON.parse((await cofre.ler(require('./adaptadores/licenca.cjs').CHAVE_COFRE)) || 'null')?.idioma === 'en' ? 'en' : 'pt' } catch { /* fica o último */ }
  return idiomaDoDono
}
void lerIdiomaDoDono()
setInterval(() => { void lerIdiomaDoDono() }, 60_000).unref()
const avisoCelular = criarAvisoCelular({ cofre, hashComputador: async () => hash() })
const nomeDaObra = (pasta) => String(pasta || '').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toLocaleUpperCase('pt-BR'))
// M31: o motivo vai traduzido antes de entrar na frase (a frase inteira é traduzida de novo em avisar).
const avisarNoComputador = require('./adaptadores/aviso-celular.cjs').criarAvisoDaObra({
  Notification, traduzir: (titulo, texto) => avisoCelular.noIdioma(titulo, texto),
  abrir: (o) => { if (!janelaPrincipal || janelaPrincipal.isDestroyed()) return; if (janelaPrincipal.isMinimized()) janelaPrincipal.restore(); janelaPrincipal.show(); janelaPrincipal.focus(); janelaPrincipal.webContents.send('atlas:abrirObra', o) },
})
const avisarNoCelular = (tipo, pasta, motivo) => { void avisoCelular.noIdioma('', motivo || '').then((m) => { const t = textoDoAviso(tipo, nomeDaObra(pasta), m.texto); return avisoCelular.avisar(t.titulo, t.texto) }) }
// M51: fila das obras (o cliente escolhe fila, ao mesmo tempo ou esta primeiro; fila-obras.cjs).
const filaObras = require('./adaptadores/fila-obras.cjs').criarFila({ raiz: obras.raiz() })
// Fim de turno avisa o vigia na hora (02/12/2026, performance): a próxima etapa começa em segundos, não na volta de 1 minuto.
let aoFimDaLinha = () => {}
// E-mail do dono (licença): contato da página de privacidade do sistema (LGPD). Relido a cada uso; vale o último que respondeu.
let emailDoDonoCache = null
const contatoDoDono = () => { try { licenca.email().then((e) => { if (e) emailDoDonoCache = e }, () => {}) } catch { /* ainda abrindo */ } return emailDoDonoCache }
// M96: a vez da obra. Com a nuvem do GitHub ligada (Conta), o computador só trabalha numa obra quando está com a vez dela;
// a nuvem devolve no fim do passo. Nuvem desligada (o padrão): nada muda.
const { criarVez, repoDaPasta, criarChamada } = require('./adaptadores/vez.cjs')
// O jeito de trabalhar do dono (tela 1: "Computador ou nuvem" / "Só com o computador ligado") e a chave do Claude no cofre.
const { situacaoDaLigacao } = require('./adaptadores/nuvem.cjs')
const nuvemCfg = require('./adaptadores/nuvem.cjs').criarNuvem({
  dados: path.join(app.getPath('userData'), 'nuvem'), cofre,
  rodarClaude: (args, o) => require('./seguro.cjs').executarClaude(args, o),
  // 08/12/2026: o `claude setup-token` só mostra a chave num terminal de verdade: roda num terminal invisível (node-pty).
  rodarClaudeNoTerminal: (args, o) => require('./seguro.cjs').executarClaudeNoTerminal(args, o),
  rodarGh: (args, o) => rodarProcesso(comandoGh(envMinimo()), args, { env: envMinimo(), entrada: o && o.entrada !== undefined ? o.entrada : null, timeoutMs: 30_000 }),
  chamar: criarChamada({ cofre, hashComputador: async () => hash() }),
})
const nuvemLigada = () => nuvemCfg.config().ligada
const dirDaObraVez = (pasta) => require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta))
// O estado da obra (roteiro, modo, pedidos de mudança) viaja pelo ramo atlas-estado do GitHub do cliente, com o mesmo git isolado da linha.
const estadoDaObra = (() => {
  const { criarEstadoDaObra, rodarGitCom } = require('./adaptadores/estado-obra.cjs')
  const { envGitIsolado, caminhoGh } = require('./adaptadores/construcao.cjs')
  let env = null
  const rodar = (args, o) => { env ??= envMinimo({ ...envGitIsolado(path.join(app.getPath('userData'), 'git-isolado'), caminhoGh()) }); return rodarGitCom(env)(args, o) }
  return criarEstadoDaObra({ rodarGit: rodar })
})()
const contaGithubDa = (pasta) => { try { return require('./adaptadores/vez.cjs').contaDoRepo(repoDaPasta(dirDaObraVez(pasta))) } catch { return null } }
const vezDaObra = criarVez({ cofre, hashComputador: async () => hash(), ligada: nuvemLigada, estado: estadoDaObra, dirDe: dirDaObraVez, repoDe: (pasta) => { try { return repoDaPasta(dirDaObraVez(pasta)) } catch { return null } } })
const construcao = criarConstrucao({ vez: vezDaObra, contatoDoDono, aoFim: (pasta, motivo) => aoFimDaLinha(pasta, motivo), idioma: () => idiomaDoDono, autorDosCommits: (dir) => require('./adaptadores/autor-git.cjs').garantirAutor(dir, require('./adaptadores/construcao.cjs').caminhoGh()), fila: filaObras, pausarObra: (pasta) => painel.pausar(pasta), recursos: recursosClaude, diario, aoAviso: (tipo, pasta) => avisarNoCelular(tipo, pasta), envContas: () => contasCli.envDaLinha(process.env.PATH || process.env.Path || ''), modelo: () => modelo.argsDaLinha(planoClaude), raiz: obras.raiz(), modos, claudeEstado: estadoClaude, pluginDir: (pasta) => kit.diretorio(pasta) || process.env.ATLAS_KIT_PLUGIN || null, comandosDoKit: (pasta) => kit.comandos(pasta), exigirPlugin: true, dadosApp: app.getPath('userData') }) // userData: o MESMO da cota (registro de parada por cota fora da obra)
// Vigia (24/11/2026): linha que parou sem avançar é religada sozinha (2, 5 e 15 min, com o kit garantido) e, se não der, o painel avisa.
const { criarDiagnostico } = require('./adaptadores/diagnostico.cjs')
// M41 (O4): as 10 conferências quando o vigia desiste (internet, Claude, cota, contas, pasta, instruções, disco, trabalho da etapa).
const diagnostico = criarDiagnostico({ raiz: obras.raiz(), internet: async () => net.isOnline(), claudeEstado: estadoClaude, contas: contasCli, kitDiretorio: (pasta) => kit.diretorio(pasta),
  espacoLivre: (dir) => { const s = require('node:fs').statfsSync(dir); return s.bavail * s.bsize } })
const vigia = criarVigia({ diario, devolver: (p) => posobra.recuperar(String(p), { sozinho: true }), conferencia: { pendente: (p) => posobra.conferenciaPendente(String(p)), fazer: async (p) => { await garantirObra(String(p)); return posobra.conferir(String(p)) } }, correcoes: { pendente: (p) => !forcaTotal.aberta(String(p)) && posobra.temFila(String(p)), aplicar: async (p) => { await garantirObra(String(p)); return posobra.aplicarFila(String(p)) } }, diagnosticar: (pasta) => diagnostico.diagnosticar(pasta), preCondicoes: (pasta) => diagnostico.podeTrabalhar(pasta), raiz: obras.raiz(), construcao, garantirKit: (pasta) => garantirObra(String(pasta)), listar: () => obras.listar(),
  fila: filaObras, comecarDaFila: async (pasta) => { await garantirObra(String(pasta)); await painel.continuar(String(pasta)) },
  // Desistiu de religar sozinho: avisa NA HORA, mesmo com o Atlas minimizado (o painel também mostra o alerta com o motivo).
  aoPrecisar: (pasta, motivo, fala) => { avisarNoCelular('parou', pasta, motivo); void avisarNoComputador({ pasta, nome: nomeDaObra(pasta) }, motivo, fala) } })
const { criarCronograma } = require('./adaptadores/cronograma.cjs')
const { permissaoDoApp, permissaoDoSite } = require('./permissoes.cjs')
const areaCopia = require('./area-copia.cjs')
/** Recortar, copiar e colar com o botão direito (na janela do Atlas e nos sites abertos dentro dele). */
function menuDoBotaoDireito(wc) { wc.on('context-menu', (_e, p) => { const itens = areaCopia.itensDoMenu(p, idiomaDoDono); if (itens.length) Menu.buildFromTemplate(itens).popup() }) }
const painel = criarPainel({ chaveSupabase: async () => contasCli.chaveSupabase() || null, fila: filaObras, vigia, diario, cronograma: criarCronograma(), plano: () => planoClaude, raiz: obras.raiz(), modos, construcao, shell, kitDir: process.env.ATLAS_KIT_DIR || kitDirDoApp({ empacotado: app.isPackaged, recursos: process.resourcesPath }) })
// Cota (F10): detecta o limite do Claude e a renovação (teste barato) e retoma sozinha; o Retomar usa o mesmo adaptador.
const cota = criarCota({ recursos: recursosClaude, raiz: obras.raiz(), construcao, painel, claudeEstado: estadoClaude, dadosApp: app.getPath('userData'), garantirKit: (pasta) => garantirObra(String(pasta)) })
// Ocorrências (F11): livro do kit da obra (docs\ocorrencias.json). A chave colada vai SÓ ao cofre (DPAPI). Canais de aviso: pendência (ver ocorrencias.cjs).
// Parada de chave de pagamento (10/12/2026): o Atlas põe a chave na Vercel DO CLIENTE e liga o aviso no gateway dele (receita-ocorrencia.cjs).
const ocorrencias = criarOcorrencias({ raiz: obras.raiz(), cofre, receitas: {
  porNaVercel: async (pasta, nome, valor) => {
    const r = await contasCli.rodarFerramentaTentando('vercel', ['env', 'add', nome, 'production', '--force'], { cwd: dirDaObraVez(pasta), entrada: valor, timeoutMs: 60_000 })
    if (r.codigo !== 0) throw new Error('vercel-variaveis')
  },
  site: (pasta) => {
    const ofs = require('./adaptadores/obra-fs.cjs')
    let j = null
    try { j = ofs.lerJson(require('./seguro.cjs').caminhoSeguro(obras.raiz(), String(pasta), '.atlas', 'no-ar.json')) } catch { j = null }
    return j && typeof j.endereco === 'string' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(j.endereco) ? j.endereco : null
  },
  apiPagamento: (...a) => require('./adaptadores/no-ar-rede.cjs').pedirApiPagamento(...a),
  chaveDeContas: () => cofre.ler(require('./adaptadores/pagamento-obra.cjs').CHAVE_PAGAMENTO),
} })
// Celular (F04b): endereço do app do Claude + preferências guardadas; a CONEXÃO (Remote Control) é pendência e não é fingida (celular.cjs).
const celular = criarCelular({ dados: require('node:path').join(app.getPath('userData'), 'celular') })
// Importar (F06c): o .zip de outra IA é NÃO CONFIÁVEL; descompacta com todas as defesas (ver adaptadores/importar.cjs).
const importar = criarImportar({ raiz: obras.raiz(), dialog, janela: () => janelaPrincipal })
// "Já tenho um sistema" (29/11/2026): traz um sistema feito fora do Atlas (cópia em Atlas\Obras; o original não muda). Ver sistema-existente.cjs.
const sistemaExistente = require('./adaptadores/sistema-existente.cjs').criarSistemaExistente({ raiz: obras.raiz(), dialog, janela: () => janelaPrincipal, gh: require('./adaptadores/construcao.cjs').caminhoGh() })
const retomar = criarRetomar({ contaGithub: contaGithubDa, raiz: obras.raiz(), painel, cota, construcao, fila: filaObras, planoDaNuvem: (pasta) => estadoDaObra.planoRemoto(dirDaObraVez(pasta)), naNuvemAgora: async (pasta) => { const v = await vezDaObra.ver(pasta); return !!(v && v.com === 'nuvem') } })
// Bloco "criação de projeto": o Claude destes passos é só leitor (projeto-comum.cjs); o git isolado é o mesmo da construção.
const disparo = criarDisparo({ idioma: lerIdiomaDoDono, recursos: recursosClaude, modelo: () => modelo.args(), raiz: obras.raiz(), dadosApp: require('node:path').join(app.getPath('userData'), 'git-isolado'), claudeEstado: estadoClaude })
// Economia (24/11/2026): estilo, nomes e Ajuda são pedidos curtos; usam o Opus só no plano Max (no Pro, Sonnet). O protótipo segue o escolhido.
const disparoLeve = criarDisparo({ idioma: lerIdiomaDoDono, recursos: recursosClaude, modelo: () => modelo.argsDaLinha(planoClaude), raiz: obras.raiz(), dadosApp: require('node:path').join(app.getPath('userData'), 'git-isolado'), claudeEstado: estadoClaude })
// Roteiro da ideia (caminho novo, 23/11/2026): conferência rápida a cada pausa, sempre com o modelo mais rápido (não o da obra).
// Começar por uma planilha (X1–X3): raio-X aqui no computador; "o que entendi" pelo Claude lendo planilha/raio-x.md da obra.
const planilhaObra = criarPlanilhaObra({ raiz: obras.raiz(), disparo: disparoLeve, politica: { registrar: async (pasta, onde, texto) => { const s = await politica.registrar(pasta, onde, texto); if (s === 'embargada' || s === 'recusada') embargar(pasta); return s } } })
const ideia = require('./adaptadores/ideia.cjs').criarIdeia({ disparo: criarDisparo({ idioma: lerIdiomaDoDono, recursos: recursosClaude, modelo: () => ['--model', 'claude-haiku-5-5'], raiz: obras.raiz(), dadosApp: require('node:path').join(app.getPath('userData'), 'git-isolado'), claudeEstado: () => claude.estado() }) })
// Testar a ideia (TI1, 28/11/2026): agentes de IA olham o protótipo, no Claude do cliente (modelo rápido, sem pasta: não lê arquivo).
const testarIdeia = require('./adaptadores/testar-ideia.cjs').criarTestarIdeia({
  raiz: obras.raiz(),
  disparo: criarDisparo({ idioma: lerIdiomaDoDono, recursos: recursosClaude, modelo: () => ['--model', 'claude-haiku-5-5'], raiz: obras.raiz(), dadosApp: require('node:path').join(app.getPath('userData'), 'git-isolado'), claudeEstado: () => claude.estado() }),
  avisar: (n) => { if (janelaPrincipal && !janelaPrincipal.isDestroyed()) janelaPrincipal.webContents.send('atlas:testar:mudou', Number(n)) },
  // Aviso no celular (28/11/2026): o teste roda uns 25 minutos; o dono fica sabendo quando terminar.
  aoPronto: (pasta, _n, rel) => { const g = rel && rel.geral; void avisoCelular.noIdioma('O teste da ideia ficou pronto', g ? `${g.pctUsaria}% dos agentes de IA usariam.` : '').then((t) => avisoCelular.avisar(t.titulo, `${String(nomeDaObra(pasta)).slice(0, 60)}: ${t.texto ? `${t.texto} ` : ''}${t.idioma === 'en' ? 'Tap to see the report.' : 'Toque para ver o relatório.'}`)) },
})
const estilo = criarEstilo({ raiz: obras.raiz(), disparo: disparoLeve })
// Logomarca do cliente nas telas (14/12/2026): reduzida para no máximo 160 px de altura (o documento do protótipo fica leve).
// Imagem que o Electron não abre: segue a original (o protótipo só a usa se couber).
const reduzirLogo = (dados) => {
  try {
    const img = require('electron').nativeImage.createFromBuffer(dados)
    if (img.isEmpty()) return null
    const { height } = img.getSize()
    return { dados: (height > 160 ? img.resize({ height: 160, quality: 'best' }) : img).toPNG(), tipo: 'png' }
  } catch { return null }
}
// Grupo B, parte 2 (Luiz, 18/12/2026): peças prontas ligadas — a caixa de peças da obra acelera os lotes depois do 1º.
const marcaTeste = require('./adaptadores/teste-gratis.cjs').criarMarcaTeste({ arquivo: require('node:path').join(app.getPath('userData'), 'teste-gratis.json') })
const prototipo = criarPrototipo({ raiz: obras.raiz(), disparo, pecas: true, plano: () => planoClaude, testeGratis: () => marcaTeste.agora(), reduzirImagem: reduzirLogo, comentariosDoLink: (pasta) => linkCelular.comentarios(String(pasta)), aoTelasProntas: (pasta, n) => avisarNoCelular('telas', pasta, String(n)), arquivoRitmo: require('node:path').join(app.getPath('userData'), 'ritmo-prototipo.json') })
// Protótipo que parou no meio (sem internet, computador desligado; pedido do Luiz, 23/11/2026): ao abrir o Atlas e a cada 2 min,
// continua sozinho de onde parou (as telas prontas ficam salvas). Ainda sem internet: tenta de novo na próxima volta.
const retomarPrototipos = () => { void prototipo.retomarPendentes().catch(() => {}) }
setTimeout(retomarPrototipos, 20_000).unref?.()
setInterval(retomarPrototipos, 2 * 60_000).unref?.()
const batismo = criarBatismo({ raiz: obras.raiz(), disparo: disparoLeve })
// Luiz (18/12/2026): consultar uma etapa já feita (ideia, visual, nome) sem refazer nada.
const consulta = criarConsulta({ raiz: obras.raiz() })
const nomes = criarNomes()
// Pós-obra: roda pela MESMA linha da obra (construcao.linha) e só com licença em dia, conferida AQUI no processo principal (token do cofre).
// O endereço da API vem de ATLAS_API_URL (https); sem ele a licença nega (fail-closed) e o pós-obra não executa.
// Proteção 3 (04/12/2026): um número sorteado a cada abertura, só na memória. Vai junto nas conferências de licença para o
// servidor perceber a mesma licença aberta em dois lugares ao mesmo tempo. Não identifica a pessoa nem o computador.
const sessaoAtlas = crypto.randomBytes(8).toString('hex')
const licenca = criarLicenca({ cofre, hashComputador: async () => hash(), chave: chaveServidor, exigirAssinatura: app.isPackaged, sessao: sessaoAtlas })
// Licença conferida enquanto a obra roda (04/12/2026): bloqueio no admin ou computador desligado em Minha conta param a obra
// em andamento, não só a próxima. A cada 20 minutos; depois de uma negada, confere de novo em 2 minutos antes de parar.
const LICENCA_NA_OBRA_MS = 20 * 60_000
const vigiaLicenca = require('./adaptadores/vigia-licenca.cjs').criarVigiaLicenca({ licenca, construcao,
  anotar: (pasta, texto) => { try { diario.registrar(require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta)), { tipo: 'parada', texto }) } catch { /* sem diário */ } } })
const conferirLicencaNaObra = () => { void vigiaLicenca.conferir().then((r) => { if (r === 'conferir-de-novo') setTimeout(conferirLicencaNaObra, 2 * 60_000).unref?.() }, () => {}) }
setInterval(conferirLicencaNaObra, LICENCA_NA_OBRA_MS).unref?.()
void contatoDoDono() // já deixa o e-mail do dono à mão para a primeira obra
// Teste grátis repetido (04/12/2026): outros sinais do aparelho, embaralhados, lidos uma vez por abertura e só usados na ativação.
let sinaisLidos = null
const sinaisDoAparelho = () => (sinaisLidos ??= require('./adaptadores/sinais-aparelho.cjs').lerSinais({ rodar: (cmd, args, o) => rodarProcesso(cmd, args, { env: envMinimo(), timeoutMs: (o && o.timeoutMs) || 12_000 }) }))
const servidor = criarServidor({ sessao: sessaoAtlas, sinais: () => sinaisDoAparelho() })
const appPronto = require('./adaptadores/app-pronto.cjs').criarAppPronto({ raiz: obras.raiz(), obras, servidor, cofre, hash: () => hash() })
// M65: o Atlas não constrói outro Atlas. O servidor é a fonte da verdade do embargo (sem kit, a linha não roda).
const politica = require('./adaptadores/politica.cjs').criarPolitica({ raiz: obras.raiz(), cofre, hashComputador: async () => hash() })
// git/noAr: controles do pós-obra (cancelar, descartar, publicar agora). noAr é criado mais abaixo; só é usado depois de pronto.
const gitDaObra = (args, { cwd } = {}) => rodarProcesso('git', args, { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1' }), cwd, timeoutMs: 60_000 })
// Autor dos commits = o login do GitHub do cliente (Guilherme, 29/11/2026: a Vercel grátis bloqueava o deploy com obra@atlas-ia.app.br).
const autorGit = require('./adaptadores/autor-git.cjs')
const dirGitIsolado = require('node:path').join(app.getPath('userData'), 'git-isolado')
void autorGit.atualizarAutor(dirGitIsolado, require('./adaptadores/construcao.cjs').caminhoGh())
// "Hoje" de verdade (Luiz, 26/12/2026 09h00): as fotos das telas saem do sistema construído, com os registros de exemplo.
const telasDeHoje = (() => {
  const kitDir = process.env.ATLAS_KIT_DIR || kitDirDoApp({ empacotado: app.isPackaged, recursos: process.resourcesPath })
  return require('./adaptadores/telas-de-hoje.cjs').criarTelasDeHoje({ raiz: obras.raiz(), git: gitDaObra, rodarBuild: require('./adaptadores/versao-de-teste.cjs').rodarBuildPadrao, servirPasta: (d) => require(require('node:path').join(kitDir, 'hooks', 'ao-vivo.cjs')).servirPasta(d) })
})()
// Serviços de fora (Luiz, 26/12/2026 20h21): perceber, avisar, guardar a chave no Supabase da própria obra e testar.
const servicosFora = (() => {
  const s = require('./adaptadores/servicos.cjs'); const rede = require('./adaptadores/no-ar-rede.cjs'); const fsObra = require('./adaptadores/obra-fs.cjs')
  const refDe = (pasta) => { try { const j = fsObra.lerJson(require('./seguro.cjs').caminhoSeguro(obras.raiz(), String(pasta), '.atlas', 'no-ar.json')); return j && typeof j.ref === 'string' ? j.ref : null } catch { return null } }
  return s.criarServicos({ raiz: obras.raiz(), cofre, refDe, token: async () => contasCli.chaveSupabase() || (await cofre.ler(require('./adaptadores/contas-cli.cjs').CHAVE_SUPABASE).catch(() => null)), flyLigado: () => contasCli.flyLigado(), apiSupabase: (m, c, corpo, token) => rede.pedirApiSupabase(m, c, corpo, token), testar: (id, chave) => s.testarChave(id, chave, rede.pedir) })
})()
const posobra = criarPosObra({ servicos: servicosFora, abrirSistema: require('./adaptadores/abrir-sistema.cjs').criarAbrirSistema({ raiz: obras.raiz(), configurar: async (dir) => { const v = require('./adaptadores/versao-de-teste.cjs'); return (await v.ambienteDeTeste(dir, { token: async () => contasCli.chaveSupabase() || null, lerConfiguracao: v.configuracaoDoKit(process.env.ATLAS_KIT_DIR || kitDirDoApp({ empacotado: app.isPackaged, recursos: process.resourcesPath })) })).env }, capturar: (o) => require('./adaptadores/print-sistema.cjs').capturarTela(o) }), raiz: obras.raiz(), prototipo, navegador: require('./adaptadores/print-sistema.cjs'), telasDeHoje, git: gitDaObra, autor: () => autorGit.autorSalvo(dirGitIsolado), rodarBuild: require('./adaptadores/versao-de-teste.cjs').rodarBuildPadrao, noAr: { iniciar: (p, n, o) => noAr.iniciar(p, n, o), estado: (p) => noAr.estado(p) }, disparo: disparoLeve, construcao, licenca, politica: { registrar: async (pasta, onde, texto) => { const s = await politica.registrar(pasta, onde, texto); if (s === 'embargada' || s === 'recusada') embargar(pasta); return s } } })
/** Obra embargada: o kit sai do computador e a linha para (o servidor já não entrega o kit de novo). */
function embargar(pasta) { try { kit.descartar(String(pasta)) } catch { /* já sem kit */ } try { if (construcao.linha.rodando(String(pasta))) painel.pausar(String(pasta)) } catch { /* já parada */ } }
/** Antes de ligar a linha: sinais no código (camada 4) e o kit da obra (o servidor recusa obra embargada). */
async function garantirObra(pasta) {
  try { await politica.conferirCodigo(String(pasta)) } catch (e) { if (e && (e.message === 'obra-embargada' || e.message === 'uso-recusado')) embargar(pasta); throw e }
  return kit.garantir(String(pasta))
}
// Ajuda do Atlas (F17): o Claude só lê; o print é SÓ da janela do Atlas; páginas só da lista fechada. Casos não resolvidos vão à API (endpoint ainda pendente).
const ajuda = criarAjuda({
  raiz: obras.raiz(), dadosApp: app.getPath('userData'), disparo: disparoLeve, shell, dialog, janela: () => janelaPrincipal,
  // Com o site de um guia à mostra (M58), o print é do site que o cliente está vendo; senão, da janela do Atlas.
  capturar: async () => { const site = await navegador.capturar(); if (site && site.length) return site; if (!janelaPrincipal) throw new Error('sem-janela'); return (await janelaPrincipal.webContents.capturePage()).toPNG() },
  // Luiz, 25/12/2026: a Ajuda confere o servidor da obra (funções publicadas e chamadas das últimas 24 h) antes de dizer a causa.
  // A chave do Supabase fica no processo principal: a Ajuda recebe só o resumo.
  // Luiz, 26/12/2026: quais contas estão ligadas neste computador (a Ajuda não sabia que o GitHub do Igor tinha saído).
  contas: () => contasCli.situacao(),
  contaGithub: contaGithubDa,
  servidor: require('./adaptadores/servidor-da-obra.cjs').criarServidorDaObra({
    dirDe: (pasta) => require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta)),
    token: async () => contasCli.chaveSupabase() || null,
    funcoes: (ref, token) => require('./adaptadores/no-ar-rede.cjs').pedirApiSupabase('GET', `/v1/projects/${ref}/functions`, null, token),
    logs: (ref, token) => require('./adaptadores/no-ar-rede.cjs').logsDasFuncoes(ref, token),
  }),
})
const casos = criarCasos({ cofre, hashComputador: async () => hash() })
// Publicação (F13a/b): sites e consultas só de hosts oficiais; o deploy (publicarNoAr) falha honesto até haver token/fluxo (ver publicar.cjs).
const publicar = criarPublicar({ raiz: obras.raiz(), shell, cofre })
// Colocar no ar com um clique (M56): contas do cliente já ligadas (contas-cli), Claude só leitor na vistoria, correções pela linha da obra.
const { criarNoAr, textoDaParada } = require('./adaptadores/no-ar.cjs')
const { pedirApiSupabase, pedirAuthSupabase, sondarSite, lerDeForaSupabase, entrarSupabase, restDaObra, sondarDominio, pedir: pedirHttps } = require('./adaptadores/no-ar-rede.cjs')
// Resend, o carteiro (28/11/2026): 4ª conta, opcional, para o sistema mandar e-mail para qualquer pessoa.
const { criarResend } = require('./adaptadores/resend.cjs')
const resend = criarResend({
  cofre, dados: app.getPath('userData'), pedir: (o) => pedirHttps(o),
  // Domínio dos e-mails pela Vercel (U1UsarSistema, aba 3): lista e registros pela CLI da conta do cliente; .com livre pelo RDAP oficial.
  vercel: (args, o = {}) => contasCli.rodarFerramentaTentando('vercel', args, o),
  resolvedor: () => { const r = new (require('node:dns').promises.Resolver)({ timeout: 3000, tries: 1 }); r.setServers(['1.1.1.1', '8.8.8.8']); return r },
  rdapCom: (d) => require('./adaptadores/nomes.cjs').pedirStatus('rdap.verisign.com', `/com/v1/domain/${d}`, { hostsPermitidos: ['rdap.verisign.com'] }),
})
// Avisos no celular para os clientes do cliente (29/11/2026): chaves no cofre, segredos e relógio no Supabase do cliente.
const avisos = require('./adaptadores/avisos.cjs').criarAvisos({ raiz: obras.raiz(), cofre, apiSupabase: (m, c, corpo, token) => pedirApiSupabase(m, c, corpo, token), chamarFuncao: (ref, nome, corpo, token) => require('./adaptadores/no-ar-rede.cjs').chamarFuncao(ref, nome, corpo, token), emailDoDono: () => licenca.email() })
// Pagamento da obra na conta do cliente (Stripe ou Asaas, 30/11/2026): a chave no cofre; webhook e segredos no "Colocar no ar".
const pagamentoObra = require('./adaptadores/pagamento-obra.cjs').criarPagamentoObra({ raiz: obras.raiz(), cofre, apiSupabase: (m, c, corpo, token) => pedirApiSupabase(m, c, corpo, token), apiPagamento: (...a) => require('./adaptadores/no-ar-rede.cjs').pedirApiPagamento(...a), emailDoDono: () => licenca.email() })
const noAr = criarNoAr({
  avisos,
  servicos: servicosFora,
  // Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o computador desligado. Não precisa ter o clique."
  // Pode ir pela nuvem do GitHub do cliente: vai sozinho (o computador só acompanha). Obra com robô ou cobrança, nuvem desligada,
  // pausada ou sem as chaves liberadas: o computador publica, como antes, e a tela diz o motivo.
  nuvem: {
    pode: async (pasta) => {
      const dir = dirDaObraVez(pasta)
      if (!nuvemLigada()) return { ok: false, motivo: 'nuvem-desligada' }
      if (require('./adaptadores/no-ar.cjs').ondeRobo(dir)) return { ok: false, motivo: 'nuvem-robo' }
      if (require('./adaptadores/pagamento-obra.cjs').obraTemPagamento(dir)) return { ok: false, motivo: 'nuvem-cobranca' }
      return nuvemCfg.podePublicarNaNuvem(dir)
    },
    iniciar: (pasta, nome) => nuvemCfg.publicarNaNuvem(dirDaObraVez(pasta), 'colocar', nome),
    andamento: (pasta) => nuvemCfg.andamentoNaNuvem(dirDaObraVez(pasta)),
    desistir: (pasta) => nuvemCfg.desistirDaNuvem(dirDaObraVez(pasta)),
  },
  // Depois de publicar: entra no sistema no ar como o dono (conta de teste) e confere se ele chega ao painel (Guilherme, 04/12/2026).
  conferirDono: (a) => require('./adaptadores/conferir-dono.cjs').conferirDono({ ...a, capturar: (o) => require('./adaptadores/print-sistema.cjs').capturarTela(o) }),
  pagamento: pagamentoObra,
  // Cada publicação do "Colocar no ar" entra na conta da Vercel do guarda da linha (publicacoes.cjs).
  aoPublicar: async (cwd) => {
    const r = await rodarProcesso('git', ['rev-parse', 'HEAD'], { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1' }), cwd, timeoutMs: 15_000 })
    require('./adaptadores/publicacoes.cjs').registrar(app.getPath('userData'), { cwd, commit: r && r.codigo === 0 ? String(r.saida || '').trim() : null, origem: 'atlas' })
  },
  raiz: obras.raiz(), cofre,
  vercel: (args, o = {}) => contasCli.rodarFerramenta('vercel', args, o),
  // A CLI do Supabase só é usada (e só é instalada) quando a obra tem funções do servidor (supabase/functions).
  supabase: async (args, o = {}) => { await garantirFerramentas(['supabase']); return contasCli.rodarFerramenta('supabase', args, o) },
  // O robô (Fly.io, 29/11/2026): o flyctl só é baixado (versão e soma fixas) quando a obra tem robô.
  fly: async (args, o = {}) => { if (!contasCli.ferramentasProntas(['fly']) && !(await contasCli.instalarFlyctl())) throw Object.assign(new Error('ferramentas-indisponiveis'), { passo: 'robo' }); return contasCli.rodarFerramenta('fly', args, o) },
  flyLigado: () => contasCli.flyLigado(),
  // fetch da main (03/12/2026): com o gh das contas no PATH, para o git entrar no repositório privado do cliente.
  git: (args, { cwd, timeoutMs = 15_000 } = {}) => rodarProcesso('git', args, { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1', ...contasCli.envDaLinha(process.env.PATH || process.env.Path || '') }), cwd, timeoutMs }),
  apiSupabase: (metodo, caminho, corpo, token) => pedirApiSupabase(metodo, caminho, corpo, token),
  authSupabase: (ref, metodo, caminho, corpo, chave) => pedirAuthSupabase(ref, metodo, caminho, corpo, chave),
  emailDoDono: () => licenca.email(),
  emailDoSistema: () => resend.paraSupabase(),
  sondar: (url) => sondarSite(url),
  lerDeFora: (ref, chave, tabela) => lerDeForaSupabase(ref, chave, tabela),
  // Velocidade de verdade (06/12/2026): o Atlas abre o endereço publicado em tela de celular e mede (print-sistema.cjs).
  medirVelocidade: (url) => require('./adaptadores/print-sistema.cjs').medirAbertura({ url }),
  // Teste do vizinho (06/12/2026): contas de teste do Atlas tentam alcançar o dado uma da outra no banco de verdade.
  vizinho: { entrar: (ref, chave, email, senha) => entrarSupabase(ref, chave, email, senha), rest: (ref, chave, portador, metodo, tabela, filtro, corpo) => restDaObra(ref, chave, portador, metodo, tabela, filtro, corpo) },
  perguntar: (pasta, pedido) => disparoLeve.perguntar(pasta, pedido, { permitirGit: true, tipo: 'vistoria' }),
  linhaRodando: (pasta) => construcao.linha.rodando(pasta),
  puxarMain: (dir) => estadoDaObra.puxar(dir),
  ocupada: (pasta) => forcaTotal.aberta(String(pasta)),
  // Conserto sozinho (Luiz, 04/12/2026): defeito da obra na publicação não espera o cliente tocar em "Corrigir e continuar".
  corrigirSozinho: true,
  // A parada "a Vercel não publica a main sozinha" se resolve quando o Atlas publica: fecha aqui (04/12/2026).
  // O Atlas só diz "versão nova" quando conferiu que publicou a mais nova do GitHub (FIO, 02/01/2027).
  aoFicarNoAr: async (pasta, como) => {
    anotarEntrega(pasta, 'entrega', como && como.versaoCerta === false ? 'Colocar no ar terminou, com a versão que estava neste computador. Não consegui conferir no GitHub se há uma mais nova.' : 'Colocar no ar terminou: o sistema está no ar com a versão nova.')
    // A tela promete avisar no celular quando terminar (auditoria de 04/12/2026: prometia e não avisava).
    void avisoCelular.avisar('O sistema está no ar', `${nomeDaObra(String(pasta))} já abre no endereço de verdade. Abra o Atlas para ver.`)
    return ocorrencias.fecharDaPublicacao(String(pasta))
  },
  // Matheus (11/12/2026): o histórico da publicação ia só para a tela deste computador. Agora vai ao diário da obra (e dele ao
  // servidor e ao celular): começou, ficou no ar, parou. Só o código do motivo, sem segredo.
  aoComecar: async (pasta) => { anotarEntrega(pasta, 'entrega', 'Colocar no ar começou.') },
  aoParar: async (pasta, erro) => {
    anotarEntrega(pasta, 'defeito', textoDaParada(erro))
    void avisoCelular.avisar('Colocar no ar parou', `${nomeDaObra(String(pasta))} ainda não está no ar. Abra o Atlas: ele explica o motivo e o que fazer.`)
  },
  antesDeCorrigir: (pasta) => posobra.aguardarLivre(String(pasta)),
  // Conserto que entrou na fila (outra obra segurava o computador): o Atlas aplica e espera antes de publicar de novo.
  correcaoNaFila: (pasta) => posobra.temFila(String(pasta)),
  aplicarCorrecao: (pasta) => posobra.aplicarFila(String(pasta)),
  corrigir: async (pasta, achados, titulo) => { await garantirObra(String(pasta)); return posobra.executar(pasta, { tipo: 'quebrou', texto: `Antes de abrir ao público, falta corrigir: ${achados.join(' ')}` }, { entendi: 'O Atlas achou isto antes de publicar. Vou:', passos: achados, minutos: 20, ...(titulo ? { titulo } : {}) }) },
  // Regra B: registra a obra no servidor do Atlas (credencial deste computador) e recebe a chave pública da obra.
  apiAtlas: /^https:\/\//.test(process.env.ATLAS_API_URL || '') ? String(process.env.ATLAS_API_URL).replace(/\/+$/, '') : null,
  registrarObra: async (pasta) => {
    let ativ = null
    try { ativ = JSON.parse((await cofre.ler('atlas/dispositivo')) || 'null') } catch { ativ = null }
    if (!ativ || !ativ.token) return null
    const r = await servidor.postar('/obras/registrar', { email: String(ativ.email || ''), computador_hash: hash(), obra_id: String(pasta) }, { 'X-Atlas-Dispositivo': ativ.token })
    if (r.status !== 200) return null
    try { return JSON.parse(r.corpo).chave } catch { return null }
  },
})

// Domínio próprio (M57): liga na Vercel do cliente e vigia a troca no Registro.br; avisa no celular quando abre com cadeado.
const { criarDominio } = require('./adaptadores/dominio.cjs')
const dominio = criarDominio({
  raiz: obras.raiz(),
  vercel: (args, o = {}) => contasCli.rodarFerramentaTentando('vercel', args, o),
  rdap: (caminho) => require('./adaptadores/nomes.cjs').pedirStatus('rdap.registro.br', caminho),
  resolvedor: () => { const r = new (require('node:dns').promises.Resolver)({ timeout: 3000, tries: 1 }); r.setServers(['1.1.1.1', '8.8.8.8']); return r },
  sondar: (d) => sondarDominio(d),
  avisar: (titulo, texto) => avisoCelular.avisar(titulo, texto),
})

// Lojas (M59): em nome de quem, contas criadas, chaves (só no cofre) e os testadores do Google pela página de convite do Atlas.
const { criarLojas } = require('./adaptadores/lojas.cjs')
const lojas = criarLojas({
  raiz: obras.raiz(), cofre, hashComputador: async () => hash(),
  eas: (args, o = {}) => contasCli.rodarFerramentaTentando('eas', args, o),
  pedirConstrucao: async (pasta, texto) => { await garantirObra(String(pasta)); return posobra.executar(String(pasta), { tipo: 'mudar', texto }, { entendi: 'Você quer o sistema nas lojas de aplicativos. Vou:', passos: ['Montar a versão de app com as mesmas telas', 'Preparar ícone, textos e a política de privacidade', 'Testar antes de mandar às lojas'], minutos: 60 }) },
  linhaRodando: (pasta) => construcao.linha.rodando(String(pasta)),
  // Telas embutidas (06/12/2026): o jeito novo das lojas fica DESLIGADO até a validação com um app de verdade (PLAN M95, item 13).
  telasEmbutidas: () => process.env.ATLAS_LOJAS_TELAS_EMBUTIDAS === '1',
  avisar: (titulo, texto) => avisoCelular.avisar(titulo, texto),
})

// Lançamento (M60): opcional, começa de dentro da obra no ar; só guarda as escolhas (gateway do cliente), nunca chave.
const lancamento = require('./adaptadores/lancamento.cjs').criarLancamento({
  raiz: obras.raiz(),
  // M64: uso interno que vira venda: a obra de adaptação vai para a linha da obra.
  pedirConstrucao: async (pasta, texto) => { await garantirObra(String(pasta)); return posobra.executar(String(pasta), { tipo: 'mudar', texto }, { entendi: 'Você quer vender o sistema a outras empresas. Antes, vou adaptar:', passos: ['Separar os dados de cada empresa', 'Cadastro sozinho, planos e limites', 'Termos e privacidade (LGPD)'], minutos: 120 }) },
})
// Página de vendas (M61): protótipo com marcações (Claude só leitor); a chave do gateway vai direto à Vercel do cliente.
const paginaVendas = require('./adaptadores/pagina-vendas.cjs').criarPaginaVendas({
  raiz: obras.raiz(), cofre,
  // A conta de pagamento que o dono já ligou em "Contas": se servir (mesmo gateway e modo), o lançamento não pede a chave de novo.
  chaveDeContas: () => cofre.ler(require('./adaptadores/pagamento-obra.cjs').CHAVE_PAGAMENTO),
  // Cobrança pronta por código (06/12/2026): DESLIGADA até uma compra de teste de verdade num gateway (PLAN M95, item 14).
  cobrancaPronta: () => process.env.ATLAS_VENDA_COBRANCA_PRONTA === '1',
  apiPagamento: (...a) => require('./adaptadores/no-ar-rede.cjs').pedirApiPagamento(...a), emailDoDono: () => licenca.email(),
  perguntar: (pasta, pedido) => disparoLeve.perguntar(String(pasta), pedido),
  vercel: (args, o = {}) => contasCli.rodarFerramentaTentando('vercel', args, o),
  pedirConstrucao: async (pasta, texto) => { await garantirObra(String(pasta)); return posobra.executar(String(pasta), { tipo: 'mudar', texto }, { entendi: 'Você aprovou a página de vendas. Vou:', passos: ['Construir a página aprovada com o visual do app', 'Ligar a cobrança na sua conta, em modo de teste', 'Fazer uma compra de teste de ponta a ponta'], minutos: 90 }) },
  linhaRodando: (pasta) => construcao.linha.rodando(String(pasta)),
  // Compra de teste: SÓ o endereço do próprio site (vercel.app, conferido no adaptador), com o código do Atlas no cabeçalho.
  testar: async (url, token) => {
    if (!/^https:\/\/[a-z0-9-]+\.vercel\.app\/api\/vendas\/compra-teste$/.test(url)) throw new Error('endereco-invalido')
    const r = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180_000), headers: { 'x-atlas-teste': token, 'Content-Type': 'application/json' }, body: '{}' })
    if (r.status === 404) return { ok: false, naoPronto: true }
    let d = null
    try { d = await r.json() } catch { d = null }
    return { ok: !!(r.ok && d && d.ok === true), etapas: d && Array.isArray(d.etapas) ? d.etapas.map(String) : [], erro: d && typeof d.erro === 'string' ? d.erro : (r.ok ? undefined : `resposta ${r.status}`) }
  },
  // Números do painel do dono (M62): SÓ o endereço do próprio site, com o código do Atlas no cabeçalho.
  resumo: async (url, token) => {
    if (!/^https:\/\/[a-z0-9-]+\.vercel\.app\/api\/vendas\/resumo$/.test(url)) throw new Error('endereco-invalido')
    const r = await fetch(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20_000), headers: typeof token === 'string' && token ? { 'x-atlas-teste': token } : {} })
    if (!r.ok) return null
    return r.json()
  },
})

if (!app.requestSingleInstanceLock()) app.quit()

// O cliente clicou em "Liberar o Atlas neste computador" na página do e-mail com o app já aberto: o Windows tenta abrir outro
// Atlas com atlas://ativar?t=<código>; quem recebe é este aqui. Guarda o código, avisa a tela e traz a janela para a frente.
app.setAsDefaultProtocolClient('atlas')
// Mac (M46): o link atlas:// chega por 'open-url' (no Windows vem no argv de uma segunda instância). Mesmo caminho do código.
app.on('open-url', (e, url) => {
  e.preventDefault()
  const t = tokenDoLink([String(url)])
  if (!t) return
  argvTela = comToken(argvTela, t)
  if (janelaPrincipal) { janelaPrincipal.webContents.send('atlas:link', t); if (janelaPrincipal.isMinimized()) janelaPrincipal.restore(); janelaPrincipal.focus() }
})
app.on('second-instance', (_e, argvNovo) => {
  const t = tokenDoLink(argvNovo)
  if (t) {
    argvTela = comToken(argvTela, t)
    if (janelaPrincipal) janelaPrincipal.webContents.send('atlas:link', t)
  }
  if (janelaPrincipal) { if (janelaPrincipal.isMinimized()) janelaPrincipal.restore(); janelaPrincipal.focus() }
})

function idDaMaquina() {
  if (process.platform === 'darwin') { // Mac (M46): número do hardware (IOPlatformUUID); o nome do computador muda fácil
    try { const id = require('./plataforma.cjs').idDoMac(execFileSync('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { encoding: 'utf8', timeout: 10_000 })); if (id) return id } catch { /* cai no nome */ }
    return `${os.hostname()}|${os.userInfo().username}`
  }
  try {
    const s = execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8' })
    const m = /MachineGuid\s+REG_SZ\s+(\S+)/.exec(s)
    if (m) return m[1]
  } catch { /* sem registro: cai no nome */ }
  return `${os.hostname()}|${os.userInfo().username}`
}

// Impressão digital: o id da máquina nunca sai em claro, só o SHA-256.
const hash = () => crypto.createHash('sha256').update(`atlas:${idDaMaquina()}`).digest('hex')

// Só a nossa janela (página local do app) pode falar com o processo principal.
const confiavel = (e) => janelaPrincipal !== null && e.sender === janelaPrincipal.webContents && String(e.senderFrame?.url ?? '').startsWith('file://')
const protegido = (fn) => (e, ...a) => { if (!confiavel(e)) throw new Error('remetente-nao-confiavel'); return fn(...a) }
const handle = (canal, fn) => ipcMain.handle(canal, (e, ...a) => protegido(fn)(e, ...a))

ipcMain.on('atlas:argv', (e) => { e.returnValue = argvTela })
handle('atlas:cofre:guardar', (c, v) => cofre.guardar(String(c), String(v)))
handle('atlas:cofre:ler', (c) => cofre.ler(String(c)))
handle('atlas:cofre:apagar', (c) => cofre.apagar(String(c)))
handle('atlas:hash', () => hash())
// Compra de dentro do app: abre no navegador do cliente SÓ a página de pagamento da Stripe (o endereço vem do servidor e é revalidado aqui).
// M82: app pronto vira obra nova (arquivos do servidor, com a marca do cliente).
handle('atlas:prontos:montar', (segmento, nome) => appPronto.montar(String(segmento), String(nome).slice(0, 80)))
// Só o administrador (o servidor confere): manda a pasta de uma obra para a prateleira.
handle('atlas:prontos:enviar', (pasta, segmento) => appPronto.enviarParaPrateleira(String(pasta), String(segmento)))
handle('atlas:pagamento:abrir', (url) => abrirExterno(shell, String(url), HOSTS_PAGAMENTO))
// Chamadas da tela ao servidor de licenças (ativação, licença): rota de lista fechada e base fixa, revalidadas em servidor.cjs.
// Luiz (29/12/2026 11h45, "Está parado em 36%?"): a janela ficou 33 minutos muda e o celular parou no tempo, com o motor construindo.
// O motor observa o que a janela manda e, se ela ficar muda, acorda a janela e avisa o celular ele mesmo (motor-celular.cjs).
const { criarMotorCelular, RODADA_MS: MOTOR_CELULAR_MS } = require('./adaptadores/motor-celular.cjs')
const janelaViva = () => (janelaPrincipal && !janelaPrincipal.isDestroyed() ? janelaPrincipal : null)
const motorCelular = criarMotorCelular({
  postar: async (rota, corpo) => {
    const ativ = JSON.parse((await cofre.ler(require('./adaptadores/licenca.cjs').CHAVE_COFRE)) || 'null')
    if (!ativ || !ativ.token) return null
    return servidor.postar(rota, { email: String(ativ.email || ''), computador_hash: hash(), ...corpo }, { 'X-Atlas-Dispositivo': ativ.token })
  },
  historico: (pasta) => posobra.historico(pasta), estado: (pasta) => painel.ler(pasta), rodando: (pasta) => construcao.linha.rodando(pasta),
  acordar: () => { const j = janelaViva(); if (j) { j.webContents.setBackgroundThrottling(false); j.webContents.send('atlas:celular:acorda') } },
  avisar: () => { void avisoCelular.noIdioma('O celular mandou um pedido', 'Abra o Atlas para ele começar. Clique aqui.').then((t) => {
    if (!Notification.isSupported()) return
    avisoDoMotor = new Notification({ title: t.titulo, body: t.texto })
    avisoDoMotor.on('click', () => { const j = janelaViva(); if (j) { if (j.isMinimized()) j.restore(); j.show(); j.focus() } })
    avisoDoMotor.show()
  }).catch(() => {}) },
})
let avisoDoMotor = null // guardado: sem referência, o Electron descarta o aviso e o clique se perde
setInterval(() => { void motorCelular.rodada().catch(() => {}) }, MOTOR_CELULAR_MS).unref()
handle('atlas:servidor:postar', (rota, corpo, cabecalhos) => { motorCelular.daJanela(rota, corpo); return servidor.postar(rota, corpo, cabecalhos) })
handle('atlas:descricao', () => {
  if (process.platform === 'darwin') { // M46: o nome que o cliente deu ao Mac ("MacBook Air do Zé")
    let nome = os.hostname().replace(/\.local$/, '')
    try { nome = execFileSync('/usr/sbin/scutil', ['--get', 'ComputerName'], { encoding: 'utf8', timeout: 5_000 }).trim() || nome } catch { /* fica o hostname */ }
    return `${nome} · macOS`
  }
  return `${os.hostname().toUpperCase()} · Windows ${Number(os.release().split('.')[2]) >= 22000 ? '11' : '10'}`
})

// Arquivos da obra, pasta das obras e Claude (portas de base).
handle('atlas:arquivos:escolher', (tipo) => arquivos.escolher(String(tipo)))
handle('atlas:arquivos:guardar', (pasta, destino, token) => arquivos.guardar(String(pasta), String(destino), String(token)))
handle('atlas:arquivos:guardarDocumento', (pasta, nome, base64) => arquivos.guardarDocumento(String(pasta), String(nome), String(base64)))
handle('atlas:arquivos:guardarImagem', (pasta, nome, dataUrl, destino) => arquivos.guardarImagem(String(pasta), String(nome), String(dataUrl), destino === 'posobra/prints' ? 'posobra/prints' : 'estilo/referencias'))
ipcMain.on('atlas:obras:raiz', (e) => { e.returnValue = confiavel(e) ? obras.raiz() : '' })
handle('atlas:obras:listar', () => obras.listar())
handle('atlas:obras:criar', (nome, opcoes) => obras.criarSubpasta(String(nome), opcoes && typeof opcoes === 'object' ? { origem: opcoes.origem } : {}))
handle('atlas:obras:abrir', () => obras.abrirPasta())
handle('atlas:obras:situacao', (pasta) => obras.situacao(String(pasta)))
handle('atlas:obras:excluir', (pasta) => obras.excluir(String(pasta)))
// Enviar a obra para outra pessoa e receber a de alguém (Luiz, 03/12/2026: o protótipo dele para o Elias continuar). Só a fase de
// projeto; o arquivo .atlas é escolhido/salvo pelo diálogo do sistema e o caminho nunca vai à tela (transferir-obra.cjs).
handle('atlas:obras:exportar', async (pasta) => {
  const t = require('./adaptadores/transferir-obra.cjs')
  const nome = String(pasta).replace(/[^a-z0-9-]/gi, '') || 'obra'
  const r = await dialog.showSaveDialog(janelaPrincipal, { title: 'Salvar a obra para enviar', defaultPath: path.join(app.getPath('downloads'), `${nome}${t.EXTENSAO}`), filters: [{ name: 'Obra do Atlas', extensions: ['atlas'] }] })
  if (r.canceled || !r.filePath) return null
  const destino = r.filePath.toLowerCase().endsWith(t.EXTENSAO) ? r.filePath : `${r.filePath}${t.EXTENSAO}`
  const feito = await t.exportarObra({ raiz: obras.raiz(), pasta: String(pasta), destino })
  try { shell.showItemInFolder(destino) } catch { /* só um atalho para anexar */ }
  return { nome: feito.nome, arquivo: path.basename(destino), bytes: feito.bytes }
})
handle('atlas:obras:receber', async () => {
  const t = require('./adaptadores/transferir-obra.cjs')
  const r = await dialog.showOpenDialog(janelaPrincipal, { title: 'Escolher a obra que você recebeu', properties: ['openFile'], filters: [{ name: 'Obra do Atlas', extensions: ['atlas'] }] })
  if (r.canceled || !r.filePaths || !r.filePaths[0]) return null
  return t.receberObra({ raiz: obras.raiz(), arquivo: r.filePaths[0] })
})
// Sem o Claude Code no computador (o instalador parou no meio): o Atlas instala agora, pela preparação do computador, e a tela
// avisa e tenta conectar de novo sozinha (revisão geral, 02/12/2026; antes a tela só prometia "o Atlas instala").
handle('atlas:claude:login', async () => {
  try { return await claude.abrirLogin() } catch (e) {
    if (e && e.message === 'claude-nao-instalado' && prepararMac) { void Promise.resolve(prepararMac.preparar()).catch(() => {}); throw new Error('claude-instalando') }
    throw e
  }
})
handle('atlas:claude:site', (alvo) => claude.abrirSite(String(alvo)))
handle('atlas:claude:estado', () => estadoClaude())
handle('atlas:claude:renovar', () => claude.renovarConexao())

// Modo da obra (automático | passo a passo): <obra>\.atlas\modo.json.
handle('atlas:modos:ler', (pasta) => modos.ler(String(pasta)))
handle('atlas:modos:gravar', (pasta, modo) => modos.gravar(String(pasta), String(modo)))

// Planejar e iniciar a construção (PLAN.md + linha de produção do kit na pasta da obra).
handle('atlas:construcao:planejar', (pasta, nome) => construcao.planejar(String(pasta), String(nome)))
// "Quero mudar algo" na tela de aprovar (05/12/2026): refaz o plano a partir da fala do dono. Só leitura; nada é gravado.
handle('atlas:construcao:replanejar', (pasta, nome, etapas, pedido) => construcao.replanejar(String(pasta), String(nome), Array.isArray(etapas) ? etapas : [], String(pedido ?? '').slice(0, 2000)))
handle('atlas:construcao:iniciar', async (pasta, nome, modo, etapas, como, caps) => {
  await garantirObra(String(pasta))
  const r = await construcao.iniciar(String(pasta), String(nome), String(modo), Array.isArray(etapas) ? etapas : [], como ? String(como) : null, Array.isArray(caps) ? caps.map(String) : undefined)
  // O cronograma (e com ele o Desempenho) nasce junto com a construção, não quando alguém abre a aba (27/11/2026).
  painel.cronograma(String(pasta)).catch(() => {})
  return r
})
// O que o sistema tem (quadro CapUsar, 29/11/2026): o registro que a obra ganhou ao começar.
handle('atlas:capacidades:ler', (pasta) => require('./adaptadores/capacidades.cjs').criarCapacidades({ raiz: obras.raiz() }).ler(String(pasta)))
// M51: quem está trabalhando e quem espera na fila (com o prazo que falta, para o front mostrar o que muda em cada caminho).
handle('atlas:fila:estado', async () => {
  const comPrazo = async (pasta) => { let e = null; try { e = await painel.ler(pasta) } catch { /* sem estado */ } return { pasta, nome: nomeDaObra(pasta), restanteMin: e && Number.isFinite(e.restanteMin) ? e.restanteMin : null } }
  const f = filaObras.ler()
  return { trabalhando: await Promise.all(construcao.trabalhando().map(comPrazo)), fila: f.fila, juntas: f.juntas }
})
// M51: "Mudar a ordem" no Canteiro, para uma obra que espera na fila.
handle('atlas:fila:mudar', async (pasta, como) => {
  const p = String(pasta); const c = String(como)
  const outras = construcao.trabalhando().filter((x) => x !== p)
  // M54: também vale para uma obra parada que não estava na fila ("Tentar agora" com outra obra trabalhando).
  if (c === 'fila') { if (!filaObras.naFila(p) && outras.length) filaObras.entrar(p, outras[0]); return }
  if (c === 'juntas') filaObras.juntar([...outras, p])
  else if (c === 'primeiro') { for (const x of outras) { await painel.pausar(x); filaObras.entrar(x, p) } filaObras.sair(p) }
  else throw new Error('como-invalido')
  await garantirObra(p)
  await painel.continuar(p)
  filaObras.sair(p)
})

// Painel da obra: andamento, pausa/continua, OK da etapa, modo, canteiro 3D (só 127.0.0.1) e versão de teste.
const objetivos = criarObjetivo({ raiz: obras.raiz(), diario })
handle('atlas:objetivo:ler', (pasta) => objetivos.ler(String(pasta)))
handle('atlas:objetivo:gravar', (pasta, texto) => objetivos.gravar(String(pasta), String(texto ?? '')))
handle('atlas:objetivo:provar', (pasta, funcionou) => objetivos.provar(String(pasta), funcionou === true))
handle('atlas:painel:ler', (pasta) => painel.ler(String(pasta)))
handle('atlas:painel:atividade', (pasta) => painel.atividade(String(pasta)))
handle('atlas:painel:pausar', (pasta) => painel.pausar(String(pasta)))
handle('atlas:painel:continuar', async (pasta) => { semClaudeDireto(pasta); if (!perguntaAberta(dirDaObraVez(pasta))) vigia.zerar(String(pasta)); await garantirObra(String(pasta)); return painel.continuar(String(pasta)) })
handle('atlas:painel:aprovar', async (pasta) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return painel.aprovarEtapa(String(pasta)) })
handle('atlas:painel:modo', (pasta, modo) => painel.aplicarModo(String(pasta), String(modo)))
ipcMain.on('atlas:painel:endereco', (e, pasta) => { e.returnValue = confiavel(e) ? painel.enderecoCanteiro(String(pasta)) : null })
handle('atlas:painel:teste', (pasta) => painel.abrirTeste(String(pasta)))
handle('atlas:painel:diario', (pasta) => painel.diario(String(pasta)))
// O projeto da obra para o dono ler (05/12/2026). Só leitura de <obra>\\projeto.md, já limpo.
handle('atlas:painel:projeto', (pasta) => painel.projeto(String(pasta)))
handle('atlas:painel:consumo', (pasta) => painel.consumo(String(pasta)))
handle('atlas:painel:cronograma', (pasta) => painel.cronograma(String(pasta)))
handle('atlas:painel:desempenho', (pasta) => painel.desempenho(String(pasta)))
handle('atlas:painel:decidir', async (pasta, rotulo) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return painel.decidir(String(pasta), String(rotulo ?? '').slice(0, 80)) })

// Retomar (F12): obra em andamento ao abrir o app e "Continuar obra".
handle('atlas:retomar:andamento', () => retomar.obraEmAndamento())
handle('atlas:retomar:paradas', () => retomar.paradas())
handle('atlas:retomar:continuar', async (pasta) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return retomar.continuar({ pasta: String(pasta) }) })

// Cota do plano (F10): ler o estado, retomar quando o Claude voltou a responder. A vigia retoma sozinha (sem clique) as obras paradas por cota.
handle('atlas:cota:ler', (pasta) => cota.ler(String(pasta)))
handle('atlas:cota:retomar', async (pasta) => { await garantirObra(String(pasta)); return cota.retomar(String(pasta)) })

// Ocorrências (F11): o único tipo de parada que exige o cliente. resolver recebe a chave (se houver) e a entrega direto ao cofre.
handle('atlas:ocorrencias:ler', (pasta) => ocorrencias.ler(String(pasta)))
handle('atlas:ocorrencias:paraVoce', (pasta) => ocorrencias.paraVoce(String(pasta)))
handle('atlas:ocorrencias:avisar', (pasta, id) => ocorrencias.avisar(String(pasta), Number(id)))
handle('atlas:ocorrencias:resolver', (pasta, id, segredo, arquivos) => ocorrencias.resolver(String(pasta), Number(id), segredo === undefined || segredo === null ? undefined : String(segredo), Array.isArray(arquivos) ? arquivos.filter((n) => typeof n === 'string').slice(0, 10) : undefined))
handle('atlas:ocorrencias:adiar', (pasta, id) => ocorrencias.adiar(String(pasta), Number(id)))

// Celular (F04b): o endereço é fixo (síncrono, como obras.raiz); aplicar guarda as preferências e diz a verdade sobre a conexão.
ipcMain.on('atlas:celular:endereco', (e) => { e.returnValue = confiavel(e) ? celular.enderecoApp() : '' })
handle('atlas:celular:aplicar', (prefs) => celular.aplicar(prefs))

// Trazer protótipo de outra IA (F06c): escolher o .zip (token opaco), validar SEM gravar e receber (descompactar com as defesas).
handle('atlas:importar:escolher', () => importar.escolherZip())
handle('atlas:sistema:repos', () => sistemaExistente.repos())
handle('atlas:sistema:pasta', () => sistemaExistente.escolherPasta())
handle('atlas:sistema:trazer', (origem) => sistemaExistente.trazer(origem && typeof origem === 'object' ? { tipo: String(origem.tipo), repo: origem.repo === undefined ? undefined : String(origem.repo), token: origem.token === undefined ? undefined : String(origem.token) } : null))
handle('atlas:sistema:analisar', (pasta) => sistemaExistente.analisar(String(pasta)))
handle('atlas:sistema:adotar', (pasta, nome) => sistemaExistente.adotar(String(pasta), String(nome)))
handle('atlas:importar:validar', (token) => importar.validar(String(token)))
handle('atlas:importar:receber', (pasta, token) => importar.receber(String(pasta), String(token)))

// Estilo do sistema (F06b): o Claude propõe 3 estilos; materializar grava o design-system.md (nunca sobrescreve).
handle('atlas:estilo:propor', (entrada, pasta) => estilo.propor(entrada, pasta === undefined ? undefined : String(pasta)))
handle('atlas:estilo:frases', (pasta, frases) => estilo.adaptarFrases(String(pasta), frases))
handle('atlas:estilo:jeito-novo', (pasta, pedido) => estilo.novoJeito(String(pasta), pedido))
handle('atlas:estilo:materializar', (pasta, origem) => estilo.materializar(String(pasta), origem))

// Protótipo (F07): o Claude devolve as telas, o app grava versões imutáveis em <obra>/prototipo/versoes/vNNN; desfazer = ponteiro.
handle('atlas:prototipo:estado', (pasta) => prototipo.estado(String(pasta)))
handle('atlas:prototipo:adotarImportado', (pasta) => prototipo.adotarImportado(String(pasta)))
handle('atlas:prototipo:desenhar', (pasta, nome, estilo, relato) => prototipo.desenhar(String(pasta), String(nome), estilo, String(relato ?? '')))
// Luiz, 18/12/2026 19h27–19h29: os pedidos de mudança ficam numa fila guardada na obra (não somem) e andam um depois do outro.
const filaPedidos = require('./adaptadores/fila-pedidos.cjs').criarFilaPedidos({ raiz: obras.raiz(), ajustar: (pasta, pedido, op) => prototipo.ajustar(pasta, pedido, op) })
handle('atlas:prototipo:pedir', (pasta, tela, texto, completo) => filaPedidos.pedir(String(pasta), { tela: typeof tela === 'string' ? tela : null, texto: String(texto ?? ''), completo: String(completo ?? '') }))
handle('atlas:prototipo:pedidos', (pasta) => filaPedidos.lista(String(pasta)))
handle('atlas:prototipo:refazerPedido', (pasta, id) => filaPedidos.refazer(String(pasta), String(id ?? '')))
handle('atlas:prototipo:ajustar', (pasta, pedido, opcoes) => prototipo.ajustar(String(pasta), String(pedido), opcoes && typeof opcoes.tela === 'string' ? { tela: opcoes.tela.slice(0, 64) } : {}))
handle('atlas:prototipo:conferir', (pasta) => prototipo.conferir(String(pasta)))
// Modo Editar e modo Aprovar do carrossel (Luiz, 17/12/2026, grupo A).
handle('atlas:prototipo:trocarCor', (pasta, cor) => prototipo.trocarCor(String(pasta), String(cor ?? '')))
handle('atlas:prototipo:trocarTexto', (pasta, tela, de, para) => prototipo.trocarTexto(String(pasta), String(tela), String(de ?? ''), String(para ?? '')))
handle('atlas:prototipo:regras', (pasta) => prototipo.regras(String(pasta)))
handle('atlas:prototipo:anotarRegra', (pasta, tela, texto) => prototipo.anotarRegra(String(pasta), String(tela), String(texto ?? '')))
handle('atlas:prototipo:tirarRegra', (pasta, tela, i) => prototipo.tirarRegra(String(pasta), String(tela), Number(i)))
handle('atlas:prototipo:aprovacao', (pasta) => prototipo.aprovacao(String(pasta)))
// Comentários da equipe pelo link (grupo A2, 17/12/2026).
// "Sua marca" (grupo D3, 17/12/2026): só o nome de um arquivo já guardado em estilo/identidade (o adaptador confere).
handle('atlas:prototipo:marca', (pasta) => prototipo.marca(String(pasta)))
handle('atlas:prototipo:usarLogo', (pasta, arquivo) => prototipo.usarLogo(String(pasta), String(arquivo)))
handle('atlas:prototipo:comentariosEquipe', (pasta) => prototipo.comentariosEquipe(String(pasta)))
handle('atlas:prototipo:tirarComentarioEquipe', (pasta, id) => prototipo.tirarComentarioEquipe(String(pasta), String(id)))
handle('atlas:prototipo:aprovar', (pasta, ids) => prototipo.aprovar(String(pasta), ids === 'todas' ? 'todas' : (Array.isArray(ids) ? ids.slice(0, 2000).map(String) : [])))
handle('atlas:prototipo:voltar', (pasta, numero) => prototipo.voltar(String(pasta), Number(numero)))
// 3 versões de uma tela (Milestone 36): comparar e escolher. A escolha vira versão nova.
handle('atlas:prototipo:relato', (pasta) => prototipo.relato(String(pasta)))
handle('atlas:prototipo:versoes', (pasta, telaId) => prototipo.versoesDaTela(String(pasta), String(telaId)))
handle('atlas:prototipo:marcacao', (pasta, telaId, x, y) => prototipo.sugerirMarcacao(String(pasta), String(telaId), Number(x), Number(y)))
handle('atlas:prototipo:missoes', (pasta) => prototipo.missoes(String(pasta)))
handle('atlas:prototipo:perguntasRegras', (pasta) => prototipo.perguntasDasRegras(String(pasta)))
handle('atlas:prototipo:responderRegra', (pasta, id, resposta) => prototipo.responderRegra(String(pasta), String(id), String(resposta ?? '')))
handle('atlas:prototipo:escolher', (pasta, telaId, html, titulo, tipo) => prototipo.escolherVersao(String(pasta), String(telaId), String(html), String(titulo), tipo === 'edicao' ? 'edicao' : undefined))
// Link provisório para o celular (7 dias, servidor do Atlas): só o protótipo protegido sai; WhatsApp só do link recém-gerado.
const linkCelular = criarLinkCelular({ cofre, hashComputador: async () => hash(), shell })
handle('atlas:prototipo:link', (nome, documento, obra) => linkCelular.publicar(String(nome), String(documento), typeof obra === 'string' ? obra : undefined))
handle('atlas:prototipo:whatsapp', (url) => linkCelular.abrirWhatsApp(String(url)))
handle('atlas:prototipo:progresso', (pasta) => prototipo.progresso(String(pasta)))
handle('atlas:ideia:conferir', async (relato, fim) => {
  const r = await ideia.conferir(String(relato ?? ''), { fim: fim === true })
  if (r && r.politica && r.politica.bloqueia) r.politica.situacao = (await politica.registrar('nova-obra', 'ideia', String(relato ?? ''))) || 'livre'
  return r
})
// Sugestões do Atlas na ideia (Luiz, 17/12/2026): o Claude sugere e conversa antes da revisão.
handle('atlas:ideia:sugerir', (relato) => ideia.sugerir(String(relato ?? '')))
handle('atlas:ideia:conversar', (relato, conversa, mensagem) => ideia.conversar(String(relato ?? ''), Array.isArray(conversa) ? conversa.slice(-12).map((m) => ({ quem: m && m.quem === 'eu' ? 'eu' : 'atlas', texto: String(m && m.texto ? m.texto : '').slice(0, 1000) })) : [], String(mensagem ?? '')))
handle('atlas:politica:analise', (obra, texto) => politica.analise(String(obra), String(texto ?? '')))
handle('atlas:politica:situacao', (obra) => politica.situacao(String(obra)))
handle('atlas:prototipo:mapear', (pasta, nome, relato) => prototipo.mapear(String(pasta), String(nome), String(relato ?? '')))
handle('atlas:prototipo:pintar', (pasta, nome, estilo) => prototipo.pintar(String(pasta), String(nome), estilo))

// Batismo (F07b): 3 nomes (logo só de lista fechada) e marca/marca.md sem sobrescrever.
handle('atlas:batismo:sugerir', (pasta, nome, pedido) => batismo.sugerir(String(pasta), String(nome), pedido))
handle('atlas:batismo:batizar', (pasta, marca) => batismo.batizar(String(pasta), marca))
// Teste grátis novo (19/12/2026): a tela diz, pela licença assinada do servidor, se este computador está no teste grátis do site.
handle('atlas:licenca:testeGratis', (v) => { marcaTeste.definir(v === true) })
// Teste grátis novo: as telas do protótipo funcionando no computador (degustacao/). Só para o teste grátis do site: o processo
// principal confere a marca de novo (defesa: compra e cortesia do gestor nunca constroem o sisteminha).
const degustacao = require('./adaptadores/degustacao.cjs').criarDegustacao({
  raiz: obras.raiz(), disparo: disparoLeve, // só marca as telas (o visual já veio do protótipo): o disparo leve, pela economia de 24/11/2026
  telasAtuais: async (pasta) => { const e = await prototipo.estado(pasta); const v = e.versoes.find((x) => x.numero === e.atual); return v ? v.telas : [] },
  exemplos: (pasta) => { try { const j = require('./adaptadores/obra-fs.cjs').lerJson(require('./seguro.cjs').caminhoSeguro(obras.raiz(), pasta, 'prototipo', 'mapa.json')); return Array.isArray(j && j.exemplos) ? j.exemplos : [] } catch { return [] } },
  nomeDaObra: (pasta) => { try { const j = require('./adaptadores/obra-fs.cjs').lerJson(require('./seguro.cjs').caminhoSeguro(obras.raiz(), pasta, 'prototipo', 'obra.json')); return j && typeof j.nome === 'string' ? j.nome : '' } catch { return '' } },
  relato: (pasta) => { try { return require('./adaptadores/obra-fs.cjs').lerTexto(require('./seguro.cjs').caminhoSeguro(obras.raiz(), pasta, 'prototipo', 'relato.md'), 40_000) } catch { return '' } },
})
const soNoTeste = () => { if (!marcaTeste.agora()) throw new Error('so-no-teste-gratis') }
handle('atlas:teste:estado', (pasta) => degustacao.estado(String(pasta)))
handle('atlas:teste:construir', (pasta) => { soNoTeste(); return degustacao.construir(String(pasta)) })
handle('atlas:teste:abrir', (pasta) => { soNoTeste(); return degustacao.abrir(String(pasta)) })
handle('atlas:teste:fechar', () => degustacao.fechar())
handle('atlas:prototipo:comOPlano', (pasta) => prototipo.comOPlano(String(pasta)))
// Assinou depois do teste: as telas que tinham ficado para o plano são desenhadas agora (nunca durante o teste).
handle('atlas:prototipo:completarDoPlano', (pasta) => { if (marcaTeste.agora()) throw new Error('so-depois-de-assinar'); return prototipo.completarDoPlano(String(pasta)) })
handle('atlas:consulta:ler', (pasta, etapa) => consulta.ler(String(pasta), String(etapa)))

// Nomes: conferir endereço livre (.app / .com.br) só por RDAP oficial, anti-SSRF (host fixo, IP público, sem redirect, timeout).
handle('atlas:nomes:conferir', (nome) => nomes.conferir(String(nome)))

// Revisão geral (Luiz, 07/12/2026): conferência do sistema inteiro pelos especialistas; o conserto vira pedido normal (com licença).
const revisaoGeral = require('./adaptadores/revisao-geral.cjs').criarRevisaoGeral({ raiz: obras.raiz(), posobra })
// Melhoria no login (07/12/2026): o link do e-mail chega vencido (Guilherme); o Atlas oferece trocar por código.
const melhoriaLogin = require('./adaptadores/melhoria-login.cjs').criarMelhoriaLogin()
handle('atlas:melhoria:login', async (pasta) => { try { return melhoriaLogin.estado(require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta))) } catch { return { mostrar: false } } })
handle('atlas:melhoria:dispensarLogin', async (pasta) => melhoriaLogin.dispensar(require('./adaptadores/obra-fs.cjs').pastaDaObra(obras.raiz(), String(pasta))))
// M96: obra na nuvem do GitHub (tela 1 do protótipo aprovado em 07/12/2026).
handle('atlas:nuvem:config', async () => ({ ...nuvemCfg.config(), claudeAutorizado: await nuvemCfg.claudeAutorizado() }))
handle('atlas:nuvem:escolher', async (escolha) => { const c = nuvemCfg.escolher(String(escolha)); if (!c.ligada) await nuvemCfg.esquecerClaude(); return { ...c, claudeAutorizado: await nuvemCfg.claudeAutorizado() } })
handle('atlas:nuvem:autorizarClaude', () => nuvemCfg.autorizarClaude())
handle('atlas:nuvem:app', async () => { try { return await nuvemCfg.appInstalado() } catch { return null } })
handle('atlas:nuvem:instalarApp', async () => {
  const s = await nuvemCfg.appInstalado().catch(() => null)
  const url = s && typeof s.instalar_url === 'string' && /^https:\/\/github\.com\/apps\/[A-Za-z0-9-]{1,60}\/installations\/new$/.test(s.instalar_url) ? s.instalar_url : null
  if (!url) throw new Error('nuvem-app-indisponivel')
  await shell.openExternal(url)
})
// M96 partes 6, 7 e 9: onde a obra está (computador, nuvem, voltando), o saldo do GitHub e "só com o computador ligado".
let ultimosMinutos = null
const contarMinutos = async () => {
  if (!nuvemLigada()) return
  const dirs = (await obras.listar().catch(() => [])).map((p) => { try { return dirDaObraVez(p) } catch { return null } }).filter(Boolean)
  const m = await nuvemCfg.mandarMinutos(dirs).catch(() => null)
  if (m) ultimosMinutos = m
}
setTimeout(() => { void contarMinutos() }, 60_000).unref()
setInterval(() => { void contarMinutos() }, 30 * 60_000).unref()
handle('atlas:nuvem:obra', async (pasta) => {
  const c = nuvemCfg.config()
  if (!c.ligada) return null
  let o = null
  try { o = nuvemCfg.obraDaPasta(dirDaObraVez(String(pasta))) } catch { o = null }
  if (!o) return null
  const ver = await criarChamada({ cofre, hashComputador: async () => hash() })('/nuvem/vez/ver', { obra_id: o.obra_id, lugar: 'computador' }).catch(() => null)
  return { com: ver && (ver.com === 'computador' || ver.com === 'nuvem') ? ver.com : null, devolvendo: !!(ver && ver.devolvendo), minutos: ultimosMinutos, pausada: !!c.pausada }
})
// Colocar no ar pela nuvem (Luiz, 11/12/2026): "Liberar" / "Agora não" para guardar as chaves da Vercel e do Supabase no cofre do
// GitHub de cada obra. Liberado, copia já para as obras ligadas (em segundo plano).
handle('atlas:nuvem:liberarNoAr', async (sim) => { const c = nuvemCfg.liberarNoAr(sim === true); if (c.noar) copiarChavesNoArDepois(); return { ...c, claudeAutorizado: await nuvemCfg.claudeAutorizado() } })
handle('atlas:nuvem:jeito', async (valor) => { const c = await nuvemCfg.jeito(String(valor)); return { ...c, claudeAutorizado: await nuvemCfg.claudeAutorizado() } })
handle('atlas:revisao:estado', (pasta) => revisaoGeral.estado(String(pasta)))
handle('atlas:revisao:iniciar', async (pasta) => { await garantirObra(String(pasta)); return revisaoGeral.iniciar(String(pasta)) })
handle('atlas:revisao:consertar', async (pasta, ids) => { await garantirObra(String(pasta)); return revisaoGeral.consertar(String(pasta), ids === 'todos' ? 'todos' : (Array.isArray(ids) ? ids.map(String).slice(0, 12) : [])) })
handle('atlas:revisao:dispensar', (pasta) => revisaoGeral.dispensar(String(pasta)))

// Pós-obra (F14): entender (só explica) e executar (exige licença em dia; mesmo pipeline da obra).
handle('atlas:posobra:entender', (pasta, pedido) => posobra.entender(String(pasta), pedido))
handle('atlas:posobra:executar', async (pasta, pedido, plano) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return posobra.executar(String(pasta), pedido, plano) })
handle('atlas:posobra:historico', (pasta) => posobra.historico(String(pasta)))
// Luiz (09/12/2026): o pedido guardado do "Enviar" até o "Pode fazer".
handle('atlas:posobra:guardado', (pasta) => posobra.guardado(String(pasta)))
handle('atlas:posobra:descartarGuardado', (pasta) => posobra.descartarGuardado(String(pasta)))
handle('atlas:posobra:previa', async (pasta, pedido, plano, ajuste) => { await garantirObra(String(pasta)); return posobra.previa(String(pasta), pedido, plano, ajuste == null ? undefined : String(ajuste).slice(0, 2000)) })
handle('atlas:posobra:previaPendente', (pasta) => posobra.previaPendente(String(pasta)))
handle('atlas:posobra:descartarPrevia', (pasta) => posobra.descartarPrevia(String(pasta)))
handle('atlas:posobra:naoFicou', async (pasta, id, texto, prints) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return posobra.naoFicou(String(pasta), String(id), String(texto ?? '').slice(0, 4000), Array.isArray(prints) ? prints.map(String).slice(0, 10) : []) })
handle('atlas:posobra:revisoes', (pasta) => posobra.revisoes(String(pasta)))
handle('atlas:posobra:cancelar', (pasta, id) => posobra.cancelar(String(pasta), String(id)))
handle('atlas:posobra:comoFicou', (pasta, id) => posobra.comoFicou(String(pasta), String(id)))
handle('atlas:posobra:descartar', (pasta, id) => posobra.descartar(String(pasta), String(id)))
handle('atlas:posobra:publicarAgora', (pasta, nome, escolhidas) => posobra.publicarAgora(String(pasta), String(nome ?? ''), Array.isArray(escolhidas) ? escolhidas.slice(0, 50).map(String) : undefined))
// Lista de pedidos (Luiz, 10/12/2026 20h45): a pessoa vai pedindo; o Atlas desenha um por vez; ela aprova; "Implementar" manda.
handle('atlas:posobra:listaPedidos', (pasta) => posobra.listaPedidos(String(pasta)))
handle('atlas:posobra:adicionarPedido', async (pasta, pedido) => { await garantirObra(String(pasta)); return posobra.adicionarPedido(String(pasta), pedido) })
handle('atlas:posobra:verPedido', (pasta, id) => posobra.verPedido(String(pasta), String(id)))
handle('atlas:posobra:aprovarPedido', (pasta, id) => posobra.aprovarPedido(String(pasta), String(id)))
handle('atlas:posobra:testarProntas', async (pasta) => { await garantirObra(String(pasta)); return posobra.testarProntas(String(pasta)) })
handle('atlas:posobra:decidirTela', (pasta, id, tela, decisao, quer) => posobra.decidirTela(String(pasta), String(id), String(tela), decisao === 'aprovada' || decisao === 'ajustar' ? decisao : null, String(quer ?? '').slice(0, 2000)))
handle('atlas:posobra:ajustarPedido', async (pasta, id, texto) => { await garantirObra(String(pasta)); return posobra.ajustarPedido(String(pasta), String(id), String(texto ?? '').slice(0, 2000)) })
handle('atlas:posobra:tirarPedido', (pasta, id) => posobra.tirarPedido(String(pasta), String(id)))
handle('atlas:posobra:construirSemVer', async (pasta, id) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return posobra.construirSemVer(String(pasta), String(id)) })
handle('atlas:posobra:servicoDepois', async (pasta, id) => { await garantirObra(String(pasta)); return posobra.servicoDepois(String(pasta), String(id)) })
handle('atlas:servicos:guardar', (pasta, id, chave) => servicosFora.guardar(String(pasta), String(id), String(chave ?? '').slice(0, 1000)))
handle('atlas:servicos:retestar', (pasta, id) => servicosFora.retestar(String(pasta), String(id)))
handle('atlas:servicos:abrir', async (id, destino) => { const s = require('./adaptadores/servicos.cjs').CATALOGO.servicos.find((x) => x.id === String(id)); const u = s && (destino === 'saldo' ? s.chave && s.chave.saldo : destino === 'chaves' ? s.chave && s.chave.criar : s.site); if (!u || !/^https:\/\//.test(u)) throw new Error('site-desconhecido'); await shell.openExternal(u) })
handle('atlas:posobra:implementarAprovados', async (pasta) => { semClaudeDireto(pasta); await garantirObra(String(pasta)); return posobra.implementarAprovados(String(pasta)) })
// Pedido que ficou na fila (Atlas reaberto, Claude sem cota): o Atlas volta a desenhar ao abrir e a cada 5 minutos.
const desenharListas = async () => { try { for (const o of await obras.listar()) { const pasta = String(o.pasta || o); if ((await posobra.listaPedidos(pasta).catch(() => [])).some((x) => x.estado === 'fila')) { await garantirObra(pasta).catch(() => {}); posobra.desenharLista(pasta).catch(() => {}) } } } catch { /* sem obras */ } }
app.whenReady().then(() => { setTimeout(desenharListas, 20_000); setInterval(desenharListas, 5 * 60_000).unref?.() })
// Ao abrir: obra que ficou no meio de um "Publicar agora" (o Atlas fechou) volta ao ponto de antes, e a publicação cortada continua.
app.whenReady().then(async () => { try { for (const o of await obras.listar()) { const p = String(o.pasta || o); await posobra.recuperar(p).catch(() => {}); await noAr.retomar(p).catch(() => {}) } } catch { /* sem obras */ } })
// FIO do Luiz (09/12/2026): obra que já está no ar não fica esperando "entrega em produção travada" (fechada também ao abrir).
app.whenReady().then(async () => { try { for (const o of await obras.listar()) { const p = String(o.pasta || o); try { if (noAr.estado(p).fase === 'noar') await ocorrencias.fecharDaPublicacao(p) } catch { /* obra sem livro */ } } } catch { /* sem obras */ } })
app.whenReady().then(async () => { try { await testarIdeia.retomarTodos((await obras.listar()).map((o) => o.pasta || o)) } catch { /* sem obras */ } })
handle('atlas:testar:listar', (pasta) => testarIdeia.listar(String(pasta)))
handle('atlas:testar:iniciar', (pasta, o) => testarIdeia.iniciar(String(pasta), { quantidade: Number(o && o.quantidade), mesmosDe: o && o.mesmosDe !== undefined && o.mesmosDe !== null ? Number(o.mesmosDe) : null, versao: o && typeof o.versao === 'string' ? o.versao : null, publico: o && Array.isArray(o.publico) ? o.publico.slice(0, 8).map(String) : null }))
handle('atlas:testar:estado', (pasta, n) => testarIdeia.estado(String(pasta), Number(n)))
handle('atlas:testar:relatorio', (pasta, n) => testarIdeia.relatorio(String(pasta), Number(n)))
handle('atlas:testar:cena', (pasta, n) => testarIdeia.cena(String(pasta), Number(n)))
handle('atlas:testar:entrevistas', (pasta, n) => testarIdeia.entrevistas(String(pasta), Number(n)))
handle('atlas:testar:entrevistar', (pasta, n, id, pergunta) => testarIdeia.entrevistar(String(pasta), Number(n), String(id), String(pergunta ?? '')))
handle('atlas:testar:retomar', (pasta, n) => testarIdeia.retomar(String(pasta), Number(n)))
handle('atlas:testar:pausar', (pasta, n) => testarIdeia.pausar(String(pasta), Number(n)))
handle('atlas:testar:previa', (pasta) => testarIdeia.previa(String(pasta)))

// Ajuda do Atlas (F17): conversar (Claude só leitor), print da janela do Atlas, anexar imagem, abrir página da lista fechada; casos -> API.
handle('atlas:ajuda:conversar', (contexto, historico, mensagem) => ajuda.conversar(contexto, historico, mensagem))
// Agente de sucesso (Luiz, 27/12/2026): percebeu que a pessoa pode ter travado; investiga com o Claude dela e devolve o que fazer.
const agenteSucesso = require('./adaptadores/agente-sucesso.cjs').criarAgenteSucesso({
  raiz: obras.raiz(), dadosApp: app.getPath('userData'), disparo: disparoLeve, modelo: require('./adaptadores/modelo.cjs').ECONOMICO,
  contas: () => contasCli.situacao(), noAr: (pasta) => noAr.estado(pasta), diario,
})
handle('atlas:sucesso:investigar', (pedido) => agenteSucesso.investigar(pedido))
handle('atlas:sucesso:resumo', () => agenteSucesso.resumo())
handle('atlas:sucesso:nivel', (n) => agenteSucesso.mudarNivel(String(n)))
handle('atlas:sucesso:longe', async (titulo, texto) => { await avisoCelular.avisar(String(titulo || '').slice(0, 60), String(texto || '').slice(0, 180)) })
// Força total (Luiz, 02/01/2027): o recurso máximo abre o Claude de verdade, na conta do dono, com a obra em pausa.
const forcaTotal = require('./adaptadores/forca-total.cjs').criarForcaTotal({
  raiz: obras.raiz(), painel, prototipo, repoDaPasta, nomeDaObra, idioma: () => idiomaDoDono,
  git: (args, { cwd, timeoutMs = 60_000 } = {}) => rodarProcesso('git', args, { env: envMinimo({ GIT_CONFIG_NOSYSTEM: '1', ...contasCli.envDaLinha(process.env.PATH || process.env.Path || '') }), cwd, timeoutMs }),
  autor: (dir) => require('./adaptadores/autor-git.cjs').garantirAutor(dir, require('./adaptadores/construcao.cjs').caminhoGh()),
  linhaRodando: (pasta) => construcao.linha.rodando(pasta),
  publicando: (pasta) => ['rodando', 'corrigindo'].includes(noAr.estado(pasta).fase),
  naNuvem: (pasta) => { const v = vezDaObra.situacao(pasta); return !!(v && v.pega === false && v.com === 'nuvem') },
  // O link é montado no processo principal: nada da tela vira endereço.
  abrirLink: (url) => shell.openExternal(url), temApp: () => !!app.getApplicationNameForProtocol('claude://'),
  diario: (pasta, texto) => anotarEntrega(pasta, 'info', texto),
})
const semClaudeDireto = (pasta) => { if (forcaTotal.aberta(String(pasta))) throw new Error('claude-com-a-obra') }
handle('atlas:forca:estado', (pasta) => forcaTotal.estado(pasta ? String(pasta) : null))
handle('atlas:forca:naoDeu', (pasta) => forcaTotal.naoDeu(String(pasta)))
handle('atlas:forca:resolvido', (pasta) => forcaTotal.resolvido(String(pasta)))
handle('atlas:forca:abrir', (pasta, o) => forcaTotal.abrir(pasta ? String(pasta) : null, { tela: o && typeof o.tela === 'string' ? o.tela.slice(0, 300) : '', historico: o && Array.isArray(o.historico) ? o.historico.slice(-20) : [], onde: o && o.onde === 'celular' ? 'celular' : 'computador' }))
handle('atlas:forca:voltou', (pasta, resolveu) => forcaTotal.voltou(String(pasta), resolveu !== false))
handle('atlas:ajuda:pagina', (id) => ajuda.abrirPagina(String(id)))
handle('atlas:ajuda:print', (pasta) => ajuda.tirarPrint(pasta ? String(pasta) : undefined))
handle('atlas:ajuda:anexar', (pasta) => ajuda.anexarImagem(pasta ? String(pasta) : undefined))
handle('atlas:ajuda:colar', (pasta, dataUrl) => ajuda.colarImagem(pasta ? String(pasta) : undefined, String(dataUrl ?? '').slice(0, 30_000_000)))
// Luiz (25/12/2026 07h16): o Ctrl+V do print às vezes não traz a imagem para a tela; a Ajuda lê o print copiado direto da área de transferência.
handle('atlas:area:ler', () => areaCopia.lerTexto(require('electron').clipboard))
handle('atlas:ajuda:printCopiado', () => {
  const img = require('electron').clipboard.readImage()
  if (img.isEmpty()) return null
  const { width } = img.getSize()
  return (width > 2400 ? img.resize({ width: 2400 }) : img).toDataURL()
})
handle('atlas:ajuda:fotoCelular', (pasta, dataUrl) => ajuda.fotoDoCelular(pasta ? String(pasta) : undefined, String(dataUrl ?? '').slice(0, 4_000_000)))
handle('atlas:casos:enviar', (caso) => casos.enviar(caso))

// Publicação: só o NOME do destino vai ao processo principal; a URL é fixa lá dentro.
handle('atlas:publicar:site', (destino, dominio) => publicar.abrirSite(String(destino), dominio === undefined || dominio === null ? undefined : String(dominio)))
handle('atlas:publicar:nome', (dominio) => publicar.nomeLivre(String(dominio)))
handle('atlas:publicar:dns', (dominio) => publicar.lerDns(String(dominio)))
handle('atlas:publicar:dnsnoar', (dominio, registros) => publicar.dnsNoAr(String(dominio), registros))
handle('atlas:publicar:noar', (slug) => publicar.publicarNoAr(String(slug)))
handle('atlas:publicar:cartaz', (endereco, pasta) => publicar.gerarCartaz(String(endereco), pasta === undefined ? undefined : String(pasta)))
handle('atlas:publicar:ler', (pasta) => publicar.lerProgresso(String(pasta)))
handle('atlas:publicar:gravar', (pasta, p) => publicar.gravarProgresso(String(pasta), p))
handle('atlas:avisos:resumo', (pasta) => avisos.resumo(String(pasta)))
handle('atlas:avisos:ligar', (pasta, id, sim) => avisos.ligar(String(pasta), String(id), sim === true))
handle('atlas:avisos:teste', (pasta) => avisos.teste(String(pasta)))
handle('atlas:noar:sugerir', async (pasta, obraNome, extra) => { await garantirFerramentas(); return noAr.sugerir(String(pasta), String(obraNome), extra === undefined ? '' : String(extra)) })
handle('atlas:noar:livre', (nome, pasta) => noAr.nomeLivre(String(nome), pasta === undefined ? null : String(pasta)))
handle('atlas:noar:iniciar', async (pasta, nome) => { await garantirFerramentas(); return noAr.iniciar(String(pasta), String(nome)) })
handle('atlas:noar:estado', (pasta) => noAr.estado(String(pasta)))
handle('atlas:noar:novidade', (pasta) => noAr.novidade(String(pasta)))
// Senha do dono (28/11/2026): vai direto para a conta do sistema; nunca é guardada nem registrada.
handle('atlas:noar:definirSenha', (pasta, senha) => noAr.definirSenha(String(pasta), String(senha)))
handle('atlas:noar:papeis', (pasta) => noAr.papeis(String(pasta)))
handle('atlas:noar:pessoas', (pasta) => noAr.pessoas(String(pasta)))
handle('atlas:noar:colocarPessoa', (pasta, p) => noAr.colocarPessoa(String(pasta), { nome: String(p && p.nome || ''), email: String(p && p.email || ''), papel: String(p && p.papel || '') }))
handle('atlas:noar:novaSenha', (pasta, id) => noAr.novaSenha(String(pasta), String(id)))
handle('atlas:noar:tirarAcesso', (pasta, id) => noAr.tirarAcesso(String(pasta), String(id)))
handle('atlas:noar:corrigir', (pasta) => noAr.corrigir(String(pasta)))
handle('atlas:noar:conferirAntes', (pasta) => noAr.conferirAntes(String(pasta)))
handle('atlas:lancamento:estado', (pasta) => lancamento.estado(String(pasta)))
handle('atlas:lancamento:comecar', (pasta, adaptar) => lancamento.comecar(String(pasta), { adaptar: adaptar === true }))
handle('atlas:lancamento:gateway', (pasta, g) => lancamento.escolherGateway(String(pasta), String(g)))
handle('atlas:lancamento:contaPronta', (pasta) => lancamento.contaPronta(String(pasta)))
handle('atlas:lancamento:listar', () => lancamento.listar())
handle('atlas:vendas:estado', (pasta) => paginaVendas.estado(String(pasta)))
handle('atlas:vendas:desenhar', (pasta, nome) => paginaVendas.desenhar(String(pasta), String(nome ?? '')))
handle('atlas:vendas:ajustar', (pasta, marcacoes) => paginaVendas.ajustar(String(pasta), Array.isArray(marcacoes) ? marcacoes.slice(0, 20).map((m) => ({ x: Number(m && m.x), y: Number(m && m.y), texto: String((m && m.texto) ?? '') })) : []))
handle('atlas:vendas:aprovar', async (pasta, chave) => { await garantirFerramentas(); return paginaVendas.aprovar(String(pasta), String(chave ?? '')) })
handle('atlas:vendas:painel', (pasta) => paginaVendas.montarPainel(String(pasta)))
handle('atlas:vendas:numeros', (pasta) => paginaVendas.numeros(String(pasta)))
handle('atlas:vendas:abrirPainel', async (pasta) => { const e = await paginaVendas.estado(String(pasta)); if (!e.painelUrl || !/^https:\/\/[a-z0-9-]+\.vercel\.app\/dono$/.test(e.painelUrl)) throw new Error('sem-painel'); await shell.openExternal(e.painelUrl) })
handle('atlas:vendas:abrir', async (pasta, chave) => { await garantirFerramentas(); return paginaVendas.abrir(String(pasta), String(chave ?? '')) })
handle('atlas:lojas:estado', (pasta) => lojas.estado(String(pasta)))
handle('atlas:lojas:escolher', (pasta, c) => lojas.escolher(String(pasta), String(c)))
handle('atlas:lojas:marcar', (pasta, conta, sim) => lojas.marcarConta(String(pasta), String(conta), sim === true))
handle('atlas:lojas:tokenExpo', (t) => lojas.guardarTokenExpo(String(t ?? '')))
// A chave da App Store Connect: o arquivo é escolhido AQUI (diálogo do computador) e vai direto ao cofre; a tela nunca vê o conteúdo.
handle('atlas:lojas:montar', async (pasta) => { await garantirFerramentas(['eas']); return lojas.montar(String(pasta)) })
handle('atlas:lojas:googleEnviado', (pasta) => lojas.googleEnviado(String(pasta)))
// O .aab do 1º envio ao Google: só endereço de artefato da Expo (conferido em lojas.cjs), aberto no navegador do computador.
handle('atlas:lojas:baixarAab', async (pasta) => { const u = await lojas.linkAab(String(pasta)); if (!u) throw new Error('sem-arquivo'); await shell.openExternal(u) })
handle('atlas:lojas:chaveAsc', async (pasta, issuer, team) => {
  const r = await dialog.showOpenDialog(janelaPrincipal, { title: 'Escolha o arquivo da chave (AuthKey_….p8)', properties: ['openFile'], filters: [{ name: 'Chave da App Store Connect', extensions: ['p8'] }] })
  if (r.canceled || !r.filePaths[0]) throw new Error('cancelado')
  const arq = r.filePaths[0]
  const m = /^AuthKey_([A-Z0-9]{8,12})\.p8$/.exec(path.basename(arq))
  const fs = require('node:fs')
  const st = fs.lstatSync(arq)
  if (!m || st.isSymbolicLink() || !st.isFile() || st.size > 5000) throw new Error('arquivo-invalido')
  return lojas.guardarChaveAsc(String(pasta), { keyId: m[1], issuerId: String(issuer ?? ''), teamId: String(team ?? ''), p8: fs.readFileSync(arq, 'utf8') })
})
handle('atlas:lojas:convite', (pasta, nome, grupo) => lojas.criarConvite(String(pasta), String(nome ?? ''), String(grupo ?? '')))
handle('atlas:lojas:testadores', (pasta) => lojas.testadores(String(pasta)))
handle('atlas:dominio:conferir', (pasta, d) => dominio.conferir(String(pasta), String(d)))
handle('atlas:dominio:ligar', async (pasta, d) => { await garantirFerramentas(); return dominio.ligar(String(pasta), String(d)) })
handle('atlas:dominio:estado', (pasta) => dominio.estado(String(pasta)))
handle('atlas:dominio:conferirAgora', (pasta) => dominio.conferirAgora(String(pasta)))

// Kit por obra: a tela só recebe { ok, obraId, marca }; o caminho do plugin nunca sai do processo principal.
handle('atlas:kit:entregar', (obraId) => kit.entregar(String(obraId)))
handle('atlas:kit:descartar', (obraId) => kit.descartar(String(obraId)))

// Navegador de verdade dentro do Atlas, na tela das contas (navegador.cjs; pedido do Luiz, 23/11/2026). Isolado: sessão própria
// (o login nos sites fica guardado só nela), sandbox, sem preload nem Node, sem permissão (câmera, microfone, arquivos,
// notificações; só o botão "copiar" do site funciona) e sem download. Só os sites das contas abrem aqui; o resto vai para o navegador do computador.
const PARTICAO_CONTAS = 'persist:atlas-contas'
let sessaoContasPronta = false
const sessaoContas = () => {
  const ses = session.fromPartition(PARTICAO_CONTAS)
  if (!sessaoContasPronta) {
    ses.setPermissionRequestHandler((_wc, p, ok) => ok(permissaoDoSite(p)))
    ses.setPermissionCheckHandler((_wc, p) => permissaoDoSite(p))
    ses.on('will-download', (e) => e.preventDefault())
    sessaoContasPronta = true
  }
  return ses
}
const navegador = criarNavegador({
  criarView: () => {
    if (!janelaPrincipal) throw new Error('sem-janela')
    sessaoContas()
    const v = new WebContentsView({ webPreferences: { partition: PARTICAO_CONTAS, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, devTools: false } })
    const wc = v.webContents
    menuDoBotaoDireito(wc)
    wc.setWindowOpenHandler(({ url }) => {
      if (urlPermitida(url)) void wc.loadURL(url).catch(() => {})
      else if (/^https:\/\//.test(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    janelaPrincipal.contentView.addChildView(v)
    return {
      loadURL: (u) => { void wc.loadURL(u).catch(() => {}) },
      setBounds: (b) => v.setBounds(b),
      setVisible: (sim) => v.setVisible(sim),
      on: (n, f) => wc.on(n, f),
      voltar: () => { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack() },
      recarregar: () => wc.reload(),
      capturar: async () => (await wc.capturePage()).toPNG(),
      // Ler o código do Supabase sozinho (04/12/2026): só o endereço e o texto visível da página; nada é escrito nela.
      url: () => { try { return wc.getURL() } catch { return '' } },
      lerTexto: async () => { try { return String(await wc.executeJavaScript('document.body ? document.body.innerText.slice(0, 6000) : ""', false)) } catch { return '' } },
      inserirCSS: (css) => { void wc.insertCSS(String(css)).catch(() => {}) },
      destruir: () => { try { janelaPrincipal?.contentView.removeChildView(v) } catch { /* janela já fechou */ } wc.close() },
    }
  },
  avisar: (d) => { if (janelaPrincipal && !janelaPrincipal.isDestroyed()) janelaPrincipal.webContents.send('atlas:navegador:pagina', d) },
  abrirFora: (u) => { if (/^https:\/\//.test(u)) void shell.openExternal(u) },
  logadoNoGithub: async () => (await sessaoContas().cookies.get({ url: 'https://github.com', name: 'logged_in' })).some((c) => c.value === 'yes'),
})
handle('atlas:navegador:abrir', (conta, b, jaTem) => navegador.abrir(String(conta), b, jaTem === true))
handle('atlas:navegador:posicionar', (b) => navegador.posicionar(b))
handle('atlas:navegador:mostrar', (sim) => navegador.mostrar(sim === true))
handle('atlas:navegador:voltar', () => navegador.voltar())
handle('atlas:navegador:recarregar', () => navegador.recarregar())
handle('atlas:navegador:fora', (conta, jaTem) => navegador.abrirNoComputador(String(conta), jaTem === true))
handle('atlas:navegador:pronta', (conta) => navegador.pronta(String(conta)))
handle('atlas:navegador:fechar', () => navegador.fechar())
handle('atlas:navegador:guia', (guia, b) => navegador.abrirGuia(String(guia), b))
handle('atlas:navegador:guiaFora', (guia) => navegador.abrirGuiaNoComputador(String(guia)))

// Ligar as contas a este computador (C1Contas). A tela recebe só o código e o estado; o endereço vem da CLI e é conferido aqui.
// Só a ferramenta que o passo usa (a da Expo, pesada, nunca trava a Vercel). function: usada antes desta linha (hoisting).
async function garantirFerramentas(nomes = ['vercel']) { if (!contasCli.ferramentasProntas(nomes) && !(await contasCli.instalarFerramentas(nomes))) throw new Error('ferramentas-indisponiveis') }
handle('atlas:planilha:ler', (pasta, nome) => planilhaObra.ler(String(pasta), String(nome)))
handle('atlas:planilha:entender', (pasta, fala) => planilhaObra.entender(String(pasta), fala === undefined || fala === null ? undefined : String(fala)))
handle('atlas:planilha:levar', (pasta, sim) => planilhaObra.levarDados(String(pasta), sim === true))
handle('atlas:planilha:relato', (pasta) => planilhaObra.relato(String(pasta)))
handle('atlas:contas:situacao', () => contasCli.situacao())
handle('atlas:contas:estado', (conta) => contasCli.estado(String(conta)))
// Igor (27/12/2026): o site ao lado foi parar em "criar conta", em branco. A página do código abre de novo, com o mesmo código.
const paginaDoCodigo = {}
handle('atlas:contas:abrirCodigo', (conta, b) => {
  const u = paginaDoCodigo[String(conta)]
  if (!u) throw new Error('sem-codigo')
  return navegador.abrirEndereco(u, b)
})
handle('atlas:contas:ligar', async (conta, b) => {
  const c = String(conta)
  if (c === 'hosp') await garantirFerramentas()
  const r = await contasCli.ligar(c)
  paginaDoCodigo[c] = r.url
  // Pedido pelo celular (retângulo vazio): o site abre no celular da pessoa, não ao lado do notebook.
  if (b && b.width > 0 && b.height > 0) { try { await navegador.abrirEndereco(r.url, b) } catch { /* sem painel ao lado: a tela oferece abrir no navegador do computador */ } }
  return { codigo: r.codigo }
})
handle('atlas:contas:siteFora', (conta) => {
  const u = { github: 'https://github.com/login/device', hosp: 'https://vercel.com/device', supabase: 'https://supabase.com/dashboard/account/tokens', fly: 'https://fly.io/dashboard/personal/tokens', asaas: 'https://www.asaas.com/', stripe: 'https://dashboard.stripe.com/apikeys' }[String(conta)]
  if (u) void shell.openExternal(u)
})
handle('atlas:contas:abrirChaves', (b) => navegador.abrirEndereco('https://supabase.com/dashboard/account/tokens', b))
// Entrar no Supabase sem criar chave (Luiz, 03/12/2026): o mesmo login automático da ferramenta oficial. A página abre no site
// ao lado (ou no navegador do computador, sem `b`); a pessoa digita só o código curto que o site mostra.
const supabaseLogin = require('./adaptadores/supabase-login.cjs').criarSupabaseLogin({ guardarChave: (c) => contasCli.guardarChaveSupabase(c) })
// O cliente só entra na conta (Luiz, 04/12/2026): com o site aberto DENTRO do Atlas, o leitor olha a página, acha o código curto
// e confirma sozinho. O campo do código continua na tela como reserva (e é o caminho quando o site abre no navegador do computador).
let leitorSupabase = null
handle('atlas:contas:supabaseEntrar', async (b) => {
  const { url } = supabaseLogin.iniciar()
  const { criarLeitorDeCodigo } = require('./adaptadores/supabase-login.cjs')
  const dentro = b && typeof b === 'object' && Number.isFinite(Number(b.width))
  const observar = (u, texto) => leitor.olhar(u, texto)
  // Entrou e o Supabase levou para o painel: o Atlas abre de novo a página do código (a mesma entrada, que vale 15 minutos).
  leitorSupabase = criarLeitorDeCodigo({ confirmar: (c) => supabaseLogin.confirmar(c), aoLigar: () => {}, voltar: () => { if (dentro) void navegador.abrirEndereco(url, b, { observar }).catch(() => {}) } })
  const leitor = leitorSupabase
  if (dentro) await navegador.abrirEndereco(url, b, { observar })
  else await shell.openExternal(url)
})
// A tela pergunta de 2 em 2 segundos se o Atlas já ligou sozinho (só um sim ou não guardado aqui; não chama serviço nenhum).
handle('atlas:contas:supabaseSozinho', () => (leitorSupabase ? leitorSupabase.situacao() : { ligado: false }))
handle('atlas:contas:supabaseEndereco', () => supabaseLogin.iniciar().url)
handle('atlas:contas:supabaseCodigo', async (codigo) => { const r = await supabaseLogin.confirmar(String(codigo ?? '').slice(0, 80)); if (r && r.ok) copiarChavesNoArDepois(); return r })
// GitHub por chave (26/12/2026): vem do celular, trancada, também com o computador desligado na hora em que a pessoa mandou.
handle('atlas:contas:chaveGithub', async (chave) => contasCli.guardarChaveGithub(String(chave ?? '')))
// Fly.io (29/11/2026): o cartão e a chave abrem no mesmo site ao lado; o endereço é fixo aqui, a tela só diz qual página.
handle('atlas:contas:abrirFly', (pagina, b) => {
  const u = { cartao: 'https://fly.io/dashboard/personal/billing', chave: 'https://fly.io/dashboard/personal/tokens' }[String(pagina)]
  if (!u) throw new Error('pagina-invalida')
  return navegador.abrirEndereco(u, b)
})
handle('atlas:contas:chaveFly', async (chave) => contasCli.guardarChaveFly(String(chave ?? '')))
// Vercel por chave (Luiz, 11/12/2026 20h36): a página das chaves abre ao lado (endereço fixo aqui); a chave vai ao cofre.
handle('atlas:contas:abrirVercel', (b) => navegador.abrirEndereco('https://vercel.com/account/settings/tokens', b))
handle('atlas:contas:chaveVercel', async (chave) => { const r = await contasCli.guardarChaveVercel(String(chave ?? '')); if (r && r.ok) copiarChavesNoArDepois(); return r })
// Pagamento (30/11/2026): a pessoa cola a chave do Stripe ou do Asaas; o gateway sai do começo dela. Endereços fixos aqui.
handle('atlas:contas:chavePagamento', async (chave) => pagamentoObra.guardarChave(String(chave ?? '')))
handle('atlas:contas:pagamento', () => pagamentoObra.situacao())
handle('atlas:contas:abrirPagamento', (gateway, b) => {
  const u = { asaas: 'https://www.asaas.com/', stripe: 'https://dashboard.stripe.com/apikeys' }[String(gateway)]
  if (!u) throw new Error('pagina-invalida')
  return navegador.abrirEndereco(u, b)
})
// Resend: chave, domínio e verificação. Quando o domínio verifica, liga os e-mails de todas as obras já publicadas.
handle('atlas:resend:situacao', () => resend.situacao())
handle('atlas:resend:guardarChave', (chave) => resend.guardarChave(String(chave ?? '')))
handle('atlas:resend:escolherDominio', async (dominio) => { const s = await resend.escolherDominio(String(dominio ?? '')); vigiarResend(); return s })
handle('atlas:resend:conferir', () => conferirResend())
handle('atlas:resend:abrirChaves', (b) => navegador.abrirEndereco('https://resend.com/api-keys', b))
handle('atlas:resend:dominiosNaVercel', () => resend.dominiosNaVercel())
handle('atlas:resend:ligarPelaVercel', async (dominio) => { const s = await resend.ligarPelaVercel(String(dominio ?? '')); vigiarResend(); return s })
handle('atlas:resend:nomeLivre', (nome) => resend.nomeLivre(String(nome ?? '')))
// Tudo abre no Atlas (Luiz, 28/11/2026): compra na Vercel e Registro.br no navegador lateral, nunca em outra janela.
handle('atlas:resend:abrirSite', (destino, b, termo) => {
  const t = String(termo ?? '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 80)
  const url = destino === 'vercel-comprar' ? `https://vercel.com/domains${t ? `?q=${encodeURIComponent(t)}` : ''}` : destino === 'registro' ? 'https://registro.br/painel/' : null
  if (!url) throw new Error('destino-invalido')
  return navegador.abrirEndereco(url, b)
})
async function ligarEmailsDasObras() {
  for (const o of await obras.listar().catch(() => [])) { try { await noAr.ligarEmails(o.pasta || o) } catch { /* tenta na próxima publicação */ } }
}
async function conferirResend() {
  const s = await resend.conferir()
  if (s.estado === 'verificado') { pararVigiaResend(); if (s.virouVerificado) await ligarEmailsDasObras() }
  return s
}
let vigiaResend = null
function pararVigiaResend() { if (vigiaResend) { clearInterval(vigiaResend); vigiaResend = null } }
function vigiarResend() {
  if (vigiaResend) return
  vigiaResend = setInterval(() => { void conferirResend().catch(() => {}) }, 60_000)
}
// Ao abrir: domínio esperando confirmação => continua conferindo de minuto em minuto ("pode fechar o Atlas").
app.whenReady().then(async () => { try { const s = await resend.situacao(); if (s.ligado && s.estado === 'esperando') vigiarResend() } catch { /* sem Resend */ } })
handle('atlas:contas:chaveSupabase', async (chave) => { const r = await contasCli.guardarChaveSupabase(String(chave ?? '')); if (r && r.ok) copiarChavesNoArDepois(); return r })
handle('atlas:contas:cancelar', (conta) => contasCli.cancelar(String(conta)))
// Conta religada (27/11/2026): fecha as travas "conta desligada" das contas que voltaram e a obra parada por elas continua sozinha.
handle('atlas:contas:daObra', (pasta) => contaGithubDa(String(pasta)))
handle('atlas:contas:aposLigar', async (pasta) => {
  pasta = String(pasta)
  const s = await contasCli.situacao()
  const ligados = [s.github.ligado && 'github', s.hosp.ligado && 'vercel', s.supabase.ligado && 'supabase', s.fly && s.fly.ligado && 'fly'].filter(Boolean)
  const servicos = await ocorrencias.fecharContas(pasta, ligados)
  if (!servicos.length) return { servicos: [], continuou: false }
  let continuou = false
  try { continuou = await painel.retomarAposConta(pasta, servicos) } catch { continuou = false }
  return { servicos, continuou }
})

// Fichas de trava (T1Travas): site fixo de cada trava e "deixar público até o GitHub voltar" (só depois da confirmação na tela).
// De hora em hora (e ao abrir), obra que ficou pública volta para privado sozinha quando a trava do GitHub fecha.
const travasAcoes = criarTravasAcoes({ raiz: obras.raiz(), rodarGh: (args, cwd) => rodarProcesso(comandoGh(envMinimo()), args, { env: envMinimo(), cwd, timeoutMs: 30_000 }) })
handle('atlas:travas:site', (tipo, b) => { const u = SITE_DA_TRAVA[String(tipo)]; if (!u) throw new Error('trava-invalida'); return navegador.abrirEndereco(u, b) })
handle('atlas:travas:siteFora', (tipo) => { const u = SITE_DA_TRAVA[String(tipo)]; if (u) void shell.openExternal(u) })
handle('atlas:travas:publico', (pasta) => travasAcoes.deixarPublico(String(pasta)))
handle('atlas:travas:ehPublico', (pasta) => travasAcoes.publico(String(pasta)))
// O notebook é o canteiro (TP1Tampa): a tampa na tomada vira "não fazer nada" com o clique da pessoa e volta ao normal quando
// nenhuma obra está em construção (todas com o PLAN em 100% ou sem obra).
const powercfg = require('node:path').join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'powercfg.exe')
// Primeiro uso: o Atlas prepara o computador (Node, Git, GitHub, Claude Code e a pasta das obras), sem senha de administrador.
// Mac (M47): sempre por aqui. Windows (Elias, 02/12/2026): o instalador tenta pelo winget; o que faltar, o Atlas termina ao abrir.
// (O nome "prepararMac" dos canais ficou por compatibilidade com a tela; vale para os dois.)
const depsPreparar = {
  dadosApp: app.getPath('userData'), home: os.homedir(),
  baixar: async (url) => { const r = await fetch(url, { headers: { 'User-Agent': 'Atlas', Accept: '*/*' }, redirect: 'follow' }); if (!r.ok) throw new Error(`http-${r.status}`); return Buffer.from(await r.arrayBuffer()) },
  rodar: (cmd, args, { timeoutMs, pathExtra } = {}) => rodarProcesso(cmd, args, { env: envMinimo(pathExtra ? { PATH: `${pathExtra}${path.delimiter}${process.env.PATH || ''}` } : {}), timeoutMs }),
}
const prepararMac = process.platform === 'darwin' ? require('./adaptadores/preparar-mac.cjs').criarPrepararMac(depsPreparar)
  : process.platform === 'win32' ? require('./adaptadores/preparar-windows.cjs').criarPrepararWindows(depsPreparar) : null
handle('atlas:prepararMac:estado', () => (prepararMac ? prepararMac.estado() : null))
handle('atlas:prepararMac:iniciar', () => (prepararMac ? prepararMac.preparar() : null))
// Revisão Mac x Windows (28/11/2026; Windows também desde 02/12/2026): o Atlas já instalado confere sozinho ao abrir (30 s depois,
// em segundo plano) e repõe o que sumiu ou o que o instalador não terminou. Só depois da 1ª instalação (a pasta das obras já existe).
if (prepararMac && app.isPackaged) app.whenReady().then(() => {
  if (!require('node:fs').existsSync(require('node:path').join(os.homedir(), 'Atlas', 'Obras'))) return
  setTimeout(() => { void Promise.resolve(prepararMac.preparar()).catch(() => {}) }, 30_000).unref?.()
})
const tampa = criarTampa({ dadosApp: app.getPath('userData'), rodar: (args) => rodarProcesso(powercfg, args, { env: envMinimo(), timeoutMs: 15_000 }) })
handle('atlas:tampa:ajustada', () => tampa.ajustada())
handle('atlas:tampa:ajustar', () => tampa.ajustar())
// Luiz (25/12/2026): o Atlas não conseguiu ajustar; abre a tela do Windows "Escolher a função do fechamento da tampa" (argumentos fixos).
handle('atlas:tampa:abrirConfiguracao', () => {
  if (process.platform !== 'win32') return
  const exe = require('node:path').join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'control.exe')
  require('node:child_process').spawn(exe, ['/name', 'Microsoft.PowerOptions', '/page', 'pageGlobalSettings'], { detached: true, stdio: 'ignore', windowsHide: false }).unref()
})
const { lerPlanoDoTexto } = require('./adaptadores/painel.cjs')
const algumaObraEmConstrucao = async () => {
  for (const p of await obras.listar()) {
    try { const t = require('node:fs').readFileSync(require('node:path').join(obras.raiz(), p, 'PLAN.md'), 'utf8'); if (lerPlanoDoTexto(t).pct < 100) return true } catch { /* sem PLAN: obra ainda não começou */ }
  }
  return false
}
const revisarTravas = () => {
  void obras.listar().then((l) => travasAcoes.revisar(l)).catch(() => {})
  if (tampa.ajustada()) void algumaObraEmConstrucao().then((sim) => { if (!sim) return tampa.restaurar() }).catch(() => {})
}
setTimeout(revisarTravas, 15_000)
setInterval(revisarTravas, 60 * 60 * 1000).unref()

// Ao fechar: derruba a linha de produção e o canteiro que o Atlas subiu (o PLAN guarda o ponto; Retomar religa depois). O kit é apagado.
// Faixa "Nova versão" no topo (NovaVersao.tsx): a tela só recebe o número da versão já baixada e conferida, e pede "atualizar agora".
// (O atualizador é criado lá no começo do arquivo, antes de todo o resto.)
handle('atlas:atualizacao:pronta', () => (atualizaAqui ? (atualizador.pronta()?.versao ?? null) : null))
handle('atlas:atualizacao:situacao', () => (atualizaAqui ? atualizador.ultima() : null))
handle('atlas:atualizacao:andamento', () => (atualizaAqui ? atualizador.andamento() : null))
handle('atlas:atualizacao:procurar', async () => { if (!atualizaAqui) return { estado: 'atual', versaoAtual: app.getVersion() }; const r = await atualizador.verificarEBaixar(); return atualizador.ultima() ?? { ...r, versaoAtual: app.getVersion() } })
// Luiz (27/12/2026 21h27): atualizar no meio cortou uma publicação. Publicando, espera e atualiza sozinho quando terminar.
let atualizarDepois = null
const instalarVersao = () => atualizador.instalarAgora(() => setTimeout(() => app.quit(), 300))
handle('atlas:atualizacao:instalar', () => {
  if (!atualizaAqui) return false
  if (!noAr.publicando()) return instalarVersao()
  atualizarDepois ??= setInterval(() => { if (!noAr.publicando()) { clearInterval(atualizarDepois); atualizarDepois = null; instalarVersao() } }, 10_000)
  throw new Error('publicando-agora')
})

app.on('before-quit', () => { contasCli.encerrar(); construcao.encerrar(); painel.encerrar(); kit.descartarTudo() })
// M96: fechar o Atlas ou o computador indo dormir: guarda o estado das obras no GitHub, para a nuvem continuar do ponto certo.
const guardarEstadoDasObras = () => { void obras.listar().then((ps) => vezDaObra.guardar(ps)).catch(() => {}) }
app.on('before-quit', guardarEstadoDasObras)
// M96: com a nuvem escolhida e o Claude autorizado, cada obra que já está no GitHub ganha as duas chaves no cofre do GitHub dela
// (sem clique nenhum). Uma obra por vez; a que falhar tenta de novo na próxima volta.
const ligarNuvemDasObras = async () => {
  if (!nuvemLigada() || !(await nuvemCfg.claudeAutorizado())) return
  for (const pasta of await obras.listar().catch(() => [])) {
    let dir; try { dir = dirDaObraVez(pasta) } catch { continue }
    const repo = repoDaPasta(dir)
    if (!repo) continue
    if (nuvemCfg.obraLigada(dir)) { if (await nuvemCfg.faltaCopiar(dir).catch(() => false)) await nuvemCfg.copiarChavesNoAr([dir]).catch(() => 0); continue }
    try { await nuvemCfg.ligarObra(dir, repo, String(pasta)); erroAoLigar.delete(String(pasta)) } catch (e) { erroAoLigar.set(String(pasta), String((e && e.message) || 'desconhecido')) /* tenta na próxima volta */ }
  }
}
// Luiz (18/12/2026, obra APV do João): a ligação falhava calada. Guarda o último motivo por obra e diz em que pé está, para o Atlas avisar.
const erroAoLigar = new Map()
async function situacaoDaNuvemDaObra(pasta) {
  let dir = null; try { dir = dirDaObraVez(String(pasta)) } catch { dir = null }
  const repo = dir ? repoDaPasta(dir) : null
  const app = nuvemLigada() && repo ? await nuvemCfg.appInstalado().then((a) => (a ? a.app_instalado === true : null), () => null) : null
  return situacaoDaLigacao({ nuvemEscolhida: nuvemLigada(), temRepo: !!repo, ligada: !!(dir && nuvemCfg.obraLigada(dir)), claudeAutorizado: await nuvemCfg.claudeAutorizado(), appInstalado: app, erro: erroAoLigar.get(String(pasta)) ?? null })
}
handle('atlas:nuvem:ligacao', (pasta) => situacaoDaNuvemDaObra(String(pasta)))
// Saúde das obras e onde o cliente trava (Luiz, 18/12/2026; canvas AdminSaude e AdminFunil): o retrato de cada obra para o admin,
// por regra fixa (saude-obra.cjs). A situação da nuvem aqui não consulta o GitHub (roda para todas as obras a cada meia hora).
const retratos = require('./adaptadores/saude-obra.cjs').criarRetratos({ raiz: obras.raiz(), arquivoVistos: path.join(app.getPath('userData'), 'saude-vistos.json') })
handle('atlas:obras:retrato', async (pasta, esperandoDesde) => {
  pasta = String(pasta)
  let nuvem = null
  try {
    const dir = dirDaObraVez(pasta)
    const repo = repoDaPasta(dir)
    nuvem = situacaoDaLigacao({ nuvemEscolhida: nuvemLigada(), temRepo: !!repo, ligada: nuvemCfg.obraLigada(dir), claudeAutorizado: await nuvemCfg.claudeAutorizado(), appInstalado: null, erro: erroAoLigar.get(pasta) ?? null }).situacao
  } catch { nuvem = null }
  let noar = null
  try { const e = noAr.estado(pasta); if (e && e.fase === 'erro' && e.erro) noar = { fase: 'erro', motivo: String(e.erro.motivo || '') } } catch { noar = null }
  const etapas = retratos.etapas(pasta)
  // Obra que ainda não começou não tem GitHub nem nuvem para ligar: não é alerta.
  if (!etapas.comecar && (nuvem === 'sem-github' || nuvem === 'ligando')) nuvem = null
  return { etapas, alertas: retratos.alertas(pasta, { nuvem, erroNuvem: erroAoLigar.get(pasta) ?? null, noar, esperandoDesde: typeof esperandoDesde === 'string' ? esperandoDesde : null }), versao: app.getVersion() }
})
handle('atlas:nuvem:ligarAgora', async (pasta) => {
  let dir; try { dir = dirDaObraVez(String(pasta)) } catch { return situacaoDaNuvemDaObra(String(pasta)) }
  const repo = repoDaPasta(dir)
  if (nuvemLigada() && repo && !nuvemCfg.obraLigada(dir) && (await nuvemCfg.claudeAutorizado())) {
    try { await nuvemCfg.ligarObra(dir, repo, String(pasta)); erroAoLigar.delete(String(pasta)) } catch (e) { erroAoLigar.set(String(pasta), String((e && e.message) || 'desconhecido')) }
  }
  return situacaoDaNuvemDaObra(String(pasta))
})
// Conta ligada ou chave trocada (Vercel/Supabase): a chave nova vai para o cofre do GitHub das obras já ligadas (com a licença do dono).
const copiarChavesNoArDepois = () => {
  if (!nuvemLigada() || !nuvemCfg.config().noar) return
  void obras.listar().then((ps) => nuvemCfg.copiarChavesNoAr(ps.map((p) => { try { return dirDaObraVez(p) } catch { return null } }).filter(Boolean))).catch(() => 0)
}
setTimeout(() => { void ligarNuvemDasObras().catch(() => {}) }, 45_000).unref()
setInterval(() => { void ligarNuvemDasObras().catch(() => {}) }, 5 * 60_000).unref()
setInterval(guardarEstadoDasObras, 5 * 60_000).unref() // pedidos de mudança e o diário novos chegam à nuvem em até 5 minutos (sem mudança, nada sobe)
app.whenReady().then(() => { try { require('electron').powerMonitor.on('suspend', guardarEstadoDasObras) } catch { /* sem powerMonitor */ } })
kit.descartarTudo() // sobra de uma queda anterior

// O computador é o canteiro: durante a obra ele não pode dormir.
handle('atlas:sono', (ligado) => {
  if (ligado && bloqueio === null) bloqueio = powerSaveBlocker.start('prevent-app-suspension')
  if (!ligado && bloqueio !== null) { powerSaveBlocker.stop(bloqueio); bloqueio = null }
})

function abrir() {
  // Sem o menu padrão do Electron (File, Edit, View, Window): o cliente é leigo e o app tem o próprio menu lateral.
  // No Mac (M46) o menu fica, mínimo: sem ele Cmd+C, Cmd+V, Cmd+Q e Cmd+W param de funcionar.
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
  // Decisão do Luiz (26/11/2026): o Atlas NÃO abre junto com o Windows/Mac; abre só quando o cliente clica no ícone. O false
  // também desfaz o registro das versões anteriores (que abriam sozinhas). Com obra em andamento, a tela inicial é Retomar (F12).
  app.setLoginItemSettings({ openAtLogin: false })
  // Microfone liberado só para o próprio app (tudo pode ser falado).
  // Só a página do próprio app (file:// dentro de dist-app) recebe o microfone; iframes/outras origens não.
  const origemDoApp = require('node:url').pathToFileURL(path.join(__dirname, '..', 'dist-app') + path.sep).href
  const doApp = (url) => typeof url === 'string' && url.startsWith(origemDoApp)
  session.defaultSession.setPermissionRequestHandler((wc, permissao, ok, detalhes) => ok(permissaoDoApp(permissao) && doApp(wc.getURL()) && doApp((detalhes && detalhes.requestingUrl) || wc.getURL())))
  session.defaultSession.setPermissionCheckHandler((wc, permissao, origem) => permissaoDoApp(permissao) && doApp((wc && wc.getURL()) || '') && String(origem).startsWith('file://'))
  const janela = new BrowserWindow({
    // Luiz (03/12/2026): sempre maximizado. Nasce escondida e aparece já ocupando a tela (sem piscar no tamanho pequeno);
    // 1100 × 780 fica como o tamanho ao "restaurar" pelo botão da janela.
    width: 1100, height: 780, show: false, backgroundColor: '#141619', title: 'Atlas', icon: path.join(__dirname, 'icone.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  janela.once('ready-to-show', () => { janela.maximize(); janela.show() })
  // Garantia: se a página demorar (computador lento), a janela aparece mesmo assim em 8 s, maximizada.
  setTimeout(() => { if (!janela.isDestroyed() && !janela.isVisible()) { janela.maximize(); janela.show() } }, 8000).unref()
  janelaPrincipal = janela
  janela.on('closed', () => { navegador.fechar(); janelaPrincipal = null })
  janela.on('focus', () => janela.webContents.setBackgroundThrottling(true)) // o motor pode ter tirado o modo lento (motor-celular.cjs)
  // Links e janelas novas nunca abrem dentro do app nem fora da allowlist.
  // Links novos nunca abrem DENTRO do app. Os poucos permitidos (WhatsApp, o endereço do sistema, sites oficiais: linkParaFora)
  // vão para o navegador do computador; o resto é ignorado (Rafael, 28/11/2026: o WhatsApp e o "Abrir o sistema" não abriam).
  janela.webContents.setWindowOpenHandler(({ url }) => {
    const fora = require('./seguro-puro.cjs').linkParaFora(url)
    if (fora) void shell.openExternal(fora).catch(() => {})
    return { action: 'deny' }
  })
  menuDoBotaoDireito(janela.webContents)
  janela.webContents.on('will-navigate', (ev) => ev.preventDefault())
  janela.loadFile(path.join(__dirname, '..', 'dist-app', 'index.html'))
}

// Mac: fora de Aplicativos (dentro do .dmg/Downloads) a atualização não instala; muda para lá e reabre (plataforma.cjs).
app.whenReady().then(async () => {
  if (require('./plataforma.cjs').irParaAplicativos(app)) return
  // Luiz, 11/12/2026 09h53: ao abrir pelo ícone, confere, baixa e instala a versão nova antes de abrir (abertura.cjs).
  if (!atualizaAqui) return abrir()
  const tela = require('./tela-atualizando.cjs').criarTelaAtualizando({ BrowserWindow })
  app.on('before-quit', () => tela.liberar())
  const r = await require('./adaptadores/abertura.cjs').atualizarAoAbrir({ atualizador, tela, sair: () => app.quit() }).catch(() => 'abrir')
  if (r === 'abrir') { abrir(); tela.fecharAgora() }
})
// Domínios que ainda esperam a troca no Registro.br: volta a vigiar ao abrir o Atlas.
app.whenReady().then(async () => { try { dominio.retomar((await obras.listar()).map((o) => o.pasta || o)) } catch { /* sem obras = nada a vigiar */ } })
// Vigia da cota: 20 s depois de abrir (o app pode ter sido ligado com o Windows) e a cada 2 min; só obras paradas POR COTA.
setTimeout(() => { const v = () => cota.vigiar().catch(() => {}); v(); setInterval(v, 120_000).unref() }, 20_000).unref()
setTimeout(() => { const v = () => vigia.rodada().catch(() => {}); v(); setInterval(v, 60_000).unref() }, 30_000).unref()
// M96: batida de ponto da vez das obras rodando (a cada minuto); a que perdeu a vez para a nuvem é parada e volta pelo vigia.
setInterval(() => { void vezDaObra.bater(construcao.linha.rodandoTodas(), (pasta) => construcao.linha.perdeuVez(pasta)).catch(() => {}) }, 60_000).unref()
aoFimDaLinha = (_pasta, motivo) => { if (motivo === 'precisa-voce') setTimeout(() => { void vigia.parouAgora().catch(() => {}) }, 300).unref(); if (motivo === 'concluiu') setTimeout(() => { void vigia.rodada().catch(() => {}) }, 15_000).unref() }
// Histórico da obra sempre em dia, com a tela aberta ou não (27/11/2026): a cada minuto o cronograma de cada obra anota a hora
// em que cada etapa foi entregue. Antes, a hora só era anotada quando alguém abria a aba, e o Desempenho saía com números errados.
setTimeout(() => {
  const anotar = async () => { for (const pasta of await obras.listar().catch(() => [])) { try { await painel.cronograma(pasta) } catch { /* obra sem plano ainda */ } } }
  void anotar(); setInterval(() => { void anotar() }, 60_000).unref()
}, 40_000).unref()
app.on('window-all-closed', () => app.quit())

// Chegou até aqui: o Atlas abriu. Daqui em diante, um erro segue o caminho normal do Electron (o socorro só vale ao abrir).
socorro.inicioOk()
process.removeListener('uncaughtException', erroAoAbrir)
