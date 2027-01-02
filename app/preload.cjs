// Preload do app Atlas: a ÚNICA ponte entre a tela (renderer) e o processo principal.
//
// O QUE FAZ: expõe window.atlasDesktop (contextIsolation ligado, sandbox ligado, SEM nodeIntegration). Só os namespaces
// que o front usa (src/app/ponte.ts): cofre, servidor, pagamento, arquivos, obras, claude, modos, construcao, painel, retomar, estilo, prototipo, batismo, nomes, posobra, cota, ocorrencias, celular, importar, ajuda, casos, publicar, kit, atualizacao, ideia, navegador, contas, ligarContas, travas, planilha, tampa. Todo argumento vira String/boolean aqui e é
// revalidado de novo no processo principal (main.cjs); o renderer nunca recebe caminho de origem, módulo Node nem Electron.
//
// COMO TESTAR (Windows): `npx electron app/main.cjs`, abrir as ferramentas do desenvolvedor e digitar `window.atlasDesktop`:
// deve listar só argv, cofre, hashComputador, descricaoComputador, impedirSono, arquivos, obras, claude, modos, construcao, painel, retomar, estilo, prototipo, batismo, nomes, posobra, ... (ver a lista acima, inclui ajuda, casos, publicar, kit). `typeof require` = 'undefined'.
'use strict'
const { contextBridge, ipcRenderer } = require('electron')

// O Electron embrulha o erro do processo principal ("Error invoking remote method 'x': Error: codigo-do-erro"); a tela compara o
// código puro (ex.: 'zip-bomba', 'ja-recebido'), então devolvemos só ele. Mensagem que não é um código simples passa como veio.
const chamar = async (canal, ...args) => {
  try { return await ipcRenderer.invoke(canal, ...args) } catch (e) {
    const m = /Error: ([a-z0-9][a-z0-9-]{0,60})\s*$/.exec(String((e && e.message) || ''))
    throw new Error(m ? m[1] : String((e && e.message) || 'falhou'))
  }
}

