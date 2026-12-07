// @vitest-environment node
// O kit (.claude/agents e .claude/skills) pode ter o texto reescrito, mas a estrutura e os gatilhos não podem quebrar.
// (Sem @types/node no projeto: módulos do Node entram por nome em variável.)
const mod = (nome: string): Promise<unknown> => import(/* @vite-ignore */ nome)
interface Fs { readdirSync(p: string): string[]; readFileSync(p: string, e: string): string; existsSync(p: string): boolean }
let fs: Fs, raiz: string

beforeAll(async () => {
  fs = (await mod('node:fs')) as Fs
  const { fileURLToPath } = (await mod('node:url')) as { fileURLToPath(u: string): string }
  const path = (await mod('node:path')) as { resolve(...p: string[]): string }
  raiz = path.resolve(fileURLToPath(import.meta.url), '..', '..', '..', '.claude')
})

function frontmatter(t: string): Record<string, string> {
  const m = t.replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n/)
  if (!m) throw new Error('sem frontmatter')
  const o: Record<string, string> = {}
  for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim() }
  return o
}

const AGENTES = ['corretor', 'designer', 'desempenho', 'despachante', 'escritor', 'fiscal', 'implantador', 'implementador', 'incorporador', 'plantonista', 'qa', 'revisor', 'seguranca', 'sindico', 'vistoriador']
const SKILLS = ['adotar', 'briefing', 'canteiro', 'construir', 'documentar', 'entregar', 'linha', 'prototipo', 'stop-recomendado', 'login-usuarios', 'notificacoes', 'pagamento-cliente', 'lgpd-basico', 'seguranca-base']

test.each(AGENTES)('agente %s mantém nome e descrição (gatilho)', (a) => {
  const f = frontmatter(fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8'))
  expect(f.name).toBe(a)
  expect(f.description.length).toBeGreaterThan(40)
  expect(f.tools).toBeTruthy()
})

test.each(SKILLS)('skill %s mantém nome e descrição (gatilho)', (s) => {
  const f = frontmatter(fs.readFileSync(`${raiz}/skills/${s}/SKILL.md`, 'utf8'))
  expect(f.name).toBe(s)
  expect(f.description.length).toBeGreaterThan(30)
})

test('os gatilhos principais continuam nas descrições', () => {
  const d = (s: string) => frontmatter(fs.readFileSync(`${raiz}/skills/${s}/SKILL.md`, 'utf8')).description
  expect(d('construir')).toContain('/construir')
  expect(d('entregar')).toContain('/entregar')
  expect(d('adotar')).toContain('/adotar')
  expect(d('canteiro')).toContain('/canteiro')
  expect(d('linha')).toContain('/linha')
  expect(d('stop-recomendado')).toContain('/stop-recomendado')
})

test('o roteiro de passos das skills continua no lugar', () => {
  const t = (s: string) => fs.readFileSync(`${raiz}/skills/${s}/SKILL.md`, 'utf8')
  for (const h of ['## 1. Vistoria', '## 2. Hooks do painel', '## 3. Cronograma', '## 4. Protótipo', '## 6. GitHub', '## 7. Encerrar']) expect(t('adotar')).toContain(h)
  for (const h of ['## 0. Antes de começar', '## 3. Vistoria final', '## 4. Produção web', '## 5. Lojas', '## 6. Entrega das chaves']) expect(t('entregar')).toContain(h)
  for (const h of ['### Etapa 1', '### Etapa 2', '### Etapa 3', '### Etapa 4']) expect(t('construir')).toContain(h)
})

test('o formato do PLAN que o escritor ensina continua intacto', () => {
  const t = fs.readFileSync(`${raiz}/agents/escritor.md`, 'utf8')
  for (const c of ['## Milestone 1 — <título curto>', 'peso: 1', 'spec: S1, S3', 'tela: prototipo/index.html#tela-x', '- [ ] Tarefa verificável', 'Notas:']) expect(t).toContain(c)
})

// Pedido do Luiz (22/11/2026): toda etapa passa por revisão de segurança e de desempenho, além do qa.
describe('revisores de segurança e desempenho', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('os dois só apontam: ferramentas de leitura, sem Edit/Write', () => {
    for (const a of ['seguranca', 'desempenho']) {
      const f = frontmatter(agente(a))
      expect(f.tools).not.toMatch(/Edit|Write/)
      expect(agente(a)).toMatch(/VEREDITO: aprovado \| reprovado/)
    }
  })

  test('segurança cobre ataque, vazamento, permissões, segredos e dependências', () => {
    const t = agente('seguranca').toLowerCase()
    for (const c of ['injeção', 'xss', 'rls', 'segredo', 'dependências', 'vazamento', 'senha']) expect(t).toContain(c)
  })

  test('desempenho cobre consultas, bundle, imagens e renderização', () => {
    const t = agente('desempenho').toLowerCase()
    for (const c of ['n+1', 'índice', 'bundle', 'imagens', 'paginação', 'render']) expect(t).toContain(c)
  })

  test('a etapa 3 do /construir chama qa, seguranca e desempenho juntos', () => {
    const e3 = construir().split('### Etapa 3')[1].split('### Etapa 4')[0]
    for (const a of ['`qa`', '`seguranca`', '`desempenho`']) expect(e3).toContain(a)
    expect(e3).toMatch(/em paralelo/)
  })

  test('a medição e o merge exigem todos os revisores chamados aprovados (Luiz, 24/11/2026: seguranca e desempenho só quando relevantes)', () => {
    const e3 = construir().split('### Etapa 3')[1].split('### Etapa 4')[0]
    expect(e3).toMatch(/hooks\/revisores\.cjs/)
    expect(e3).toMatch(/`qa` vale sempre/)
    const e4 = construir().split('### Etapa 4')[1].split('## Bloqueios externos')[0]
    expect(e4).toMatch(/aprovadas pelos revisores chamados/)
  })

  test('o canteiro 3D conhece os dois novos papéis', () => {
    const srv = fs.readFileSync(`${raiz}/canteiro/server.cjs`, 'utf8')
    const cena = fs.readFileSync(`${raiz}/canteiro/cena3d.js`, 'utf8')
    for (const a of ['seguranca', 'desempenho']) {
      expect(srv).toMatch(new RegExp(`PAPEIS = \\[[^\\]]*'${a}'`))
      expect(cena).toMatch(new RegExp(`\\n  ${a}: +\\{ nome:`))
    }
  })
})

