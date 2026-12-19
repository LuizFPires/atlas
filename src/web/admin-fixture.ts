// Modo demonstração do painel do administrador: dados de mentira, em memória, só para olhar e clicar sem servidor.
// Só entra quando modoFixture() é verdadeiro (dev). Em produção o App usa criarAdminApi() (login + lista de admins no servidor).
import { ESTADOS } from './mapa-brasil'
import { RESUMO_VAZIO, type AdminApi, type LinhaRepresentante, type ClienteDaCarteira, type VendaSemRepresentante, type CasoPolitica, type PainelConsumo, type SinalRadar, type RadarPirataria, type DominioBloqueado, type FluxoCaixa, type MapaClientes, type CidadeCliente, type ItemAtencao, type LinhaCadastro, type LinhaCliente, type LinhaEntrega, type PainelAdmin } from './admin-api'

const HORA = 3600_000
const DIA = 24 * HORA
/** E-mail de demonstração de uma cortesia do fixture (o nome já é o e-mail quando foi liberada pela tela). */
const emailDe = (nome: string) => (nome.includes('@') ? nome : `${nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}@exemplo.com`)
const atras = (agora: number, ms: number) => new Date(agora - ms).toISOString()
const isoMes = (agora: number, voltar: number) => {
  const d = new Date(agora); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - voltar)
  return d.toISOString().slice(0, 7)
}
const primeiroNome = (n: string) => n.split(' ')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function criarAdminFixture(agora: number = Date.now()): AdminApi {
  const c = (id: string, nome: string, empresa: string, ramo: string, situacao: LinhaCliente['situacao'], obras: number, sinalMs: number | null, extra: Partial<LinhaCliente> = {}): LinhaCliente =>
    ({ licenca_id: id, nome, empresa, ramo, situacao, obras, ultimo_sinal_em: sinalMs === null ? null : atras(agora, sinalMs), travado_em: null, ...extra })

  const clientes: LinhaCliente[] = [
    c('lic-01', 'Marina Alves', 'Barbearia do Zé', 'Barbearia', 'em_dia', 2, 2 * HORA),
    c('lic-02', 'Carlos Pinto', 'Restaurante Sabor da Casa', 'Restaurante', 'em_dia', 3, 5 * HORA),
    c('lic-03', 'Paula Nunes', 'Mercearia Nunes', 'Mercearia', 'em_dia', 1, 1 * DIA),
    c('lic-04', 'Rafael Souza', 'Academia Corpo em Forma', 'Academia', 'em_dia', 2, 3 * DIA),
    c('lic-05', 'Juliana Reis', 'Studio Juliana Reis', 'Estética', 'em_dia', 1, 30 * 60_000),
    c('lic-06', 'Eduardo Lima', 'Lima Autopeças', 'Autopeças', 'atrasada', 1, 4 * DIA),
    c('lic-07', 'Patrícia Gomes', 'Doces da Pat', 'Confeitaria', 'atrasada', 0, 6 * DIA),
    c('lic-08', 'Bruno Teixeira', 'Teixeira Contabilidade', 'Contabilidade', 'pausada', 1, 12 * DIA),
    c('lic-09', 'Sandra Melo', 'Pet Shop Melo', 'Pet shop', 'cancelada', 1, 40 * DIA),
    c('lic-10', 'Tiago Rocha', 'Rocha Fotografia', 'Fotografia', 'cancelada', 0, 55 * DIA),
    c('lic-11', 'Fernanda Dias', 'Clínica Sorriso', 'Odontologia', 'ativando', 0, null, { travado_em: 'cadastro' }),
    c('lic-12', 'Gustavo Prado', 'Prado Eventos', 'Eventos', 'ativando', 0, 3 * DIA, { travado_em: 'instalacao' }),
    c('lic-13', 'Amiga do Luiz', '', 'Cortesia', 'em_dia', 0, 1 * DIA, { tipo: 'cortesia', validade_em: atras(agora, -12 * DIA) }),
    c('lic-14', 'Cunhado Teste', '', 'Cortesia', 'em_dia', 1, 2 * DIA, { tipo: 'cortesia', validade_em: atras(agora, -5 * DIA) }),
  ]
  let atencao: ItemAtencao[] = [
    { id: 'at-1', tipo: 'travado', quem: 'Clínica Sorriso', oque: 'Comprou há 3 dias e ainda não respondeu o cadastro.', quando: atras(agora, 3 * DIA), licenca_id: 'lic-11' },
    { id: 'at-2', tipo: 'travado', quem: 'Prado Eventos', oque: 'Respondeu o cadastro, mas não instalou o Atlas.', quando: atras(agora, 3 * DIA), licenca_id: 'lic-12' },
    { id: 'at-3', tipo: 'atraso', quem: 'Doces da Pat', oque: 'Mensalidade atrasada há 6 dias. A licença pausa em 1 dia.', quando: atras(agora, 6 * DIA), licenca_id: 'lic-07' },
    { id: 'at-4', tipo: 'troca', quem: 'Studio Juliana Reis', oque: 'Pediu para trocar de computador antes dos 7 dias.', quando: atras(agora, 4 * HORA), licenca_id: 'lic-05' },
    { id: 'at-5', tipo: 'dominio', quem: 'Teste grátis', oque: 'Três pedidos seguidos com e-mail de @tempmail.dev.', quando: atras(agora, 1 * DIA), licenca_id: null, dominio_sugerido: 'tempmail.dev' },
  ]
  let dominios: DominioBloqueado[] = [
    { dominio: 'mailinator.com', motivo: 'e-mail temporário', criado_em: atras(agora, 30 * DIA) },
    { dominio: 'guerrillamail.com', motivo: 'e-mail temporário', criado_em: atras(agora, 20 * DIA) },
  ]
  let teste = { ativa: true, dias: 5 }
  const trocas = new Set<string>()
  const bloqueadas = new Set<string>()
  const ativos = () => clientes.filter((x) => x.situacao === 'em_dia' && x.tipo !== 'cortesia').length
  const painel = (): PainelAdmin => ({
    gerado_em: new Date(agora).toISOString(),
    indicadores: {
      clientes_ativos: ativos(),
      receita: { recorrente_mensal: ativos() * 197, recebida_no_mes: (ativos() - 1) * 197 + 1490, implantacoes_recebidas_no_mes: 1490 },
      ativacoes: { no_mes: 6, meta: 10, computadores_ativos: ativos() + 2 },
      inadimplencia: { atrasadas: clientes.filter((x) => x.situacao === 'atrasada').length, pausadas: clientes.filter((x) => x.situacao === 'pausada').length, valor_em_aberto: 197 * 3 },
      travados: clientes.filter((x) => x.travado_em).length,
      cancelamentos_no_mes: 1,
    },
    atencao: atencao.map((a) => ({ ...a })),
    clientes: clientes.map((x) => ({ ...x })),
  })
  const cadastros: LinhaCadastro[] = clientes.filter((x) => x.tipo !== 'cortesia').map((x, n) => ({
    licenca_id: x.licenca_id, nome: x.nome, empresa: x.empresa, ramo: x.ramo, email: `${primeiroNome(x.nome)}@exemplo.com.br`,
    comprada_em: atras(agora, (60 - n * 4) * DIA), cadastro_em: x.travado_em === 'cadastro' ? null : atras(agora, (59 - n * 4) * DIA), situacao: x.travado_em === 'cadastro' ? 'pendente' : 'feito',
  }))
  const entregas: LinhaEntrega[] = [
    { licenca_id: 'lic-01', cliente: 'Barbearia do Zé', obra_id: 'agenda-barbearia', marca_dagua: 'ATL-7F3K-0001', baixado_em: atras(agora, 2 * DIA) },
    { licenca_id: 'lic-02', cliente: 'Restaurante Sabor da Casa', obra_id: 'cardapio-digital', marca_dagua: 'ATL-9QW2-0002', baixado_em: atras(agora, 4 * DIA) },
    { licenca_id: 'lic-02', cliente: 'Restaurante Sabor da Casa', obra_id: 'comandas', marca_dagua: 'ATL-9QW2-0003', baixado_em: atras(agora, 9 * DIA) },
    { licenca_id: 'lic-03', cliente: 'Mercearia Nunes', obra_id: 'estoque-mercearia', marca_dagua: 'ATL-1ZX8-0004', baixado_em: atras(agora, 15 * DIA) },
    { licenca_id: 'lic-04', cliente: 'Academia Corpo em Forma', obra_id: 'alunos-academia', marca_dagua: 'ATL-5MN4-0005', baixado_em: atras(agora, 21 * DIA) },
  ]
  const implantacoes = [2980, 4470, 2980, 5960, 4470, 1490]
  const prateleira = [297, 594, 891, 594, 1188, 495]
  const mensalidades = [788, 985, 1182, 1379, 1576, 1773]
  const fluxo: FluxoCaixa = {
    meses: [5, 4, 3, 2, 1, 0].map((voltar, n) => ({ mes: isoMes(agora, voltar), implantacoes: implantacoes[n], prateleira: prateleira[n], mensalidades: mensalidades[n] })),
  }
  const nomeDe = (id: string) => { const x = clientes.find((y) => y.licenca_id === id); return x ? (x.empresa || x.nome) : id }
  const sin = (id: string, tipo: SinalRadar['tipo'], gravidade: SinalRadar['gravidade'], lic: string | null, descricao: string, ms: number, detalhes: SinalRadar['detalhes']): SinalRadar =>
    ({ id, tipo, gravidade, licenca_id: lic, cliente: lic ? nomeDe(lic) : 'Teste grátis', descricao, quando: atras(agora, ms), detalhes })
  let casosPolitica: CasoPolitica[] = [
    { licenca_id: 'lic-0042', obra_id: 'fabrica-de-apps', cliente: 'Paulo R.', bloqueios: 2, ultimo: { onde: 'posobra', texto: 'quero que o sistema receba ideias e use agentes para construir apps', quando: '2026-11-24T21:10:00Z' }, analise: 'É só um gerador de orçamentos, não constrói software.', situacao: 'embargada' },
  ]
  let sinaisRadar: SinalRadar[] = [
    sin('rd-1', 'instancia_recusada', 'alta', 'lic-02', 'Um segundo computador tentou abrir o Atlas com a licença deste cliente e o guardião barrou. Já é a terceira vez esta semana.', 3 * HORA, { dispositivo_hash: 'a94f1c07', tentativas: 3 }),
    sin('rd-2', 'regioes_distantes', 'alta', 'lic-02', 'A mesma licença validou de Recife (PE) e de Porto Alegre (RS) em menos de 2 horas.', 5 * HORA, { regioes: ['Recife (PE)', 'Porto Alegre (RS)'] }),
    sin('rd-3', 'troca_frequente', 'media', 'lic-04', 'Esta licença trocou de computador 4 vezes em 20 dias. O normal é no máximo uma.', 1 * DIA, { trocas: 4, dias: 20 }),
    sin('rd-4', 'instancia_recusada', 'media', 'lic-01', 'O guardião barrou uma segunda instância do app usando a licença desta barbearia.', 2 * DIA, { dispositivo_hash: '7be20d93', tentativas: 1 }),
    sin('rd-5', 'degustacao_repetida', 'media', null, 'Alguém tentou refazer o teste grátis no mesmo computador, com outro e-mail.', 6 * HORA, { dispositivo_hash: 'c31d88ae', tentativas: 3 }),
    sin('rd-6', 'regioes_distantes', 'baixa', 'lic-03', 'A licença validou de São Paulo (SP) e de Campinas (SP) no mesmo dia. Pode ser só a internet do celular.', 3 * DIA, { regioes: ['São Paulo (SP)', 'Campinas (SP)'] }),
    sin('rd-7', 'troca_frequente', 'baixa', 'lic-14', 'Cortesia que trocou de computador 2 vezes em 5 dias.', 4 * DIA, { trocas: 2, dias: 5 }),
    sin('rd-8', 'degustacao_repetida', 'baixa', null, 'Segunda tentativa de teste grátis neste dispositivo, com o mesmo e-mail.', 5 * DIA, { dispositivo_hash: '5d0e61f2', tentativas: 2 }),
  ]
  const radar = (): RadarPirataria => {
    const por_tipo = { ...RESUMO_VAZIO.por_tipo }
    for (const x of sinaisRadar) por_tipo[x.tipo] += 1
    return { ligado: true, resumo: { licencas_sob_suspeita: new Set(sinaisRadar.map((x) => x.licenca_id).filter(Boolean)).size, sinais_abertos: sinaisRadar.length, por_tipo }, sinais: sinaisRadar.map((x) => ({ ...x, detalhes: { ...x.detalhes } })) }
  }
  // Demonstração: distribuição por CIDADE, de mentira (mas com cidades reais). O total por estado é a soma das cidades, então os dois níveis do mapa batem.
  // No servidor de verdade isto só existe quando ele passar a guardar cidade + UF de quem compra (ver app/PENDENTE-ENTREGAR.md).
  const CIDADES_DEMO: CidadeCliente[] = [
    { uf: 'MG', cidade: 'Uberlândia', clientes: 30 }, { uf: 'MG', cidade: 'Montes Claros', clientes: 20 }, { uf: 'MG', cidade: 'Belo Horizonte', clientes: 10 },
    { uf: 'MG', cidade: 'Juiz de Fora', clientes: 8 }, { uf: 'MG', cidade: 'Contagem', clientes: 6 }, { uf: 'MG', cidade: 'Itabira', clientes: 5 }, { uf: 'MG', cidade: 'Ipatinga', clientes: 4 },
    { uf: 'SP', cidade: 'São Paulo', clientes: 60 }, { uf: 'SP', cidade: 'Campinas', clientes: 18 }, { uf: 'SP', cidade: 'Ribeirão Preto', clientes: 10 }, { uf: 'SP', cidade: 'Santos', clientes: 6 }, { uf: 'SP', cidade: 'Sorocaba', clientes: 4 },
    { uf: 'RJ', cidade: 'Rio de Janeiro', clientes: 22 }, { uf: 'RJ', cidade: 'Niterói', clientes: 6 }, { uf: 'RJ', cidade: 'Petrópolis', clientes: 3 },
    { uf: 'PR', cidade: 'Curitiba', clientes: 12 }, { uf: 'PR', cidade: 'Londrina', clientes: 7 }, { uf: 'PR', cidade: 'Maringá', clientes: 4 },
    { uf: 'RS', cidade: 'Porto Alegre', clientes: 9 }, { uf: 'RS', cidade: 'Caxias do Sul', clientes: 4 },
    { uf: 'BA', cidade: 'Salvador', clientes: 11 }, { uf: 'BA', cidade: 'Feira de Santana', clientes: 3 },
    { uf: 'PE', cidade: 'Recife', clientes: 8 }, { uf: 'PE', cidade: 'Caruaru', clientes: 2 },
    { uf: 'DF', cidade: 'Brasília', clientes: 7 }, { uf: 'GO', cidade: 'Goiânia', clientes: 5 }, { uf: 'CE', cidade: 'Fortaleza', clientes: 4 },
  ]
  // Demonstração do filtro por representante: cada representante vende no estado dele; o resto é venda sem representante.
  const REP_DA_UF: Record<string, { id: string; nome: string }> = { MG: { id: 'marina', nome: 'Marina Duarte' }, SP: { id: 'caio', nome: 'Caio Figueiredo' }, PE: { id: 'helena', nome: 'Helena Prado' }, PR: { id: 'otavio', nome: 'Otávio Nunes' } }
  const mapa = (rep?: string): MapaClientes => {
    const doRep = (c: CidadeCliente) => (!rep ? true : rep === 'sem' ? !REP_DA_UF[c.uf] : REP_DA_UF[c.uf]?.id === rep)
    const cidades = CIDADES_DEMO.filter(doRep)
    const somaUf = (uf: string) => cidades.filter((c) => c.uf === uf).reduce((s, c) => s + c.clientes, 0)
    const soma = (f: (c: CidadeCliente) => boolean) => CIDADES_DEMO.filter(f).reduce((s, c) => s + c.clientes, 0)
    const brasil = cidades.reduce((s, c) => s + c.clientes, 0)
    // Mapa do mundo (11/12/2026): alguns clientes de fora, só na visão "todos".
    const fora = rep ? [] : [{ pais: 'PT', cidade: 'Lisboa', clientes: 2 }, { pais: 'PT', cidade: 'Porto', clientes: 1 }, { pais: 'US', cidade: 'Miami', clientes: 2 }, { pais: 'AR', cidade: 'Buenos Aires', clientes: 1 }]
    const paisesFora = [...new Set(fora.map((c) => c.pais))].map((pais) => ({ pais, clientes: fora.filter((c) => c.pais === pais).reduce((s, c) => s + c.clientes, 0), compras: 0 }))
    return {
      ligado: true, total: brasil + fora.reduce((s, c) => s + c.clientes, 0), total_brasil: brasil, atualizado_em: new Date(agora).toISOString(),
      por_pais: [{ pais: 'BR', clientes: brasil, compras: Math.ceil(brasil * 1.3) }, ...paisesFora].filter((p) => p.clientes > 0).sort((a, b) => b.clientes - a.clientes),
      por_cidade_mundo: fora,
      por_uf: ESTADOS.map((e) => { const n = somaUf(e.uf); return { uf: e.uf, regiao: e.regiao, clientes: n, compras: Math.ceil(n * 1.3) } }),
      por_cidade: cidades.map((c) => ({ ...c })),
      representantes: Object.values(REP_DA_UF).map((r) => ({ ...r, clientes: soma((c) => REP_DA_UF[c.uf]?.id === r.id) })).sort((a, b) => b.clientes - a.clientes),
      sem_representante: soma((c) => !REP_DA_UF[c.uf]),
    }
  }
  const ok = <T extends object>(v: T) => Promise.resolve({ ok: true as const, ...v })
  // M89: representantes de demonstração (os mesmos números do protótipo aprovado). M90: taxa de exemplo de 3,99%.
  const c2 = (v: number) => Math.round(v * 100) / 100
  const taxaDemo = (bruto: number) => c2(bruto * 0.0399)
  const rep = (id: string, nome: string, cidade: string, uf: string, clientes: number, faturou: number, fechou: number, faixa: number, situacao: LinhaRepresentante['situacao'], extra: Partial<LinhaRepresentante> = {}): LinhaRepresentante => ({
    id: `rep-${id}`, nome, cidade, uf, email: `${id}@exemplo.com.br`, telefone: '(31) 90000-0000', codigo: id, link: `https://atlas-ia.app.br/r/${id}`, situacao, criado_em: new Date(agora - 270 * DIA).toISOString(), desligado_em: null, percentual_saida: null,
    clientes, faturou_mes: faturou, taxa_mes: taxaDemo(faturou), liquido_mes: c2(faturou - taxaDemo(faturou)), pagamentos_sem_taxa: 0, fechou_mes_anterior: fechou, faixa, recebe_mes: c2(((faturou - taxaDemo(faturou)) * faixa) / 100), recebe_ate: null, ...extra,
  })
  let reps: LinhaRepresentante[] = [
    rep('marina', 'Marina Duarte', 'Belo Horizonte', 'MG', 438, 130086, 124740, 25, 'ativo'),
    rep('caio', 'Caio Figueiredo', 'Campinas', 'SP', 262, 77814, 76032, 22.5, 'ativo'),
    rep('helena', 'Helena Prado', 'Recife', 'PE', 97, 28809, 27621, 20, 'ativo'),
    rep('otavio', 'Otávio Nunes', 'Curitiba', 'PR', 41, 12177, 12474, 20, 'suspenso'),
    rep('bruna', 'Bruna Teles', 'Goiânia', 'GO', 18, 5346, 5346, 20, 'desligado', { desligado_em: new Date(agora - 30 * DIA).toISOString(), percentual_saida: 20, recebe_ate: new Date(agora - 30 * DIA).toISOString() }),
  ]
  let semRep: VendaSemRepresentante[] = [
    { cliente_id: 'cli-zeca', nome: 'Mercearia do Zeca', email: 'zeca@exemplo.com.br', codigo: 'marin' },
    { cliente_id: 'cli-fio', nome: 'Ateliê Fio Fino', email: 'fio@exemplo.com.br', codigo: 'otavio' },
  ]
  const carteira: ClienteDaCarteira[] = [
    { cliente_id: 'cli-1', nome: 'Padaria Trigo de Ouro', email: 'trigo@exemplo.com.br', plano: 'team', ciclo: 'mensal', pagou_mes: 297, situacao: 'em_dia', origem: 'link' },
    { cliente_id: 'cli-2', nome: 'Clínica Sorriso Certo', email: 'sorriso@exemplo.com.br', plano: 'master', ciclo: 'anual', pagou_mes: 3811.2, situacao: 'em_dia', origem: 'link' },
    { cliente_id: 'cli-3', nome: 'Oficina do Tonho', email: 'tonho@exemplo.com.br', plano: 'start', ciclo: 'mensal', pagou_mes: 0, situacao: 'atrasada', origem: 'link' },
    { cliente_id: 'cli-4', nome: 'Studio Corpo Leve', email: 'corpo@exemplo.com.br', plano: 'team', ciclo: 'mensal', pagou_mes: 297, situacao: 'em_dia', origem: 'manual' },
    { cliente_id: 'cli-5', nome: 'Mercadinho Bom Preço', email: 'bompreco@exemplo.com.br', plano: 'team', ciclo: 'mensal', pagou_mes: 0, situacao: 'cancelada', origem: 'link' },
  ]
  const resumoReps = () => {
    const conta = (x: LinhaRepresentante['situacao']) => reps.filter((r) => r.situacao === x).length
    return { ativos: conta('ativo'), suspensos: conta('suspenso'), desligados: conta('desligado'), clientes_carteiras: reps.reduce((n, r) => n + r.clientes, 0), clientes_atlas: 1203, faturamento_carteiras: reps.reduce((n, r) => n + r.faturou_mes, 0), liquido_carteiras: c2(reps.reduce((n, r) => n + r.liquido_mes, 0)), vai_para_representantes: Math.round(reps.reduce((n, r) => n + r.recebe_mes, 0) * 100) / 100 }
  }
  const naoAchou = () => Promise.resolve({ ok: false as const, mensagem: 'Não achei esse representante. Volte à lista e abra de novo.' })
  const testadores = new Set<string>() // demonstração: canal de teste
  return {
    logado: () => true,
    entrar: () => ok({}),
    recuperarSenha: () => ok({}), // demonstração: não envia nada
    definirNovaSenha: () => ok({}),
    eu: () => ok({ email: 'admin@demonstracao.local' }),
    painel: () => ok({ painel: painel() }),
    liberarTroca(licencaId) {
      const ja = trocas.has(licencaId)
      trocas.add(licencaId)
      return ok({ ja_liberada: ja })
    },
    bloquearLicenca(licencaId, bloquear) { if (bloquear) bloqueadas.add(licencaId); else bloqueadas.delete(licencaId); return ok({ bloqueada: bloquear }) },
    resolverOcorrencia(id) { atencao = atencao.filter((a) => a.id !== id); return ok({}) },
    testadores: () => ok({ testadores: [...testadores].map((email) => ({ email, nome: email.split('@')[0] })) }),
    definirTestador(email, ligado) { const e = email.trim().toLowerCase(); if (ligado) testadores.add(e); else testadores.delete(e); return ok({ email: e, ligado }) },
    listarCortesias() {
      const cortesias = clientes
        .filter((x) => x.tipo === 'cortesia' && x.validade_em && new Date(x.validade_em).getTime() > agora - 90 * 86400_000)
        .map((x) => ({ email: emailDe(x.nome), nome: x.nome, validade_em: x.validade_em as string, vencida: new Date(x.validade_em as string).getTime() <= agora }))
      // Uma vencida de exemplo (fora da lista de clientes, para não mexer nos números do painel).
      return ok({ cortesias: [...cortesias, { email: 'primo@exemplo.com', nome: 'Primo', validade_em: new Date(agora - 4 * 86400_000).toISOString(), vencida: true }] })
    },
    liberarCortesia(email, validadeEm, nome) {
      const e = email.trim().toLowerCase()
      const nomeC = nome?.trim() || e
      const ex = clientes.find((x) => x.tipo === 'cortesia' && (x.nome === nomeC || emailDe(x.nome) === e))
      if (ex) ex.validade_em = validadeEm
      else clientes.push(c(`lic-${String(clientes.length + 1).padStart(2, '0')}`, nomeC, '', 'Cortesia', 'em_dia', 0, null, { tipo: 'cortesia', validade_em: validadeEm }))
      return ok({ nova: !ex, validade_em: validadeEm, email_enviado: true, link: 'https://atlas-ia.app.br/instalar?t=exemplo-de-link-de-cortesia' })
    },
    estenderCortesia(email, validadeEm) {
      const e = email.trim().toLowerCase()
      const ex = clientes.find((x) => x.tipo === 'cortesia' && (x.nome === e || emailDe(x.nome) === e))
      if (ex) ex.validade_em = validadeEm
      else clientes.push(c(`lic-${String(clientes.length + 1).padStart(2, '0')}`, e, '', 'Cortesia', 'em_dia', 0, null, { tipo: 'cortesia', validade_em: validadeEm }))
      return ok({ nova: !ex, validade_em: validadeEm })
    },
    reenviarCortesia() { return ok({ email_enviado: true, link: 'https://atlas-ia.app.br/instalar?t=exemplo-de-link-novo' }) },
    degustacao(m = {}) {
      if (typeof m.dias === 'number' && (m.dias < 1 || m.dias > 30)) return Promise.resolve({ ok: false as const, mensagem: 'Escolha de 1 a 30 dias.' })
      if (typeof m.ativa === 'boolean') teste = { ...teste, ativa: m.ativa }
      if (typeof m.dias === 'number') teste = { ...teste, dias: Math.round(m.dias) }
      return ok({ ...teste })
    },
    dominios: () => ok({ dominios: dominios.map((d) => ({ ...d })) }),
    bloquearDominio(dominio) {
      const d = dominio.trim().toLowerCase()
      const ja = dominios.some((x) => x.dominio === d)
      if (!ja) dominios = [...dominios, { dominio: d, motivo: 'bloqueado por você', criado_em: new Date(agora).toISOString() }]
      return ok({ dominio: d, ja_existia: ja })
    },
    liberarDominio(dominio) { dominios = dominios.filter((x) => x.dominio !== dominio); return ok({ dominio }) },
    entregas(filtro = {}) {
      const m = filtro.marca?.trim().toLowerCase()
      return ok({ entregas: entregas.filter((e) => (!m || e.marca_dagua.toLowerCase() === m) && (!filtro.licenca_id || e.licenca_id === filtro.licenca_id)) })
    },
    cadastros: () => ok({ cadastros }),
    fluxoCaixa: () => ok({ fluxo }),
    radarPirataria: () => ok({ radar: radar() }),
    mapaClientes: (rep?: string) => ok({ mapa: mapa(rep) }),
    consumo: () => ok({ consumo: ({ total_7d: 48.37, por_tipo: [{ tipo: 'linha', custo: 41.2, rodadas: 31 }, { tipo: 'pedido', custo: 4.1, rodadas: 9 }, { tipo: 'ajuda', custo: 2.07, rodadas: 14 }, { tipo: 'vistoria', custo: 1, rodadas: 2 }], por_agente: [{ agente: 'implementador', custo: 28.4, chamadas: 22 }, { agente: 'qa', custo: 6.3, chamadas: 20 }, { agente: 'coordenador', custo: 4.1, chamadas: 0 }, { agente: 'seguranca', custo: 1.6, chamadas: 6 }, { agente: 'fiscal', custo: 0.8, chamadas: 3 }], obras: [
      { licenca_id: 'lic-0007', obra_id: 'orcamento-de-obra', obra_nome: 'Orçamento de obra', cliente: 'Eduardo T.', custo: 36.5, rodadas: 40, sem_avanco: 9, passos_por_rodada: 52, cache_pct: 91, por_tipo: { linha: 31.9, pedido: 2.6, ajuda: 2 }, agentes: [{ agente: 'implementador', custo: 22.1 }, { agente: 'qa', custo: 5.2 }, { agente: 'coordenador', custo: 3.1 }] },
      { licenca_id: 'lic-0011', obra_id: 'banco-de-imagens', obra_nome: 'Banco de imagens', cliente: 'Rafael M.', custo: 11.87, rodadas: 16, sem_avanco: 1, passos_por_rodada: 38, cache_pct: 87, por_tipo: { linha: 9.3, pedido: 1.5, ajuda: 0.07, vistoria: 1 } },
    ] }) as PainelConsumo }),
    // Luiz, 18/12/2026: os números do canvas AdminSaude e AdminFunil (são de exemplo).
    saude: () => ok({ saude: { resumo: { atencao: 4, vigiar: 7, saudaveis: 61, ativas: 72 }, obras: [
      { licenca_id: 'l1', obra_id: 'apv', obra_nome: 'APV', cliente: 'João', tipo: 'nuvem-nao-ligou', texto: 'Nuvem escolhida, mas a obra nunca ligou', desde: new Date(Date.now() - 2 * 864e5).toISOString(), detalhe: 'O aviso "ligar agora" já aparece para ele', gravidade: 'atencao' },
      { licenca_id: 'l2', obra_id: 'zoe', obra_nome: 'Zoe Clinic', cliente: 'Zoe', tipo: 'nuvem-falhou', texto: 'A nuvem do GitHub não ligou', desde: new Date(Date.now() - 5 * 36e5).toISOString(), detalhe: 'O GitHub recusou a chave da nuvem: pedir para religar o GitHub', gravidade: 'atencao' },
      { licenca_id: 'l3', obra_id: 'carta', obra_nome: 'Carta Viva', cliente: 'Luiz', tipo: 'esperando-dono', texto: 'Parada esperando o dono', desde: new Date(Date.now() - 3 * 864e5).toISOString(), detalhe: 'Uma pergunta ou aprovação sem resposta', gravidade: 'atencao' },
      { licenca_id: 'l4', obra_id: 'barbearia', obra_nome: 'Barbearia do Zé', cliente: 'Zé', tipo: 'conta-caida', texto: 'Uma conta caiu: o colocar no ar falha', desde: new Date(Date.now() - 40 * 6e4).toISOString(), detalhe: 'Pedir para religar a conta', gravidade: 'atencao' },
      { licenca_id: 'l5', obra_id: 'padua', obra_nome: 'Ponto da Pádua', cliente: 'Pádua', tipo: 'versao-antiga', texto: 'Versão do Atlas antiga (0.1.1140)', desde: new Date(Date.now() - 6 * 864e5).toISOString(), detalhe: 'O computador não abriu o Atlas desde então', gravidade: 'vigiar' },
      { licenca_id: 'l6', obra_id: 'agenda', obra_nome: 'Agenda Mariana', cliente: 'Mariana', tipo: 'cota', texto: 'A cota acabou 4 vezes nesta semana', desde: new Date(Date.now() - 864e5).toISOString(), detalhe: 'Talvez valha sugerir um plano maior do Claude', gravidade: 'vigiar' },
      { licenca_id: 'l7', obra_id: 'lima', obra_nome: 'Orçamentos Lima', cliente: 'Lima', tipo: 'sem-sinal', texto: 'Sem sinal do computador', desde: new Date(Date.now() - 26 * 36e5).toISOString(), detalhe: 'Obra no meio da construção', gravidade: 'vigiar' },
    ] } }),
    funil: (dias: 7 | 30 | 90) => ok({ funil: { dias, total: 214, etapas: [
      { id: 'ideia', nome: 'Ideia', chegaram: 214, pct: 100, tempo_medio_ms: 6 * 6e4 },
      { id: 'estilo', nome: 'Estilo', chegaram: 197, pct: 92, tempo_medio_ms: 4 * 6e4 },
      { id: 'nome', nome: 'Nome', chegaram: 193, pct: 90, tempo_medio_ms: 6e4 },
      { id: 'telas', nome: 'Telas', chegaram: 173, pct: 81, tempo_medio_ms: 22 * 6e4 },
      { id: 'comecar', nome: 'Contas e começar', chegaram: 124, pct: 58, tempo_medio_ms: 38 * 6e4 },
      { id: 'construcao', nome: 'Construção', chegaram: 105, pct: 49, tempo_medio_ms: 2 * 864e5 },
      { id: 'noar', nome: 'No ar', chegaram: 88, pct: 41, tempo_medio_ms: null },
    ], mais_param: { id: 'comecar', de_cada_100: 23 }, mais_demora: { id: 'construcao', ms: 2 * 864e5 }, desistencias: 12 } }),
    travas: () => ok({ travas: { total_7d: 17, obras: [
      { licenca_id: 'lic-0007', obra_id: 'orcamento-de-obra', obra_nome: 'Orçamento de obra', cliente: 'Eduardo T.', paradas: 12, sem_avanco: 9, cota: 3, defeitos: 2, pedidos: 1, retomadas: 4, ultima_em: atras(agora, 40 * 60_000), ultimas: [
        { tipo: 'pedido', texto: 'Pediu a você: falta testar logado no site com a sua conta.', em: atras(agora, 40 * 60_000) },
        { tipo: 'parada', texto: 'Parou sem conseguir avançar. O Atlas vai tentar de novo sozinho.', em: atras(agora, 2 * HORA) },
        { tipo: 'defeito', texto: 'O Atlas tentou 3 vezes e não conseguiu continuar sozinho.', em: atras(agora, 3 * HORA) },
        { tipo: 'parada', texto: 'Parou: a cota do seu plano do Claude acabou. Volta sozinha às 13:30.', em: atras(agora, 9 * HORA) },
      ] },
      { licenca_id: 'lic-0011', obra_id: 'banco-de-imagens', obra_nome: 'Banco de imagens', cliente: 'Rafael M.', paradas: 2, sem_avanco: 2, cota: 0, defeitos: 0, pedidos: 0, retomadas: 1, ultima_em: atras(agora, DIA), ultimas: [
        { tipo: 'parada', texto: 'Parou sem conseguir avançar. O Atlas vai tentar de novo sozinho.', em: atras(agora, DIA) },
      ] },
    ] } }),
    politica: () => ok({ politica: { no_mes: casosPolitica.length + 7, casos: casosPolitica } }),
    decidirPolitica(licencaId, obraId, decisao) { casosPolitica = casosPolitica.map((c) => (c.licenca_id === licencaId && c.obra_id === obraId ? { ...c, situacao: decisao === 'liberar' ? 'liberada' : decisao === 'manter' ? 'mantida' : 'recusada' } : c)); return ok({}) },
    resolverSinalRadar(id) { sinaisRadar = sinaisRadar.filter((x) => x.id !== id); return ok({}) },
    representantes: () => ok({ representantes: reps, resumo: resumoReps(), sem_representante: semRep }),
    verRepresentante(id) {
      const r = reps.find((x) => x.id === id)
      return r ? ok({ representante: r, clientes: r.clientes > 0 ? carteira : [] }) : naoAchou()
    },
    criarRepresentante(d) {
      const codigo = d.codigo.trim().toLowerCase()
      if (reps.some((r) => r.codigo === codigo)) return Promise.resolve({ ok: false as const, mensagem: 'Esse código já é de outro representante. Escolha outro.' })
      const novo = rep(codigo, d.nome.trim(), d.cidade ?? '', d.uf ?? '', 0, 0, 0, 20, 'ativo', { email: d.email.trim().toLowerCase(), telefone: d.telefone ?? null, criado_em: new Date(agora).toISOString(), convite_pendente: true, idioma: d.idioma ?? 'pt', fuso: d.fuso ?? null })
      reps = [...reps, novo]
      return ok({ representante: novo, convite_enviado: true })
    },
    idiomaRepresentante(id, idioma, fuso) {
      const r = reps.find((x) => x.id === id)
      if (!r) return naoAchou()
      const novo: LinhaRepresentante = { ...r, idioma, fuso }
      reps = reps.map((x) => (x.id === id ? novo : x))
      return ok({ representante: novo })
    },
    prepararLoginRepresentante: (id) => (reps.some((r) => r.id === id) ? ok({ login_pronto: true }) : naoAchou()),
    reenviarConvite: (id) => (reps.some((r) => r.id === id) ? ok({ convite_enviado: true }) : naoAchou()),
    situacaoRepresentante(id, situacao) {
      const r = reps.find((x) => x.id === id)
      if (!r) return naoAchou()
      if (r.situacao === 'desligado') return Promise.resolve({ ok: false as const, mensagem: 'Esse representante já foi desligado. Para ele voltar a vender, crie um cadastro novo.' })
      const novo: LinhaRepresentante = situacao === 'desligado' ? { ...r, situacao, desligado_em: new Date(agora).toISOString(), percentual_saida: r.faixa, recebe_ate: new Date(agora).toISOString() } : { ...r, situacao }
      reps = reps.map((x) => (x.id === id ? novo : x))
      return ok({ representante: novo })
    },
    ligarClienteRepresentante(id, email) {
      if (id && !reps.some((r) => r.id === id)) return naoAchou()
      semRep = semRep.filter((v) => v.email !== email.trim().toLowerCase())
      return ok({})
    },
    sair() { /* demonstração: não há sessão para encerrar */ },
  }
}