// Só o que o front precisa; nada de Node exposto.
contextBridge.exposeInMainWorld('atlasDesktop', {
  area: { ler: () => chamar('atlas:area:ler') },
  argv: ipcRenderer.sendSync('atlas:argv'),
  plataforma: process.platform === 'darwin' ? 'mac' : 'windows', // M46: as telas usam as palavras do computador do cliente
  // M47: primeiro uso no Mac (o Atlas prepara o computador). No Windows não existe (o instalador já fez).
  ...(process.platform === 'darwin' || process.platform === 'win32' ? { prepararMac: { estado: () => chamar('atlas:prepararMac:estado'), iniciar: () => chamar('atlas:prepararMac:iniciar') } } : {}),
  cofre: {
    guardar: (c, v) => chamar('atlas:cofre:guardar', String(c), String(v)),
    ler: (c) => chamar('atlas:cofre:ler', String(c)),
    apagar: (c) => chamar('atlas:cofre:apagar', String(c)),
  },
  hashComputador: () => chamar('atlas:hash'),
  descricaoComputador: () => chamar('atlas:descricao'),
  impedirSono: (ligado) => chamar('atlas:sono', !!ligado),
  // Faixa "Nova versão" no topo: só o número da versão pronta e o pedido de atualizar agora (fecha, instala e reabre).
  atualizacao: { pronta: () => chamar('atlas:atualizacao:pronta'), instalar: () => chamar('atlas:atualizacao:instalar'), situacao: () => chamar('atlas:atualizacao:situacao'), procurar: () => chamar('atlas:atualizacao:procurar'), andamento: () => chamar('atlas:atualizacao:andamento') },
  // Compra de dentro do app: o processo principal só abre a página de pagamento da Stripe.
  pagamento: { abrir: (url) => chamar('atlas:pagamento:abrir', String(url)) },
  // M82: o app pronto que é do cliente vira uma obra nova (o processo principal busca os arquivos no servidor e grava).
  appsProntos: { montar: (segmento, nome) => chamar('atlas:prontos:montar', String(segmento), String(nome)), enviar: (pasta, segmento) => chamar('atlas:prontos:enviar', String(pasta), String(segmento)) },
  // Código do link de instalação chegando com o app já aberto (atlas://ativar?t=...): o processo principal valida e avisa a tela.
  aoAbrirObra: (aviso) => { const ouvir = (_e, o) => { if (typeof aviso === 'function' && o && typeof o.pasta === 'string') aviso({ pasta: String(o.pasta), nome: String(o.nome || '') }) }; ipcRenderer.on('atlas:abrirObra', ouvir); return () => ipcRenderer.removeListener('atlas:abrirObra', ouvir) },
  aoReceberLink: (aviso) => { ipcRenderer.on('atlas:link', (_e, t) => { if (typeof aviso === 'function') aviso(String(t)) }) },
  // Chamadas ao servidor de licenças pelo processo principal (a tela em file:// é barrada pelo CORS). Rota e cabeçalhos são revalidados lá.
  servidor: {
    postar: (rota, corpo, cabecalhos) => chamar('atlas:servidor:postar', String(rota), corpo, cabecalhos),
  },
  arquivos: {
    escolher: (tipo) => chamar('atlas:arquivos:escolher', String(tipo)),
    guardar: (pasta, destino, token) => chamar('atlas:arquivos:guardar', String(pasta), String(destino), String(token)),
    guardarDocumento: (pasta, nome, base64) => chamar('atlas:arquivos:guardarDocumento', String(pasta), String(nome), String(base64)),
    guardarImagem: (pasta, nome, dataUrl, destino) => chamar('atlas:arquivos:guardarImagem', String(pasta), String(nome), String(dataUrl), destino === 'posobra/prints' ? 'posobra/prints' : undefined),
  },
  obras: {
    // raiz() é síncrona na porta; o valor é fixo (home\Atlas\Obras), então lemos uma vez.
    raiz: (() => { const r = ipcRenderer.sendSync('atlas:obras:raiz'); return () => r })(),
    listar: () => chamar('atlas:obras:listar'),
    criarSubpasta: (nome, opcoes) => chamar('atlas:obras:criar', String(nome), opcoes && opcoes.origem ? { origem: { de: String(opcoes.origem.de), em: String(opcoes.origem.em) } } : undefined),
    abrirPasta: () => chamar('atlas:obras:abrir'),
    situacao: (pasta) => chamar('atlas:obras:situacao', String(pasta)),
    retrato: (pasta, esperandoDesde) => chamar('atlas:obras:retrato', String(pasta), esperandoDesde ? String(esperandoDesde) : null),
    excluir: (pasta) => chamar('atlas:obras:excluir', String(pasta)),
    exportar: (pasta) => chamar('atlas:obras:exportar', String(pasta)),
    receber: () => chamar('atlas:obras:receber'),
  },
  claude: {
    abrirLogin: () => chamar('atlas:claude:login'),
    abrirSite: (alvo) => chamar('atlas:claude:site', String(alvo)),
    estado: () => chamar('atlas:claude:estado'),
    renovarConexao: () => chamar('atlas:claude:renovar'),
  },
  modos: {
    ler: (pasta) => chamar('atlas:modos:ler', String(pasta)),
    gravar: (pasta, modo) => chamar('atlas:modos:gravar', String(pasta), String(modo)),
  },
  retomar: {
    obraEmAndamento: () => chamar('atlas:retomar:andamento'),
    paradas: () => chamar('atlas:retomar:paradas'),
    continuar: (obra) => chamar('atlas:retomar:continuar', String((obra && obra.pasta) ?? '')),
  },
  objetivo: {
    ler: (pasta) => chamar('atlas:objetivo:ler', String(pasta)),
    gravar: (pasta, texto) => chamar('atlas:objetivo:gravar', String(pasta), String(texto ?? '')),
    provar: (pasta, funcionou) => chamar('atlas:objetivo:provar', String(pasta), funcionou === true),
  },
  painel: {
    ler: (pasta) => chamar('atlas:painel:ler', String(pasta)),
    atividade: (pasta) => chamar('atlas:painel:atividade', String(pasta)),
    pausar: (pasta) => chamar('atlas:painel:pausar', String(pasta)),
    continuar: (pasta) => chamar('atlas:painel:continuar', String(pasta)),
    aprovarEtapa: (pasta) => chamar('atlas:painel:aprovar', String(pasta)),
    aplicarModo: (pasta, modo) => chamar('atlas:painel:modo', String(pasta), String(modo)),
    // síncrona na porta: o processo principal só devolve http://127.0.0.1:<porta>/... (ou null).
    enderecoCanteiro: (pasta) => ipcRenderer.sendSync('atlas:painel:endereco', String(pasta)),
    abrirTeste: (pasta) => chamar('atlas:painel:teste', String(pasta)),
    diario: (pasta) => chamar('atlas:painel:diario', String(pasta)),
    projeto: (pasta) => chamar('atlas:painel:projeto', String(pasta)),
    consumo: (pasta) => chamar('atlas:painel:consumo', String(pasta)),
    cronograma: (pasta) => chamar('atlas:painel:cronograma', String(pasta)),
    desempenho: (pasta) => chamar('atlas:painel:desempenho', String(pasta)),
    decidir: (pasta, rotulo) => chamar('atlas:painel:decidir', String(pasta), String(rotulo)),
  },
  estilo: {
    // referencias/sentimentos viram texto; o processo principal revalida tudo. pasta é opcional (a obra, para o Claude olhar os prints).
    propor: (entrada, pasta) => chamar('atlas:estilo:propor', JSON.parse(JSON.stringify(entrada ?? {})), pasta ? String(pasta) : undefined),
    adaptarFrases: (pasta, frases) => chamar('atlas:estilo:frases', String(pasta), JSON.parse(JSON.stringify(frases ?? []))),
    novoJeito: (pasta, pedido) => chamar('atlas:estilo:jeito-novo', String(pasta), JSON.parse(JSON.stringify(pedido ?? {}))),
    materializar: (pasta, origem) => chamar('atlas:estilo:materializar', String(pasta), JSON.parse(JSON.stringify(origem ?? {}))),
  },
  // Navegador dentro do Atlas (tela das contas): a tela diz QUAL conta e ONDE desenhar; o endereço é fixo no processo principal.
  navegador: {
    abrir: (conta, b, jaTem) => chamar('atlas:navegador:abrir', String(conta), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }, jaTem === true),
    posicionar: (b) => chamar('atlas:navegador:posicionar', { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    mostrar: (sim) => chamar('atlas:navegador:mostrar', sim === true),
    voltar: () => chamar('atlas:navegador:voltar'),
    recarregar: () => chamar('atlas:navegador:recarregar'),
    fora: (conta, jaTem) => chamar('atlas:navegador:fora', String(conta), jaTem === true),
    // M58: guias com o site ao lado; só o NOME do guia (o endereço é fixo no processo principal).
    abrirGuia: (guia, b) => chamar('atlas:navegador:guia', String(guia), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    foraGuia: (guia) => chamar('atlas:navegador:guiaFora', String(guia)),
    fechar: () => chamar('atlas:navegador:fechar'),
    aoMudarPagina: (f) => {
      const ouvir = (_e, d) => { if (typeof f === 'function' && d && typeof d === 'object') f({ ...(typeof d.guia === 'string' ? { guia: d.guia } : { conta: String(d.conta) }), url: String(d.url), pronta: d.pronta === true }) }
      ipcRenderer.on('atlas:navegador:pagina', ouvir)
      return () => ipcRenderer.removeListener('atlas:navegador:pagina', ouvir)
    },
  },
  // Testar a ideia (TI1, 28/11/2026): agentes de IA olham o protótipo; a tela recarrega quando o teste anda.
  testar: {
    listar: (pasta) => chamar('atlas:testar:listar', String(pasta)),
    iniciar: (pasta, o) => chamar('atlas:testar:iniciar', String(pasta), { quantidade: Number(o?.quantidade), mesmosDe: o?.mesmosDe === undefined || o?.mesmosDe === null ? null : Number(o.mesmosDe), versao: typeof o?.versao === 'string' ? o.versao : null, publico: Array.isArray(o?.publico) ? o.publico.slice(0, 8).map(String) : null }),
    estado: (pasta, n) => chamar('atlas:testar:estado', String(pasta), Number(n)),
    relatorio: (pasta, n) => chamar('atlas:testar:relatorio', String(pasta), Number(n)),
    cena: (pasta, n) => chamar('atlas:testar:cena', String(pasta), Number(n)),
    entrevistas: (pasta, n) => chamar('atlas:testar:entrevistas', String(pasta), Number(n)),
    entrevistar: (pasta, n, id, pergunta) => chamar('atlas:testar:entrevistar', String(pasta), Number(n), String(id), String(pergunta)),
    retomar: (pasta, n) => chamar('atlas:testar:retomar', String(pasta), Number(n)),
    pausar: (pasta, n) => chamar('atlas:testar:pausar', String(pasta), Number(n)),
    previa: (pasta) => chamar('atlas:testar:previa', String(pasta)),
    aoMudar: (f) => { const ouvir = (_e, n) => { if (typeof f === 'function') f(Number(n)) }; ipcRenderer.on('atlas:testar:mudou', ouvir); return () => ipcRenderer.removeListener('atlas:testar:mudou', ouvir) },
  },
  // Contas do cliente: "abrir o site" (no navegador do computador) e se a conta já está pronta (visto pelo navegador do Atlas).
  contas: { abrirSite: (conta) => chamar('atlas:navegador:fora', String(conta)), pronta: (conta) => chamar('atlas:navegador:pronta', String(conta)) },
  // Começar por uma planilha (X1–X3): a tela recebe o resumo e o que o Atlas entendeu; nunca os dados da planilha.
  planilha: {
    ler: (pasta, nome) => chamar('atlas:planilha:ler', String(pasta), String(nome)),
    entender: (pasta, fala) => chamar('atlas:planilha:entender', String(pasta), fala === undefined ? undefined : String(fala)),
    levarDados: (pasta, sim) => chamar('atlas:planilha:levar', String(pasta), sim === true),
    relato: (pasta) => chamar('atlas:planilha:relato', String(pasta)),
  },
  // O notebook é o canteiro (TP1Tampa): ajustar a tampa na tomada.
  tampa: { ajustada: () => chamar('atlas:tampa:ajustada'), ajustar: () => chamar('atlas:tampa:ajustar'), abrirConfiguracao: () => chamar('atlas:tampa:abrirConfiguracao') },
  // Fichas de trava (T1Travas): a tela diz só o TIPO da trava; o endereço é fixo no processo principal.
  travas: {
    site: (tipo, b) => chamar('atlas:travas:site', String(tipo), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    siteFora: (tipo) => chamar('atlas:travas:siteFora', String(tipo)),
    deixarPublico: (pasta) => chamar('atlas:travas:publico', String(pasta)),
    ehPublico: (pasta) => chamar('atlas:travas:ehPublico', String(pasta)),
  },
  // Ligar as contas a este computador (C1Contas): a tela recebe o código para mostrar e o estado; nunca endereço nem chave de volta.
  ligarContas: {
    situacao: () => chamar('atlas:contas:situacao'),
    estado: (conta) => chamar('atlas:contas:estado', String(conta)),
    ligar: (conta, b) => chamar('atlas:contas:ligar', String(conta), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    siteFora: (conta) => chamar('atlas:contas:siteFora', String(conta)),
    abrirCodigo: (conta, b) => chamar('atlas:contas:abrirCodigo', String(conta), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    abrirChaves: (b) => chamar('atlas:contas:abrirChaves', { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    chaveSupabase: (chave) => chamar('atlas:contas:chaveSupabase', String(chave ?? '')),
    supabaseEntrar: (b) => chamar('atlas:contas:supabaseEntrar', b ? { x: Number(b.x), y: Number(b.y), width: Number(b.width), height: Number(b.height) } : null),
    supabaseEndereco: () => chamar('atlas:contas:supabaseEndereco'),
    supabaseSozinho: () => chamar('atlas:contas:supabaseSozinho'),
    supabaseCodigo: (codigo) => chamar('atlas:contas:supabaseCodigo', String(codigo ?? '')),
    abrirFly: (pagina, b) => chamar('atlas:contas:abrirFly', String(pagina), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    chaveFly: (chave) => chamar('atlas:contas:chaveFly', String(chave ?? '')),
    abrirVercel: (b) => chamar('atlas:contas:abrirVercel', { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    chaveGithub: (chave) => chamar('atlas:contas:chaveGithub', String(chave ?? '')),
    chaveVercel: (chave) => chamar('atlas:contas:chaveVercel', String(chave ?? '')),
    chavePagamento: (chave) => chamar('atlas:contas:chavePagamento', String(chave ?? '')),
    situacaoPagamento: () => chamar('atlas:contas:pagamento'),
    abrirPagamento: (gateway, b) => chamar('atlas:contas:abrirPagamento', String(gateway), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    cancelar: (conta) => chamar('atlas:contas:cancelar', String(conta)),
    contaDaObra: (pasta) => chamar('atlas:contas:daObra', String(pasta)),
    aposLigar: (pasta) => chamar('atlas:contas:aposLigar', String(pasta)),
  },
  resend: {
    situacao: () => chamar('atlas:resend:situacao'),
    guardarChave: (chave) => chamar('atlas:resend:guardarChave', String(chave)),
    escolherDominio: (dominio) => chamar('atlas:resend:escolherDominio', String(dominio)),
    conferir: () => chamar('atlas:resend:conferir'),
    abrirChaves: (b) => chamar('atlas:resend:abrirChaves', { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }),
    dominiosNaVercel: () => chamar('atlas:resend:dominiosNaVercel'),
    ligarPelaVercel: (dominio) => chamar('atlas:resend:ligarPelaVercel', String(dominio)),
    nomeLivre: (nome) => chamar('atlas:resend:nomeLivre', String(nome)),
    abrirSite: (destino, b, termo) => chamar('atlas:resend:abrirSite', String(destino), { x: Number(b?.x), y: Number(b?.y), width: Number(b?.width), height: Number(b?.height) }, termo === undefined ? undefined : String(termo)),
  },
  // Roteiro da ideia: quais tópicos o relato já respondeu e, no fim, o que faltou.
  ideia: {
    conferir: (relato, fim) => chamar('atlas:ideia:conferir', String(relato ?? ''), fim === true),
    sugerir: (relato) => chamar('atlas:ideia:sugerir', String(relato ?? '')),
    conversar: (relato, conversa, mensagem) => chamar('atlas:ideia:conversar', String(relato ?? ''), JSON.parse(JSON.stringify(Array.isArray(conversa) ? conversa : [])), String(mensagem ?? '')),
  },
  prototipo: {
    estado: (pasta) => chamar('atlas:prototipo:estado', String(pasta)),
    adotarImportado: (pasta) => chamar('atlas:prototipo:adotarImportado', String(pasta)),
    desenhar: (pasta, obraNome, estilo, relato) => chamar('atlas:prototipo:desenhar', String(pasta), String(obraNome), JSON.parse(JSON.stringify(estilo ?? {})), String(relato ?? '')),
    ajustar: (pasta, pedido, opcoes) => chamar('atlas:prototipo:ajustar', String(pasta), String(pedido), opcoes && typeof opcoes.tela === 'string' ? { tela: String(opcoes.tela) } : {}),
    voltar: (pasta, numero) => chamar('atlas:prototipo:voltar', String(pasta), Number(numero)),
    pedir: (pasta, tela, texto, completo) => chamar('atlas:prototipo:pedir', String(pasta), tela == null ? null : String(tela), String(texto ?? ''), String(completo ?? '')),
    filaPedidos: (pasta) => chamar('atlas:prototipo:pedidos', String(pasta)),
    refazerPedido: (pasta, id) => chamar('atlas:prototipo:refazerPedido', String(pasta), String(id ?? '')),
    conferir: (pasta) => chamar('atlas:prototipo:conferir', String(pasta)),
    trocarCor: (pasta, cor) => chamar('atlas:prototipo:trocarCor', String(pasta), String(cor ?? '')),
    trocarTexto: (pasta, tela, de, para) => chamar('atlas:prototipo:trocarTexto', String(pasta), String(tela), String(de ?? ''), String(para ?? '')),
    regras: (pasta) => chamar('atlas:prototipo:regras', String(pasta)),
    anotarRegra: (pasta, tela, texto) => chamar('atlas:prototipo:anotarRegra', String(pasta), String(tela), String(texto ?? '')),
    tirarRegra: (pasta, tela, i) => chamar('atlas:prototipo:tirarRegra', String(pasta), String(tela), Number(i)),
    aprovacao: (pasta) => chamar('atlas:prototipo:aprovacao', String(pasta)),
    aprovar: (pasta, ids) => chamar('atlas:prototipo:aprovar', String(pasta), ids === 'todas' ? 'todas' : JSON.parse(JSON.stringify(Array.isArray(ids) ? ids : []))),
    relato: (pasta) => chamar('atlas:prototipo:relato', String(pasta)),
    versoesDaTela: (pasta, telaId) => chamar('atlas:prototipo:versoes', String(pasta), String(telaId)),
    sugerirMarcacao: (pasta, telaId, x, y) => chamar('atlas:prototipo:marcacao', String(pasta), String(telaId), Number(x), Number(y)),
    missoes: (pasta) => chamar('atlas:prototipo:missoes', String(pasta)),
    perguntasDasRegras: (pasta) => chamar('atlas:prototipo:perguntasRegras', String(pasta)),
    responderRegra: (pasta, id, resposta) => chamar('atlas:prototipo:responderRegra', String(pasta), String(id), String(resposta ?? '')),
    escolherVersao: (pasta, telaId, html, titulo, tipo) => chamar('atlas:prototipo:escolher', String(pasta), String(telaId), String(html), String(titulo), tipo === 'edicao' ? 'edicao' : undefined),
    linkCelular: (nome, documento, obra) => chamar('atlas:prototipo:link', String(nome), String(documento), typeof obra === 'string' ? obra : undefined),
    marca: (pasta) => chamar('atlas:prototipo:marca', String(pasta)),
    usarLogo: (pasta, arquivo) => chamar('atlas:prototipo:usarLogo', String(pasta), String(arquivo)),
    comentariosEquipe: (pasta) => chamar('atlas:prototipo:comentariosEquipe', String(pasta)),
    tirarComentarioEquipe: (pasta, id) => chamar('atlas:prototipo:tirarComentarioEquipe', String(pasta), String(id)),
    whatsapp: (url) => chamar('atlas:prototipo:whatsapp', String(url)),
    progresso: (pasta) => chamar('atlas:prototipo:progresso', String(pasta)),
    mapear: (pasta, obraNome, relato) => chamar('atlas:prototipo:mapear', String(pasta), String(obraNome), String(relato ?? '')),
    pintar: (pasta, obraNome, estilo) => chamar('atlas:prototipo:pintar', String(pasta), String(obraNome), JSON.parse(JSON.stringify(estilo ?? {}))),
  },
  // Teste grátis novo (19/12/2026): só a marca (sim/não); a regra está em src/app/teste-gratis.ts.
  testeGratis: (v) => chamar('atlas:licenca:testeGratis', v === true),
  teste: {
    estado: (pasta) => chamar('atlas:teste:estado', String(pasta)),
    construir: (pasta) => chamar('atlas:teste:construir', String(pasta)),
    abrir: (pasta) => chamar('atlas:teste:abrir', String(pasta)),
    fechar: () => chamar('atlas:teste:fechar'),
    comOPlano: (pasta) => chamar('atlas:prototipo:comOPlano', String(pasta)),
    completar: (pasta) => chamar('atlas:prototipo:completarDoPlano', String(pasta)),
  },
  consulta: {
    ler: (pasta, etapa) => chamar('atlas:consulta:ler', String(pasta), String(etapa)),
  },
  batismo: {
    sugerir: (pasta, obraNome, pedido) => chamar('atlas:batismo:sugerir', String(pasta), String(obraNome), JSON.parse(JSON.stringify(pedido ?? {}))),
    batizar: (pasta, marca) => chamar('atlas:batismo:batizar', String(pasta), JSON.parse(JSON.stringify(marca ?? {}))),
  },
  nomes: {
    // só o NOME vai ao processo principal; o host e o caminho da consulta são fixos lá (anti-SSRF, ver adaptadores/nomes.cjs).
    conferir: (nome) => chamar('atlas:nomes:conferir', String(nome)),
  },
  // Melhoria no login (07/12/2026): obras que mandam link por e-mail ganham o pedido de trocar por código.
  melhoria: {
    login: (pasta) => chamar('atlas:melhoria:login', String(pasta)),
    dispensarLogin: (pasta) => chamar('atlas:melhoria:dispensarLogin', String(pasta)),
  },
  // M96: obra na nuvem do GitHub (computador ou nuvem; a chave do Claude vai para o cofre do computador, nunca para a tela).
  nuvem: {
    config: () => chamar('atlas:nuvem:config'),
    escolher: (escolha) => chamar('atlas:nuvem:escolher', escolha === 'nuvem' ? 'nuvem' : 'computador'),
    autorizarClaude: () => chamar('atlas:nuvem:autorizarClaude'),
    app: () => chamar('atlas:nuvem:app'),
    instalarApp: () => chamar('atlas:nuvem:instalarApp'),
    obra: (pasta) => chamar('atlas:nuvem:obra', String(pasta)),
    jeito: (valor) => chamar('atlas:nuvem:jeito', valor === 'nuvem' ? 'nuvem' : 'computador'),
    liberarNoAr: (sim) => chamar('atlas:nuvem:liberarNoAr', sim === true),
    ligacao: (pasta) => chamar('atlas:nuvem:ligacao', String(pasta)),
    ligarAgora: (pasta) => chamar('atlas:nuvem:ligarAgora', String(pasta)),
  },
  // Revisão geral (Luiz, 07/12/2026): os especialistas conferem o sistema inteiro; o dono decide o conserto.
  revisao: {
    estado: (pasta) => chamar('atlas:revisao:estado', String(pasta)),
    iniciar: (pasta) => chamar('atlas:revisao:iniciar', String(pasta)),
    consertar: (pasta, ids) => chamar('atlas:revisao:consertar', String(pasta), ids === 'todos' ? 'todos' : (Array.isArray(ids) ? ids.map(String).slice(0, 12) : [])),
    dispensar: (pasta) => chamar('atlas:revisao:dispensar', String(pasta)),
  },
  posobra: {
    // pedido/plano viram dados puros (texto); o processo principal revalida tudo e CONFERE A LICENÇA de novo antes de executar.
    entender: (pasta, pedido) => chamar('atlas:posobra:entender', String(pasta), JSON.parse(JSON.stringify(pedido ?? {}))),
    executar: (pasta, pedido, plano) => chamar('atlas:posobra:executar', String(pasta), JSON.parse(JSON.stringify(pedido ?? {})), JSON.parse(JSON.stringify(plano ?? {}))),
    historico: (pasta) => chamar('atlas:posobra:historico', String(pasta)),
    guardado: (pasta) => chamar('atlas:posobra:guardado', String(pasta)),
    descartarGuardado: (pasta) => chamar('atlas:posobra:descartarGuardado', String(pasta)),
    previa: (pasta, pedido, plano, ajuste) => chamar('atlas:posobra:previa', String(pasta), JSON.parse(JSON.stringify(pedido ?? {})), JSON.parse(JSON.stringify(plano ?? {})), ajuste == null ? undefined : String(ajuste)),
    previaPendente: (pasta) => chamar('atlas:posobra:previaPendente', String(pasta)),
    descartarPrevia: (pasta) => chamar('atlas:posobra:descartarPrevia', String(pasta)),
    naoFicou: (pasta, id, texto, prints) => chamar('atlas:posobra:naoFicou', String(pasta), String(id), String(texto ?? ''), Array.isArray(prints) ? prints.map(String) : []),
    revisoes: (pasta) => chamar('atlas:posobra:revisoes', String(pasta)),
    cancelar: (pasta, id) => chamar('atlas:posobra:cancelar', String(pasta), String(id)),
    comoFicou: (pasta, id) => chamar('atlas:posobra:comoFicou', String(pasta), String(id)),
    descartar: (pasta, id) => chamar('atlas:posobra:descartar', String(pasta), String(id)),
    publicarAgora: (pasta, nome, escolhidas) => chamar('atlas:posobra:publicarAgora', String(pasta), String(nome ?? ''), ...(Array.isArray(escolhidas) ? [escolhidas.map(String)] : [])),
    // Lista de pedidos (10/12/2026).
    listaPedidos: (pasta) => chamar('atlas:posobra:listaPedidos', String(pasta)),
    adicionarPedido: (pasta, pedido) => chamar('atlas:posobra:adicionarPedido', String(pasta), JSON.parse(JSON.stringify(pedido ?? {}))),
    verPedido: (pasta, id) => chamar('atlas:posobra:verPedido', String(pasta), String(id)),
    aprovarPedido: (pasta, id) => chamar('atlas:posobra:aprovarPedido', String(pasta), String(id)),
    testarProntas: (pasta) => chamar('atlas:posobra:testarProntas', String(pasta)),
    decidirTela: (pasta, id, tela, decisao, quer) => chamar('atlas:posobra:decidirTela', String(pasta), String(id), String(tela), decisao == null ? null : String(decisao), String(quer ?? '')),
    ajustarPedido: (pasta, id, texto) => chamar('atlas:posobra:ajustarPedido', String(pasta), String(id), String(texto ?? '')),
    tirarPedido: (pasta, id) => chamar('atlas:posobra:tirarPedido', String(pasta), String(id)),
    construirSemVer: (pasta, id) => chamar('atlas:posobra:construirSemVer', String(pasta), String(id)),
    implementarAprovados: (pasta) => chamar('atlas:posobra:implementarAprovados', String(pasta)),
    servicoDepois: (pasta, id) => chamar('atlas:posobra:servicoDepois', String(pasta), String(id)),
    guardarChaveServico: (pasta, id, chave) => chamar('atlas:servicos:guardar', String(pasta), String(id), String(chave)),
    retestarServico: (pasta, id) => chamar('atlas:servicos:retestar', String(pasta), String(id)),
    abrirServico: (id, destino) => chamar('atlas:servicos:abrir', String(id), String(destino)),
  },
  cota: {
    ler: (pasta) => chamar('atlas:cota:ler', String(pasta)),
    retomar: (pasta) => chamar('atlas:cota:retomar', String(pasta)),
  },
  celular: {
    // síncrona na porta: o endereço é fixo no processo principal (lido uma vez).
    enderecoApp: (() => { const e = ipcRenderer.sendSync('atlas:celular:endereco'); return () => e })(),
    // só frequência e 3 avisos (dados puros); o processo principal revalida estritamente.
    aplicar: (prefs) => chamar('atlas:celular:aplicar', JSON.parse(JSON.stringify(prefs ?? {}))),
    aoAcordar: (f) => { const ouvir = () => { if (typeof f === 'function') f() }; ipcRenderer.on('atlas:celular:acorda', ouvir); return () => ipcRenderer.removeListener('atlas:celular:acorda', ouvir) },
  },
  importar: {
    // o renderer só recebe nome limpo, tamanho e um token opaco de uso único; o caminho do .zip fica no processo principal.
    escolherZip: () => chamar('atlas:importar:escolher'),
    validar: (token) => chamar('atlas:importar:validar', String(token)),
    receber: (pasta, token) => chamar('atlas:importar:receber', String(pasta), String(token)),
  },
  // "Já tenho um sistema": o renderer recebe só nomes e um token opaco; o caminho da pasta fica no processo principal.
  sistema: {
    repos: () => chamar('atlas:sistema:repos'),
    escolherPasta: () => chamar('atlas:sistema:pasta'),
    trazer: (origem) => chamar('atlas:sistema:trazer', origem && typeof origem === 'object' ? { tipo: String(origem.tipo), repo: origem.repo === undefined ? undefined : String(origem.repo), token: origem.token === undefined ? undefined : String(origem.token) } : null),
    analisar: (pasta) => chamar('atlas:sistema:analisar', String(pasta)),
    adotar: (pasta, nome) => chamar('atlas:sistema:adotar', String(pasta), String(nome)),
  },
  ocorrencias: {
    ler: (pasta) => chamar('atlas:ocorrencias:ler', String(pasta)),
    paraVoce: (pasta) => chamar('atlas:ocorrencias:paraVoce', String(pasta)),
    avisar: (pasta, id) => chamar('atlas:ocorrencias:avisar', String(pasta), Number(id)),
    // a chave (se houver) só vai ao processo principal, que a entrega ao cofre; nunca a arquivo.
    resolver: (pasta, id, segredo, arquivos) => chamar('atlas:ocorrencias:resolver', String(pasta), Number(id), segredo === undefined || segredo === null ? undefined : String(segredo), Array.isArray(arquivos) ? arquivos.map(String).slice(0, 10) : undefined),
    adiar: (pasta, id) => chamar('atlas:ocorrencias:adiar', String(pasta), Number(id)),
  },
  /** Agente de sucesso: só dados simples (a tela em texto e o sinal). */
  sucesso: { investigar: (p) => chamar('atlas:sucesso:investigar', JSON.parse(JSON.stringify(p ?? {}))), resumo: () => chamar('atlas:sucesso:resumo'), mudarNivel: (n) => chamar('atlas:sucesso:nivel', String(n)), avisarCelular: (t, x) => chamar('atlas:sucesso:longe', String(t ?? ''), String(x ?? '')) },
  ajuda: {
    // contexto/histórico viram dados puros (texto); o processo principal revalida tudo e monta o pedido com a regra do conteúdo do cliente.
    conversar: (contexto, historico, mensagem) => chamar('atlas:ajuda:conversar', JSON.parse(JSON.stringify(contexto ?? {})), JSON.parse(JSON.stringify(historico ?? [])), String(mensagem ?? '')),
    // só o ID da lista fechada; a URL é fixa no processo principal.
    abrirPagina: (id) => chamar('atlas:ajuda:pagina', String(id)),
    tirarPrint: (pasta) => chamar('atlas:ajuda:print', pasta ? String(pasta) : undefined),
    anexarImagem: (pasta) => chamar('atlas:ajuda:anexar', pasta ? String(pasta) : undefined),
    colarImagem: (pasta, dataUrl) => chamar('atlas:ajuda:colar', pasta ? String(pasta) : undefined, String(dataUrl ?? '')),
    printCopiado: () => chamar('atlas:ajuda:printCopiado'),
    fotoDoCelular: (pasta, dataUrl) => chamar('atlas:ajuda:fotoCelular', pasta ? String(pasta) : undefined, String(dataUrl ?? '')),
  },
  /** Força total: abrir o Claude de verdade com o problema escrito. O link é montado no processo principal. */
  forca: {
    estado: (pasta) => chamar('atlas:forca:estado', pasta ? String(pasta) : null),
    naoDeu: (pasta) => chamar('atlas:forca:naoDeu', String(pasta)),
    resolvido: (pasta) => chamar('atlas:forca:resolvido', String(pasta)),
    abrir: (pasta, o) => chamar('atlas:forca:abrir', pasta ? String(pasta) : null, JSON.parse(JSON.stringify(o ?? {}))),
    voltou: (pasta, resolveu) => chamar('atlas:forca:voltou', String(pasta), resolveu !== false),
  },
  casos: {
    enviar: (caso) => chamar('atlas:casos:enviar', JSON.parse(JSON.stringify(caso ?? {}))),
  },
  publicar: {
    // só o NOME do destino (nunca URL); domínio e registros são dados puros revalidados no processo principal.
    abrirSite: (destino, dominio) => chamar('atlas:publicar:site', String(destino), dominio === undefined || dominio === null ? undefined : String(dominio)),
    nomeLivre: (dominio) => chamar('atlas:publicar:nome', String(dominio)),
    lerDns: (dominio) => chamar('atlas:publicar:dns', String(dominio)),
    dnsNoAr: (dominio, registros) => chamar('atlas:publicar:dnsnoar', String(dominio), JSON.parse(JSON.stringify(registros ?? []))),
    publicarNoAr: (slug) => chamar('atlas:publicar:noar', String(slug)),
    gerarCartaz: (endereco, pasta) => chamar('atlas:publicar:cartaz', String(endereco), pasta === undefined ? undefined : String(pasta)),
    lerProgresso: (pasta) => chamar('atlas:publicar:ler', String(pasta)),
    gravarProgresso: (pasta, p) => chamar('atlas:publicar:gravar', String(pasta), JSON.parse(JSON.stringify(p ?? {}))),
  },
  politica: {
    // M65: só a análise ("é engano") e a situação da obra; o bloqueio em si acontece no processo principal.
    analise: (obra, texto) => chamar('atlas:politica:analise', String(obra), String(texto ?? '')),
    situacao: (obra) => chamar('atlas:politica:situacao', String(obra)),
  },
  // Avisos no celular (29/11/2026): a tela diz só a obra e o aviso; chaves e endereços ficam no processo principal.
  avisos: {
    resumo: (pasta) => chamar('atlas:avisos:resumo', String(pasta)),
    ligar: (pasta, id, sim) => chamar('atlas:avisos:ligar', String(pasta), String(id), sim === true),
    teste: (pasta) => chamar('atlas:avisos:teste', String(pasta)),
  },
  noAr: {
    // Colocar no ar (M56): só pasta e nome; tudo é revalidado no processo principal.
    sugerir: (pasta, obraNome, extra) => chamar('atlas:noar:sugerir', String(pasta), String(obraNome), extra === undefined ? undefined : String(extra)),
    nomeLivre: (nome, pasta) => chamar('atlas:noar:livre', String(nome), pasta === undefined ? undefined : String(pasta)),
    iniciar: (pasta, nome) => chamar('atlas:noar:iniciar', String(pasta), String(nome)),
    estado: (pasta) => chamar('atlas:noar:estado', String(pasta)),
    novidade: (pasta) => chamar('atlas:noar:novidade', String(pasta)),
    corrigir: (pasta) => chamar('atlas:noar:corrigir', String(pasta)),
    conferirAntes: (pasta) => chamar('atlas:noar:conferirAntes', String(pasta)),
    definirSenha: (pasta, senha) => chamar('atlas:noar:definirSenha', String(pasta), String(senha)),
    papeis: (pasta) => chamar('atlas:noar:papeis', String(pasta)),
    pessoas: (pasta) => chamar('atlas:noar:pessoas', String(pasta)),
    colocarPessoa: (pasta, p) => chamar('atlas:noar:colocarPessoa', String(pasta), { nome: String(p?.nome ?? ''), email: String(p?.email ?? ''), papel: String(p?.papel ?? '') }),
    novaSenha: (pasta, id) => chamar('atlas:noar:novaSenha', String(pasta), String(id)),
    tirarAcesso: (pasta, id) => chamar('atlas:noar:tirarAcesso', String(pasta), String(id)),
  },
  vendas: {
    // Página de vendas (M61): a chave do gateway passa só daqui ao processo principal, que a põe direto na Vercel do cliente.
    estado: (pasta) => chamar('atlas:vendas:estado', String(pasta)),
    desenhar: (pasta, nome) => chamar('atlas:vendas:desenhar', String(pasta), String(nome ?? '')),
    ajustar: (pasta, marcacoes) => chamar('atlas:vendas:ajustar', String(pasta), Array.isArray(marcacoes) ? marcacoes.map((m) => ({ x: Number(m?.x), y: Number(m?.y), texto: String(m?.texto ?? '') })) : []),
    aprovar: (pasta, chave) => chamar('atlas:vendas:aprovar', String(pasta), String(chave ?? '')),
    abrir: (pasta, chave) => chamar('atlas:vendas:abrir', String(pasta), String(chave ?? '')),
    montarPainel: (pasta) => chamar('atlas:vendas:painel', String(pasta)),
    numeros: (pasta) => chamar('atlas:vendas:numeros', String(pasta)),
    abrirPainel: (pasta) => chamar('atlas:vendas:abrirPainel', String(pasta)),
  },
  lancamento: {
    // Lançamento (M60): só pasta e a escolha do gateway; nada de chave passa por aqui.
    estado: (pasta) => chamar('atlas:lancamento:estado', String(pasta)),
    comecar: (pasta, adaptar) => chamar('atlas:lancamento:comecar', String(pasta), adaptar === true),
    escolherGateway: (pasta, g) => chamar('atlas:lancamento:gateway', String(pasta), String(g)),
    contaPronta: (pasta) => chamar('atlas:lancamento:contaPronta', String(pasta)),
    listar: () => chamar('atlas:lancamento:listar'),
  },
  lojas: {
    // Lojas (M59): só pasta, nomes e textos curtos; as chaves vão do processo principal direto ao cofre.
    estado: (pasta) => chamar('atlas:lojas:estado', String(pasta)),
    escolher: (pasta, c) => chamar('atlas:lojas:escolher', String(pasta), String(c)),
    marcarConta: (pasta, conta, sim) => chamar('atlas:lojas:marcar', String(pasta), String(conta), sim === true),
    guardarTokenExpo: (t) => chamar('atlas:lojas:tokenExpo', String(t ?? '')),
    escolherChaveAsc: (pasta, issuer, team) => chamar('atlas:lojas:chaveAsc', String(pasta), String(issuer ?? ''), String(team ?? '')),
    montar: (pasta) => chamar('atlas:lojas:montar', String(pasta)),
    googleEnviado: (pasta) => chamar('atlas:lojas:googleEnviado', String(pasta)),
    baixarAab: (pasta) => chamar('atlas:lojas:baixarAab', String(pasta)),
    criarConvite: (pasta, nome, grupo) => chamar('atlas:lojas:convite', String(pasta), String(nome ?? ''), String(grupo ?? '')),
    testadores: (pasta) => chamar('atlas:lojas:testadores', String(pasta)),
  },
  dominio: {
    // Domínio próprio (M57): só pasta e domínio; tudo é revalidado no processo principal.
    conferir: (pasta, d) => chamar('atlas:dominio:conferir', String(pasta), String(d)),
    ligar: (pasta, d) => chamar('atlas:dominio:ligar', String(pasta), String(d)),
    estado: (pasta) => chamar('atlas:dominio:estado', String(pasta)),
    conferirAgora: (pasta) => chamar('atlas:dominio:conferirAgora', String(pasta)),
  },
  kit: {
    // o kit fica no processo principal (pasta temporária do app); aqui só volta { ok, obraId, marca } e a tela pode pedir para descartar.
    entregar: async (obraId) => {
      const r = await chamar('atlas:kit:entregar', String(obraId))
      if (!r || r.ok !== true) return { ok: false, mensagem: String((r && r.mensagem) || 'Não foi possível liberar o kit agora.') }
      const id = String(r.obraId)
      return { ok: true, kit: { obraId: id, marca: String(r.marca), arquivos: () => [], descartar: () => { void chamar('atlas:kit:descartar', id).catch(() => {}) } } }
    },
  },
  construcao: {
    planejar: (pasta, obraNome) => chamar('atlas:construcao:planejar', String(pasta), String(obraNome)),
    replanejar: (pasta, obraNome, etapas, pedido) => chamar('atlas:construcao:replanejar', String(pasta), String(obraNome), Array.isArray(etapas) ? etapas : [], String(pedido)),
    // etapas: só n/nome/desc/tela como texto; o processo principal revalida tudo.
    iniciar: (pasta, obraNome, modo, etapas, como, capacidades) => chamar('atlas:construcao:iniciar', String(pasta), String(obraNome), String(modo),
      (Array.isArray(etapas) ? etapas : []).slice(0, 20).map((e) => ({ n: String(e && e.n), nome: String(e && e.nome), desc: String(e && e.desc), ...(e && e.tela ? { tela: String(e.tela) } : {}) })),
      ['fila', 'juntas', 'primeiro'].includes(como) ? como : '',
      // O que o sistema vai ter (29/11/2026): só ids; o processo principal revalida.
      Array.isArray(capacidades) ? capacidades.slice(0, 8).map(String) : null),
    // O que o sistema tem (aba Usar o sistema): só leitura do registro da obra.
    capacidades: (pasta) => chamar('atlas:capacidades:ler', String(pasta)),
    // M51: quem trabalha, quem espera na fila, e "Mudar a ordem".
    fila: () => chamar('atlas:fila:estado'),
    mudarVez: (pasta, como) => chamar('atlas:fila:mudar', String(pasta), String(como)),
  },
})