// M63 (Luiz, 25/11/2026): "colocar um paisagismo no entorno ali do prédio ... e aí agora é venda ... fica mais lúdico". Sempre em 3D.
describe('canteiro 3D no fim da obra: jardim e stand de vendas', () => {
  const ler = (a: string) => fs.readFileSync(`${raiz}/canteiro/${a}`, 'utf8')
  test('o servidor do canteiro conta à cena a fase do lançamento (nada, obra, pronto)', () => {
    const srv = ler('server.cjs')
    expect(srv).toMatch(/function faseLancamento\(/)
    expect(srv).toMatch(/lancamento: faseLancamento\(RAIZ\)/)
    for (const a of ['incorporador', 'sindico']) expect(srv).toMatch(new RegExp(`PAPEIS = \\[[^\\]]*'${a}'`))
  })
  test('a cena tem o jardim (só com o prédio pronto) e o stand (obra → pronto, com a placa Vendas)', () => {
    const cena = ler('cena3d.js')
    expect(cena).toMatch(/const jardim = new THREE\.Group\(\)/)
    expect(cena).toMatch(/jardim\.visible = pctVisto >= 99\.9/)
    expect(cena).toMatch(/const stand = new THREE\.Group\(\)/)
    expect(cena).toMatch(/standObra\.visible = faseLanc === 'obra'/)
    expect(cena).toMatch(/standPronto\.visible = faseLanc === 'pronto'/)
    expect(cena).toMatch(/'VENDAS'/)
    for (const a of ['incorporador', 'sindico']) expect(cena).toMatch(new RegExp(`\\n  ${a}: +\\{ nome:`))
  })
})

// M37 (Luiz, 23/11/2026): o retrato do canteiro — a cena ganha vida com o mouse e guarda o retrato de quando o mouse sai.
describe('canteiro 3D: retrato para o cartão do Canteiro de obras', () => {
  test('a cena responde só a quem a embute com um retrato JPEG desenhado na hora', () => {
    const cena = fs.readFileSync(`${raiz}/canteiro/cena3d.js`, 'utf8')
    expect(cena).toMatch(/ev\.source !== window\.parent/)
    expect(cena).toMatch(/ev\.data\.tipo !== 'atlas:retrato'/)
    expect(cena).toMatch(/renderer\.render\(cena, camera\);\s*\n\s*const imagem = renderer\.domElement\.toDataURL\('image\/jpeg'/)
    expect(cena).toMatch(/removeEventListener\('message', aoPedirRetrato\)/)
  })
})

// Luiz, 05/12/2026: "os produtos construídos no Atlas tenham o máximo de segurança contra ataques e vazamentos".
describe('segurança das obras', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const skill = (s: string) => fs.readFileSync(`${raiz}/skills/${s}/SKILL.md`, 'utf8')

  test('a capacidade seguranca-base existe, é obrigatória e cobre as proteções de base', () => {
    const f = frontmatter(skill('seguranca-base'))
    expect(f.name).toBe('seguranca-base')
    expect(f.description).toMatch(/obrigatória/i)
    const t = skill('seguranca-base')
    for (const re of [/docs\/seguranca\.json/, /row level security/i, /security_invoker/, /Content-Security-Policy/, /frame-ancestors/, /nosniff/, /limite de tentativas/i, /valida[çc][ãa]o no servidor/i, /service_role/, /pasta.*privada|bucket.*privad/i, /hooks\/seguranca-auto\.cjs/, /motivo/]) expect(t).toMatch(re)
  })

  test('quem constrói aplica a seguranca-base em toda obra', () => {
    expect(agente('implementador')).toMatch(/skill `seguranca-base`/)
  })

  test('a documentação da obra nasce com a seção de segurança (quem pode ver e mudar o quê)', () => {
    const t = agente('escritor')
    expect(t).toMatch(/Segurança: quem pode ver e mudar o quê/)
    expect(t).toMatch(/docs\/seguranca\.json/)
  })

  test('os revisores rodam a conferência por máquina antes de ler o código', () => {
    for (const a of ['seguranca', 'vistoriador']) expect(agente(a)).toMatch(/node \.claude\/hooks\/seguranca-auto\.cjs --pacotes/)
  })

  test('a vistoria final olha o sistema inteiro contra ataque (não só segredos e tranca)', () => {
    const t = agente('vistoriador')
    for (const re of [/sistema inteiro/i, /trocando o id/i, /inje[çc][ãa]o/i, /webhook/i, /limite de tentativas/i, /cabeçalhos/i, /docs\/seguranca\.json/]) expect(t).toMatch(re)
  })

  test('o seguranca entra em toda etapa que mexe em código (o /construir diz isso)', () => {
    const e3 = skill('construir').split('### Etapa 3')[1].split('### Etapa 4')[0]
    expect(e3).toMatch(/`seguranca`[^\n]*toda etapa que mexe em código/)
  })
})

// Revisão agente a agente (Luiz, 05/12/2026) — 1. designer.
describe('designer: design system completo, legível e cobrado depois', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')

  test('o designer escolhe pouco e gera o arquivo pelo mesmo molde do app, num modelo mais barato', () => {
    const f = frontmatter(agente('designer'))
    expect(f.model).toBe('sonnet')
    expect(f.tools).toMatch(/Bash/)
    const t = agente('designer')
    expect(t).toMatch(/node \.claude\/hooks\/design-system\.cjs/)
    for (const re of [/AJUSTE/, /contraste|dá para ler/i, /celular/i, /Origem: (reaproveitado|criado)/]) expect(t).toMatch(re)
  })

  test('quem constrói usa as variáveis do design system, nunca valor solto', () => {
    expect(agente('implementador')).toMatch(/var\(--/)
    expect(agente('implementador')).toMatch(/design-system\.md/)
  })

  test('o qa cobra o design system em toda etapa com tela (cor, letra e espaço soltos são achado)', () => {
    const t = agente('qa')
    expect(t).toMatch(/\*\*Design system\*\*/)
    expect(t).toMatch(/var\(--/)
    expect(t).toMatch(/44px/)
  })
})

// Revisão agente a agente (Luiz, 05/12/2026) — 2. escritor: o projeto da obra, escrito sozinho antes da primeira etapa.
describe('escritor: projeto da obra', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('o escritor sabe escrever o projeto.md da obra do Atlas, em português simples, com as quatro partes', () => {
    const t = agente('escritor')
    expect(t).toMatch(/## Modo projeto da obra/)
    for (const re of [/projeto\.md/, /## O que o sistema guarda/, /## Quem pode ver e mudar/, /## Regras/, /\*\*R1\.\*\*/, /Exemplo:/, /## O que cada tela usa/, /docs\/seguranca\.json/, /não invente/i, /120 linhas/]) expect(t).toMatch(re)
  })

  test('a /construir manda escrever o projeto antes da primeira etapa, sem perguntar nada ao cliente', () => {
    const t = construir()
    expect(t).toMatch(/### Projeto da obra/)
    expect(t).toMatch(/`escritor`/)
    expect(t).toMatch(/projeto\.md/)
    expect(t).toMatch(/sem perguntar|não pergunte/i)
    expect(t.indexOf('### Projeto da obra')).toBeLessThan(t.indexOf('### Etapa 1'))
  })

  test('quem constrói lê o projeto, segue os nomes dele e transforma cada regra em teste', () => {
    const t = agente('implementador')
    expect(t).toMatch(/projeto\.md/)
    expect(t).toMatch(/cada regra \(R1, R2/i)
    expect(t).toMatch(/atualize o `projeto\.md`/)
  })

  test('o qa confere as entregas da etapa e as regras do projeto', () => {
    const t = agente('qa')
    expect(t).toMatch(/projeto\.md/)
    expect(t).toMatch(/regra.*sem teste/i)
  })
})

// Revisão agente a agente (Luiz, 05/12/2026, "siga assim" às 21h31) — 3. revisor e 11. vistoriador ligados ao app.
describe('revisor e vistoriador trabalham nas obras do app', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('depois de escrito, o projeto passa pela conferência por máquina; se reprovar, o revisor corrige uma vez e a obra segue', () => {
    const t = construir().split('### Projeto da obra')[1].split('### Etapa 1')[0]
    expect(t).toMatch(/node \.claude\/hooks\/projeto-conferir\.cjs/)
    expect(t).toMatch(/`revisor`/)
    expect(t).toMatch(/Modo projeto da obra/)
    expect(t).toMatch(/uma vez/)
    expect(t).toMatch(/sem perguntar|não pergunte/i)
    expect(t).toMatch(/a obra não para/)
  })

  test('o revisor tem o modo projeto da obra, usa a conferência por máquina e roda no sonnet', () => {
    const f = frontmatter(agente('revisor'))
    expect(f.model).toBe('sonnet')
    expect(f.tools).toMatch(/Bash/)
    const t = agente('revisor')
    expect(t).toMatch(/## Modo projeto da obra/)
    expect(t).toMatch(/node \.claude\/hooks\/projeto-conferir\.cjs/)
    expect(t).toMatch(/suposição do Atlas/)
    expect(t).toMatch(/não invente/i)
  })

  test('a vistoria do app e o agente vistoriador leem os MESMOS pontos (um lugar só para melhorar)', async () => {
    const { createRequire } = (await import('node:module')) as { createRequire(u: string): (m: string) => unknown }
    const { ITENS_DA_VISTORIA, PEDIDO_VISTORIA } = createRequire(import.meta.url)('../../app/adaptadores/no-ar.cjs') as { ITENS_DA_VISTORIA: string[]; PEDIDO_VISTORIA: string }
    expect(ITENS_DA_VISTORIA.length).toBeGreaterThanOrEqual(6)
    const t = agente('vistoriador')
    for (const item of ITENS_DA_VISTORIA) { expect(t).toContain(item); expect(PEDIDO_VISTORIA).toContain(item) }
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Sim" às 04h56) — 5. implementador: fundação pronta, teste antes do código,
// uma verificação só e correção enxuta.
describe('implementador: fundação pronta, teste primeiro, uma verificação só, correção enxuta', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('a /construir confere a fundação por código, uma vez, antes de tudo, sem perguntar e sem parar a obra', () => {
    const t = construir()
    expect(t.indexOf('### Fundação da obra')).toBeGreaterThan(0)
    expect(t.indexOf('### Fundação da obra')).toBeLessThan(t.indexOf('### Projeto da obra'))
    const f = t.split('### Fundação da obra')[1].split('### Projeto da obra')[0]
    expect(f).toMatch(/node \.claude\/hooks\/fundacao\.cjs/)
    expect(f).toMatch(/600000/)
    expect(f).toMatch(/chore: fundação da obra/)
    expect(f).toMatch(/Fundação pronta: o sistema já abre e os testes passam\./)
    expect(f).toMatch(/a obra não para/)
    expect(f).not.toMatch(/AskUserQuestion|pergunte ao cliente/)
  })

  test('o implementador constrói em cima da fundação: não recria a base nem troca tecnologia ou versão', () => {
    const t = agente('implementador')
    expect(t).toMatch(/## Fundação/)
    const f = t.split('## Fundação')[1].split('\n## ')[0]
    for (const re of [/src\/teste-preparo\.ts/, /não recrie/i, /nem troque/i, /src\/lib\/supabase\.ts/, /src\/styles\/tokens\.css/, /vercel\.json/, /App\.tsx/]) expect(f).toMatch(re)
  })

  test('teste antes do código: para cada regra e cada entrega, o teste é escrito e visto falhar primeiro', () => {
    const t = agente('implementador')
    expect(t).toMatch(/\*\*Teste primeiro\*\*/)
    const p = t.split('**Teste primeiro**')[1].split('\n- ')[0]
    expect(p).toMatch(/veja (ele )?falhar/i)
    expect(p).toMatch(/só então/i)
    expect(p).toMatch(/R1, R2/)
    expect(p).toMatch(/entrega/)
  })

  test('uma verificação só: o implementador roda o rápido; montar e o resto ficam com a conferência automática do PR', () => {
    const t = agente('implementador')
    expect(t).not.toMatch(/verificação completa do projeto: lint, tipos, formatação, testes, build e e2e/)
    expect(t).toMatch(/npm run typecheck/)
    expect(t).toMatch(/uma vez/)
    expect(t).toMatch(/conferência automática/)
    const q = agente('qa')
    expect(q).toMatch(/não rode de novo/i)
    expect(q).toMatch(/conferência automática/)
    const e2 = construir().split('### Etapa 2')[1].split('### Etapa 3')[0]
    expect(e2).toMatch(/ausente[^\n]*npm run build/)
  })

  test('correção enxuta: quem corrige recebe os achados e os arquivos, e lê só isso', () => {
    const t = agente('implementador')
    expect(t).toMatch(/## Correção/)
    const c = t.split('## Correção')[1].split('\n## ')[0]
    expect(c).toMatch(/só os arquivos/i)
    expect(c).toMatch(/não releia/i)
    expect(c).toMatch(/fix\(mN\): review fixes/)
    const e3 = construir().split('### Etapa 3')[1].split('### Etapa 4')[0]
    expect(e3).toMatch(/Arquivos: </)
    const e2 = construir().split('### Etapa 2')[1].split('### Etapa 3')[0]
    expect(e2).toMatch(/Corrija o CI[^\n]*Arquivos: </)
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, aprovado às 05h39) — 6. qa: conferência por máquina, sem trabalho dobrado com o
// seguranca, tela de verdade sempre, aparência sem rodada inteira, um inspetor por etapa e o que não é achado.
describe('qa: máquina primeiro, tela de verdade sempre, sem rodada à toa', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const e3 = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8').split('### Etapa 3')[1].split('### Etapa 4')[0]

  test('1. a conferência por máquina roda antes e o inspetor recebe a lista pronta, sem procurar de novo', () => {
    expect(e3()).toMatch(/node \.claude\/hooks\/qa-auto\.cjs <base> --milestone N/)
    expect(e3()).toMatch(/Conferência por máquina: </)
    const q = agente('qa')
    expect(q).toMatch(/Conferência por máquina/)
    expect(q).toMatch(/não procure de novo/i)
    expect(q).not.toMatch(/grep -nE/)
    expect(agente('implementador')).toMatch(/node \.claude\/hooks\/qa-auto\.cjs/)
    expect(agente('implementador')).toMatch(/número da regra no nome do teste/)
  })

  test('2. segurança é do técnico de segurança: o inspetor não repete', () => {
    const q = agente('qa')
    expect(q).toMatch(/`seguranca`[^\n]*não repita/i)
    expect(q).not.toMatch(/bugs, segurança, isolamento entre empresas e permissões/)
  })

  test('3. etapa que mexe em tela: abrir o sistema de verdade, no celular e no computador, é obrigatório', () => {
    const q = agente('qa')
    expect(q).toMatch(/## Tela de verdade/)
    const t = q.split('## Tela de verdade')[1].split('\n## ')[0]
    for (const re of [/sempre/i, /--celular/, /ao-vivo\.cjs/, /print/, /protótipo/, /NÃO DEU PARA ABRIR/, /AVISO AO DONO/, /não é achado/i, /nunca peça login/i]) expect(t).toMatch(re)
    expect(q).toMatch(/^TELA: /m)
  })

  test('o aviso ao dono chega como veio, uma vez, e a obra segue (Luiz: "basta isso para eu avançar")', () => {
    const t = e3()
    expect(t).toMatch(/AVISO AO DONO/)
    expect(t).toMatch(/como está/)
    expect(t).toMatch(/uma vez/)
    expect(t).toMatch(/a obra não para/)
    expect(t).toMatch(/conferido sem o navegador/)
  })

  test('4. achado só de aparência: a turma corrige e a máquina reconfere, sem chamar o inspetor de novo', () => {
    expect(agente('qa')).toMatch(/\[aparência\]/)
    const t = e3()
    expect(t).toMatch(/\[aparência\]/)
    expect(t).toMatch(/não chame o `qa` de novo/)
    expect(t).toMatch(/qa-auto: limpo/)
  })

  test('5. um inspetor só por etapa, mesmo com várias telas', () => {
    expect(e3()).not.toMatch(/chame um `qa` por tela/)
    expect(e3()).toMatch(/um `qa` só/)
    expect(agente('qa')).toMatch(/todas as telas/)
  })

  test('6. o que não é achado está escrito (tarefa ainda não marcada no plano é de propósito)', () => {
    const q = agente('qa')
    expect(q).toMatch(/## O que não é achado/)
    const t = q.split('## O que não é achado')[1].split('\n## ')[0]
    for (const re of [/- \[ \]/, /Notas/, /outro milestone|outra etapa/, /gosto/i]) expect(t).toMatch(re)
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Aprovado os 5 itens" às 07h23) — 4. despachante: a papelada do GitHub por código.
describe('despachante: a papelada do GitHub é feita por código, antes de tudo', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('a /construir roda a papelada uma vez, antes da fundação e do projeto', () => {
    const t = construir()
    expect(t.indexOf('### Papelada do GitHub')).toBeGreaterThan(0)
    expect(t.indexOf('### Papelada do GitHub')).toBeLessThan(t.indexOf('### Fundação da obra'))
    const p = t.split('### Papelada do GitHub')[1].split('### Fundação da obra')[0]
    expect(p).toMatch(/node \.claude\/hooks\/papelada\.cjs/)
    expect(p).toMatch(/Repositório no GitHub: ligado/)
    expect(p).toMatch(/papelada: pronta/)
  })

  test('nome repetido: para e pergunta ao dono com a explicação e as opções como vieram (decisão do Luiz), e depois cria com o nome escolhido', () => {
    const p = construir().split('### Papelada do GitHub')[1].split('### Fundação da obra')[0]
    expect(p).toMatch(/nome repetido/)
    expect(p).toMatch(/pare e pergunte/i)
    expect(p).toMatch(/como vieram/)
    expect(p).toMatch(/--nome/)
    expect(p).toMatch(/nunca escolha o nome sozinho/i)
    expect(construir().split('## Quando parar e perguntar')[1]).toMatch(/nome repetido/)
  })

  test('o que só o dono resolve chega como aviso pronto; falha desconhecida vai para o despachante', () => {
    const p = construir().split('### Papelada do GitHub')[1].split('### Fundação da obra')[0]
    expect(p).toMatch(/AVISO AO DONO/)
    expect(p).toMatch(/como está/)
    expect(p).toMatch(/papelada: falhou[^\n]*`despachante`/)
  })

  test('a fundação e o projeto contam com o repositório já existir', () => {
    const f = construir().split('### Fundação da obra')[1].split('### Projeto da obra')[0]
    expect(f).not.toMatch(/se houver remoto/)
  })

  test('o despachante começa pelo script e só investiga o que ele não resolveu; nunca torna público nem usa a pasta de cima', () => {
    const t = agente('despachante')
    expect(t).toMatch(/node \.claude\/hooks\/papelada\.cjs/)
    expect(t).toMatch(/só investigue/i)
    expect(t).toMatch(/privado/)
    expect(t).toMatch(/pasta ACIMA/)
    expect(t).not.toMatch(/Reinstale o Atlas pelo link do e-mail; o instalador traz o Git"/)
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Vamos fazer todos os itens, inclusive o 4" às 08h29) — 7. seguranca.
describe('seguranca: a máquina aponta, a revisão é proporcional e o furo entre contas se prova tentando', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')

  test('1. a máquina roda com o que a etapa mudou e entrega as suspeitas com arquivo e linha; o técnico julga', () => {
    const t = agente('seguranca')
    expect(t).toMatch(/node \.claude\/hooks\/seguranca-auto\.cjs --pacotes --base <base>/)
    expect(t).toMatch(/`suspeitas`/)
    expect(t).toMatch(/suspeita não é veredito|não é veredito/i)
  })

  test('2. o técnico não repete a busca de segredos nem a conferência de pacotes que a máquina já fez', () => {
    const t = agente('seguranca')
    expect(t).not.toMatch(/git grep -nIE/)
    expect(t).not.toMatch(/Rode `npm audit/)
    expect(t).toMatch(/a máquina já (conferiu|procurou)/)
  })

  test('3. revisão proporcional: completa em área sensível, curta em etapa só de tela; o técnico entra em toda etapa', () => {
    const t = agente('seguranca')
    expect(t).toMatch(/## Tamanho da revisão/)
    const p = t.split('## Tamanho da revisão')[1].split('\n## ')[0]
    expect(p).toMatch(/`revisao`/)
    expect(p).toMatch(/completa/)
    expect(p).toMatch(/curta/)
    expect(p).toMatch(/na dúvida, completa/i)
  })

  test('4. cliente ver o dado do outro: na etapa o técnico confere as regras tabela por tabela; a prova de verdade é o teste do vizinho do Atlas, ao colocar no ar', () => {
    const t = agente('seguranca')
    expect(t).toMatch(/## Um cliente não alcança o dado do outro/)
    const p = t.split('## Um cliente não alcança o dado do outro')[1].split('\n## ')[0]
    for (const re of [/ler, criar, mudar e apagar/, /teste do vizinho/i, /Colocar no ar/, /achado \*\*alto\*\*/, /teste automático/]) expect(p).toMatch(re)
    expect(p).not.toMatch(/crie (duas )?contas/i) // durante a obra ainda não existe banco: quem tenta de verdade é o Atlas, por código
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Aprovo e concordo" às 09h05) — 8. desempenho.
describe('desempenho: a máquina mede e aponta, a régua é a do pequeno negócio', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const e3 = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8').split('### Etapa 3')[1].split('### Etapa 4')[0]

  test('1. a conferência por máquina vem antes: o engenheiro recebe os pontos e as suspeitas e não procura de novo', () => {
    const t = agente('desempenho')
    expect(t).toMatch(/node \.claude\/hooks\/desempenho-auto\.cjs <base>/)
    expect(t).toMatch(/\[máquina\]/)
    expect(t).toMatch(/\[suspeita\]/)
    expect(t).toMatch(/não procure de novo/i)
    expect(agente('implementador')).toMatch(/node \.claude\/hooks\/desempenho-auto\.cjs/)
  })

  test('2. quem decide se o engenheiro entra é o conteúdo da etapa (o revisores.cjs já lê)', () => {
    expect(e3()).toMatch(/pelo que a etapa faz/)
  })

  test('3. régua do pequeno negócio: reprova o que trava com uso real; ajuste fino é anotação, sem rodada', () => {
    const t = agente('desempenho')
    expect(t).toMatch(/## A régua/)
    const r = t.split('## A régua')[1].split('\n## ')[0]
    expect(r).toMatch(/pequeno negócio/)
    expect(r).toMatch(/milhares/)
    expect(r).not.toMatch(/100 vezes/)
    expect(t).not.toMatch(/Pense em 100 vezes mais dados/)
    expect(r).toMatch(/não é achado|não reprova/i)
  })

  test('4. o que a máquina sabe reconferir não chama o engenheiro de novo', () => {
    const t = e3()
    expect(t).toMatch(/\[máquina\]/)
    expect(t).toMatch(/não chame o `desempenho` de novo/)
    expect(t).toMatch(/desempenho-auto: limpo/)
  })

  test('5. a velocidade de verdade é medida pelo Atlas ao colocar no ar; o engenheiro não promete número que não mediu', () => {
    const t = agente('desempenho')
    expect(t).toMatch(/Colocar no ar/)
    expect(t).toMatch(/não invente número|nunca invente número/i)
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Aprovo os 5 e vamos de opção A" às 09h36) — 9. fiscal.
describe('fiscal: um comando só, mesmos passos, dados de verdade protegidos', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('1. conferir no computador é um comando só (--local): sem servidor em segundo plano, sem pkill', () => {
    const t = agente('fiscal')
    expect(t).toMatch(/ao-vivo\.cjs --local/)
    expect(t).not.toMatch(/run_in_background/)
    expect(t).not.toMatch(/pkill/)
    expect(t).not.toMatch(/npm run preview/)
  })

  test('2. o "antes" guarda os passos e o "depois" repete os mesmos', () => {
    const t = agente('fiscal')
    expect(t).toMatch(/--pedido pNNN --momento reproduzir/)
    expect(t).toMatch(/--pedido pNNN --momento confirmar/)
    expect(t).toMatch(/mesmos passos/i)
  })

  test('passos na própria linha do comando: qa e fiscal não criam arquivo com echo/cat nem juntam comandos (teste pago de 06/12/2026)', () => {
    for (const nome of ['fiscal', 'qa']) {
      const t = agente(nome)
      expect(t).toMatch(/--passos-json '/)
      expect(t).toMatch(/a obra nega o comando inteiro quando uma parte dele não é liberada/)
      expect(t).not.toMatch(/--passos \.atlas\/ao-vivo\/passos\.json/)
    }
  })

  test('3. não reproduziu: tenta de novo e, sem ver o defeito, para e pergunta ao dono com botões (opção A do Luiz)', () => {
    const t = agente('fiscal')
    expect(t).toMatch(/RESULTADO: [^\n]*não reproduziu/)
    expect(t).toMatch(/como o dono|conta do dono/i)
    const c = construir()
    expect(c).toMatch(/não reproduziu/)
    expect(c).toMatch(/Não consegui ver o problema que você contou/)
    expect(c).toMatch(/Em qual tela ele aparece\?/)
    expect(c.split('## Quando parar e perguntar')[1]).toMatch(/não reproduziu/)
    expect(c).toMatch(/não mande consertar o que ninguém viu quebrado/i)
  })

  test('4. dados e pessoas de verdade: só conta de teste, dado marcado e apagado, nunca apaga, cobra ou avisa gente real', () => {
    const t = agente('fiscal')
    expect(t).toMatch(/## Dados e pessoas de verdade/)
    const p = t.split('## Dados e pessoas de verdade')[1].split('\n## ')[0]
    for (const re of [/teste-atlas/, /nunca (mude|apague)/i, /"seguro": true/, /conferido até/i, /cobra|cobran/i, /mensagem/i]) expect(p).toMatch(re)
  })

  test('5. sempre nos dois tamanhos, e o aviso do navegador segue como veio', () => {
    const t = agente('fiscal')
    expect(t).toMatch(/--os-dois/)
    expect(t).toMatch(/AVISO AO DONO/)
  })
})

// Revisão agente a agente (Luiz, 06/12/2026, "Sim" às 10h10) — 10. plantonista.
describe('plantonista: a espera cresce sozinha, o que é do dono não o chama e trava longa avisa', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  const construir = () => fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')

  test('1. sem a data do serviço, o plantonista não inventa data: o livro reagenda sozinho', () => {
    const t = agente('plantonista')
    expect(t).toMatch(/reagenda sozinho/)
    expect(t).toMatch(/não invente/i)
  })

  test('2. o que espera o dono não é dele', () => {
    expect(agente('plantonista')).toMatch(/espera um passo do dono[^\n]*não aparece/i)
  })

  test('3. o aviso de trava longa chega ao dono como veio, uma vez', () => {
    const t = agente('plantonista')
    expect(t).toMatch(/AVISO AO DONO/)
    expect(t).toMatch(/^AVISO AO DONO: /m)
    const e1 = construir().split('### Etapa 1')[1].split('### Etapa 2')[0]
    expect(e1).toMatch(/AVISO AO DONO/)
    expect(e1).toMatch(/como está/)
  })

  test('a regra da Vercel que não publica sozinha fica dentro de "Como trabalhar", antes da resposta final', () => {
    const t = agente('plantonista')
    expect(t.indexOf('TEAM_ACCESS_REQUIRED')).toBeGreaterThan(0)
    expect(t.indexOf('TEAM_ACCESS_REQUIRED')).toBeLessThan(t.indexOf('## Resposta final'))
  })
})

// Pente-fino de 06/12/2026 (do primeiro ao último agente, depois das 15 revisões): o que um agente promete tem de caber no que o
// outro faz. Achados do teste pago: comando composto negado (ninguém testava na tela) e privacidade vista só na vistoria final.
describe('pente-fino: os agentes não se atrapalham', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')

  test.each(AGENTES)('agente %s: quem usa o Bash sabe que a obra só libera comando simples', (a) => {
    const t = agente(a)
    if (!/Bash/.test(frontmatter(t).tools)) return
    expect(/Comandos na obra do Atlas\.|só aceita comandos conhecidos|só libera comandos simples/.test(t)).toBe(true)
  })

  test('agente que não tem como gravar arquivo não é mandado gravar arquivo de passos', () => {
    for (const a of AGENTES) {
      const t = agente(a)
      if (/\bWrite\b/.test(frontmatter(t).tools)) continue
      expect(t, a).not.toMatch(/escreva em `\.atlas\/ao-vivo\/passos\.json`|Escreva um arquivo de passos/)
    }
  })

  test('obra sem banco ainda: o qa e o fiscal sabem que tela com login não abre antes do "Colocar no ar" e que isso não é achado', () => {
    expect(agente('qa')).toMatch(/SEM BANCO AINDA/)
    expect(agente('qa')).toMatch(/não é achado nem reprova/)
    expect(agente('fiscal')).toMatch(/SEM BANCO AINDA/)
    expect(agente('fiscal')).not.toMatch(/o `\.env` local/)
  })

  test('privacidade conferida na etapa, não só na vistoria final: o implementador roda a conferência com o número do milestone', () => {
    expect(agente('implementador')).toMatch(/qa-auto\.cjs main --milestone N/)
    expect(agente('implementador')).toMatch(/--local --passos-json/)
    expect(agente('implementador')).not.toMatch(/ao-vivo\.cjs <endereço> --passos <arquivo>/)
  })
})

// Banco de amostra (Luiz, 06/12/2026, 16h29: caminho A): o qa vê as telas de dentro antes de existir banco de verdade.
describe('banco de amostra: quem escreve, quem confere e quem guarda', () => {
  const agente = (a: string) => fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')
  test('implementador: registros de exemplo inventados, com os nomes do projeto, e nunca a amostra dentro do sistema', () => {
    const t = agente('implementador')
    expect(t).toMatch(/## Registros de exemplo \(banco de amostra\)/)
    expect(t).toMatch(/src\/amostra\/dados\.ts/)
    expect(t).toMatch(/Dados \*\*inventados\*\*, sempre/)
    expect(t).toMatch(/Nunca importe a amostra numa tela/)
    expect(t).toMatch(/amostra-<papel>/)
  })
  test('qa: com a amostra abre todas as telas; tela vazia por falta de exemplo é achado; a amostra não prova as travas', () => {
    const t = agente('qa')
    expect(t).toMatch(/AMOSTRA: …/)
    expect(t).toMatch(/abra \*\*todas\*\* as telas da etapa/)
    expect(t).toMatch(/amostra: falta registro de exemplo/)
    expect(t).toMatch(/A amostra não prova as travas do banco/)
  })
  test('segurança e fiscal sabem o que é a amostra', () => {
    expect(agente('seguranca')).toMatch(/banco de amostra fora do lugar/)
    expect(agente('fiscal')).toMatch(/AMOSTRA: …/)
  })
})

// Rodada paga de 06/12/2026 (17h13): a tela só oferecia horários de hoje, já tinha passado das 19h, e a obra parou esperando o outro dia.
test('conferência que não chega ao fim por causa da hora ou por falta de dado não segura a obra', () => {
  const fiscal = fs.readFileSync(`${raiz}/agents/fiscal.md`, 'utf8')
  expect(fiscal).toMatch(/Não deu para chegar ao ponto por causa da hora ou por falta de dado/)
  expect(fiscal).toMatch(/nunca peça para esperar o relógio/)
  const skill = fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')
  expect(skill).toMatch(/\*\*Nunca\*\* abra ocorrência para esperar o relógio/)
  expect(skill).toMatch(/conferido até <passo>: <motivo>/)
})

// Luiz (06/12/2026, 18h46: "Sim! Vamos de A"): pedido de mudança não tem defeito para reproduzir antes.
// Luiz (06/12/2026, 20h28: "2"): o fiscal no pedido de mudança é tarefa fixa da etapa; o coordenador não pode pular nem marcar sem chamar.
test('pedido de mudança: a tarefa "Conferir depois de pronto (fiscal)" só é marcada com a resposta do fiscal', () => {
  const skill = fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')
  expect(skill).toMatch(/tarefa `Conferir depois de pronto \(fiscal\)`/)
  expect(skill).toMatch(/Nunca marque essa tarefa sem ter chamado o `fiscal`/)
  const fiscal = fs.readFileSync(`${raiz}/agents/fiscal.md`, 'utf8')
  expect(fiscal).toMatch(/termine na tela que mudou, com um print dela/)
})

// 07/12/2026 (rodada paga das 21h18 de 06/12): o fiscal foi chamado duas vezes no mesmo pedido, a segunda "só para o celular".
test('pedido de mudança: um comando só cobre computador e celular, e o coordenador não chama o fiscal de novo para o celular', () => {
  const fiscal = fs.readFileSync(`${raiz}/agents/fiscal.md`, 'utf8')
  expect(fiscal).toMatch(/--local --os-dois --pedido pNNN --momento confirmar --passos-json/)
  expect(fiscal).toMatch(/No resultado, diga as duas telas: `computador: … · celular: …`/)
  const skill = fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')
  expect(skill).toMatch(/Não chame o `fiscal` de novo só para o celular/)
})

test('pedido de mudança: o fiscal confere só depois; conserto continua antes e depois', () => {
  const skill = fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')
  expect(skill).toMatch(/que traz a tarefa `Reproduzir antes de mexer`/)
  expect(skill).toMatch(/Sem essa tarefa, o pedido é uma mudança/)
  const fiscal = fs.readFileSync(`${raiz}/agents/fiscal.md`, 'utf8')
  expect(fiscal).toMatch(/\*\*Conserto ou mudança\?\*\*/)
  expect(fiscal).toMatch(/tem só o `confirmar`/)
  expect(fiscal).toMatch(/rode \*\*uma vez\*\*/)
})

// Revisão geral (Luiz, 07/12/2026: "deixa esse botão de revisão geral pronto para todos"). O milestone "Revisão geral pNNN"
// não constrói nada; os quatro especialistas conferem o sistema inteiro e o hook grava o resultado por regra fixa.
test('revisão geral: a skill não abre branch nem PR, chama os quatro especialistas e grava pelo hook', () => {
  const skill = fs.readFileSync(`${raiz}/skills/construir/SKILL.md`, 'utf8')
  expect(skill).toMatch(/`Revisão geral pNNN` \*\*não constrói nada\*\*/)
  expect(skill).toMatch(/sem branch, sem implementador, sem PR, sem merge/)
  expect(skill).toMatch(/node \.claude\/hooks\/revisao-geral\.cjs gravar --json/)
  expect(skill).toMatch(/Não corrija nada: quem decide o conserto é o dono/)
  for (const a of ['seguranca', 'qa', 'desempenho', 'fiscal']) expect(fs.readFileSync(`${raiz}/agents/${a}.md`, 'utf8')).toMatch(/\*\*Revisão geral\*\* \(a entrada começa com `Revisão geral`\)/)
  expect(fs.readFileSync(`${raiz}/agents/desempenho.md`, 'utf8')).toMatch(/desempenho-auto\.cjs --tudo/)
})
