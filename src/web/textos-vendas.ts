// Textos da página de vendas nos dois idiomas (M31, Luiz em 26/11/2026; protótipos F00Vendas e F00VendasEN).
// O português continua morando em conteudo.ts (o Luiz edita lá); o inglês mora aqui, com o MESMO formato: o TypeScript
// acusa qualquer texto que faltar em inglês.
import type { NomeIcone } from '../ui'
import type { Dicionario } from '../i18n/idioma'
import * as PT from './conteudo'

export type TextosVendas = {
  entrar: string
  nav: { como: string; testar: string; preco: string; duvidas: string; secoes: string }
  queroOMeu: string
  selo: string
  titulo: string
  apoio: string
  videoTitulo: string
  assista: string
  videoReservado: string
  construir: string
  verExemplos: string
  plataformas: { rotulo: string; extra: string }
  tres: { titulo: string; destaque: string; apoio: string; passo: (n: number) => string; ia: string; iaTitulo: string; iaApoio: string }
  tresPassos: Array<{ nome: string; icone: NomeIcone; apoio: string }>
  exemplosCab: { mono: string; titulo: string; texto: string }
  exemplos: Array<{ icone: NomeIcone; nome: string; txt: string }>
  formas: Array<{ icone: NomeIcone; txt: string }>
  pronto: { mono: string; titulo: string; texto: string; mes: string; comecar: string; aria: (nome: string) => string; avisoNegrito: string; aviso: string }
  prateleira: PT.ItemPronto[]
  precoPronto: { avista: string; mensalidade: string }
  selos: string[]
  iaEtapas: string[]
  equipe: { mono: string; titulo: string; pontos: string[]; ver: string; fechar: string }
  prontoMais: string
  testar: { mono: string; titulo: string; texto: string; limites: string; video: string }
  prontoPreco: { gratis: string; dentro: string; comoChega: string; tela: (nome: string, n: number) => string }
  avisoClaude: { titulo: string; texto: string; aria: string }
  duvidasCab: { mono: string; titulo: string }
  duvidas: Array<{ p: string; r: string; chip?: string }>
  final: { titulo: string; apoio: string }
  rodape: { empresa: string; contato: string }
}

const pt: TextosVendas = {
  entrar: 'Entrar',
  nav: { como: 'Como funciona', testar: 'Testar a ideia', preco: 'Planos', duvidas: 'Dúvidas', secoes: 'Seções' },
  queroOMeu: 'Quero o meu',
  selo: 'APLICATIVOS, SISTEMAS E SITES, FEITOS PELA IA',
  titulo: 'O sistema que a sua empresa precisa, do seu jeito. Sem saber programar.',
  apoio: 'Você conta o que precisa, como se falasse com um amigo. O Atlas desenha, constrói e entrega pronto: aplicativo, sistema ou site, para usar no celular e no computador.',
  videoTitulo: 'O Atlas em 2 minutos',
  assista: 'Assista: o Atlas em 2 minutos',
  videoReservado: '[ espaço do seu vídeo · 16:9 ]',
  construir: 'Quero construir o meu',
  verExemplos: 'Ver o que dá para construir',
  plataformas: { rotulo: 'Funciona em', extra: 'Em português e em inglês' },
  tres: { titulo: 'Você faz 3 coisas.', destaque: 'O Atlas faz o resto.', apoio: 'É só isso. Depois, pode ir dormir.', passo: (n) => `Passo ${n}`, ia: 'Depois · a IA', iaTitulo: 'Depois, a IA constrói sozinha, dia e noite.', iaApoio: 'Você vê o sistema subir andar por andar e recebe as notícias no celular.' },
  tresPassos: PT.tresPassos,
  exemplosCab: { mono: 'O que dá para construir', titulo: 'Se dá para explicar, dá para construir.', texto: 'Um sistema financeiro, um app de controle de obra, a agenda da barbearia. Cada obra vira um sistema seu, com o seu nome, que funciona no celular e no computador.' },
  exemplos: PT.exemplos,
  formas: PT.formas,
  pronto: { mono: 'Comece pronto', titulo: 'Quer sair usando hoje? Escolha um app que já está feito.', texto: 'Se o seu negócio é um destes, você não espera construir: o app já vem pronto, com o seu nome, e você ajusta o que quiser depois, só conversando.', mes: '/mês', comecar: 'Começar pronto', aria: (nome) => `Começar pronto: ${nome}`, avisoNegrito: 'Uma coisa justa de dizer:', aviso: 'cada app pronto é de uma empresa só, a sua. Ele não é dividido com outros negócios e não serve para vários clientes ao mesmo tempo. Dividir o acesso é dividir os mesmos dados (clientes, vendas, agenda) com quem usar junto.' },
  prateleira: PT.prateleira,
  precoPronto: PT.PRECO_PRATELEIRA,
  testar: {
    mono: 'Testar a ideia',
    titulo: 'Antes de construir, a sua ideia passa por centenas de pessoas simuladas.',
    texto: 'Elas olham as telas, conversam entre si e dizem se usariam. Você ajusta e só constrói quando estiver seguro.',
    limites: 'Até 100 pessoas no Start, 500 no Team e 1.000 no Master.',
    video: 'O teste da ideia no Atlas: a ideia no centro, as pessoas simuladas em volta conversando e cada ponto ficando azul (usaria) ou vermelho (não usaria).',
  },
  selos: ['Windows e Mac', 'Português e inglês', 'O código é seu, para sempre'],
  iaEtapas: ['Protótipo', 'Teste da ideia', 'Construção', 'No ar'],
  equipe: { mono: 'Por dentro', titulo: 'Uma equipe de 14 especialistas de IA trabalha na sua obra.', pontos: ['Um mestre de obras organiza e cada especialista faz a sua parte.', 'Toda etapa passa por revisão de qualidade, segurança e desempenho.', 'Mais trabalho com a mesma assinatura do Claude.'], ver: 'Ver a equipe por dentro', fechar: 'Fechar' },
  prontoMais: 'E mais ramos, dentro do Atlas',
  prontoPreco: { gratis: 'Inclusos no Team anual (1 app) e no Master anual (2 apps).', dentro: 'Você escolhe e pega o seu dentro do Atlas (em breve).', comoChega: 'Como chega: o app vem construído e pronto para usar na sua empresa, ainda fora do ar. Colocar no ar é com você, com as suas contas (endereço na internet, app nas lojas), e o Atlas guia cada passo.', tela: (nome, n) => `${nome}: tela ${n} do app de exemplo` },
  avisoClaude: { titulo: PT.AVISO_CLAUDE.titulo, texto: PT.AVISO_CLAUDE.texto, aria: 'Assinatura do Claude' },
  duvidasCab: { mono: 'Dúvidas', titulo: 'Perguntas de quem nunca programou' },
  duvidas: PT.duvidas,
  final: { titulo: 'A sua ideia merece sair do papel.', apoio: 'Comece hoje. A primeira obra começa no mesmo dia.' },
  rodape: { empresa: 'Atlas · SBL Engenharia Tecnologia e Participações LTDA · CNPJ 70.456.520/0001-99', contato: 'Contato' },
}

const en: TextosVendas = {
  entrar: 'Sign in',
  nav: { como: 'How it works', testar: 'Test the idea', preco: 'Plans', duvidas: 'FAQ', secoes: 'Sections' },
  queroOMeu: 'Get started',
  selo: 'APPS, SYSTEMS AND WEBSITES, BUILT BY AI',
  titulo: 'The software your business needs, your way. No coding required.',
  apoio: 'Just tell it what you need, like you would tell a friend. Atlas designs it, builds it and hands it over ready to use: an app, a system or a website, on your phone and on your computer.',
  videoTitulo: 'Atlas in 2 minutes',
  assista: 'Watch: Atlas in 2 minutes',
  videoReservado: '[ your video goes here · 16:9 ]',
  construir: 'Build mine',
  verExemplos: 'See what you can build',
  plataformas: { rotulo: 'Works on', extra: 'In English and Portuguese' },
  tres: { titulo: 'You do 3 things.', destaque: 'Atlas does the rest.', apoio: 'That’s it. Then you can go to bed.', passo: (n) => `Step ${n}`, ia: 'Then · the AI', iaTitulo: 'Then the AI builds on its own, day and night.', iaApoio: 'Watch your software go up floor by floor and get updates on your phone.' },
  tresPassos: [
    { nome: 'Tell us your idea.', icone: 'microfone', apoio: 'Out loud, like telling a friend. The screens start appearing right away.' },
    { nome: 'Pick the look.', icone: 'imagem', apoio: 'From 10 ready-made looks, each one already showing your idea. Or show one you like.' },
    { nome: 'Pick a name.', icone: 'brilho', apoio: 'One of the names Atlas suggests, or your own. That’s it.' },
  ],
  exemplosCab: { mono: 'What you can build', titulo: 'If you can explain it, you can build it.', texto: 'A finance system, a job-site tracker, the booking app for a barber shop. Every project becomes your own software, with your name on it, working on phones and computers.' },
  exemplos: [
    { icone: 'tesoura', nome: 'Barber shop booking', txt: 'Customers book on their own and you see it all on your phone.' },
    { icone: 'obra', nome: 'Job-site tracker', txt: 'Daily logs, progress, crews and photos of every job in one place.' },
    { icone: 'moeda', nome: 'Finance system', txt: 'Bills, invoices, cash flow and reports.' },
    { icone: 'caixa', nome: 'Inventory', txt: 'Stock in and out, expiration dates and reorder alerts.' },
    { icone: 'haltere', nome: 'Workout app', txt: 'Today’s workout, check-ins and every member’s progress.' },
    { icone: 'aperto', nome: 'Sales and customers', txt: 'Sales pipeline, quotes and every customer’s history.' },
    { icone: 'prato', nome: 'Orders and menu', txt: 'Online menu, orders and kitchen, all connected.' },
    { icone: 'brilho', nome: 'Your idea', txt: 'Anything in your business that lives on paper or in text messages today.' },
  ],
  formas: [
    { icone: 'celular', txt: 'On the phone, as an app' },
    { icone: 'computador', txt: 'On the computer, in the browser' },
    { icone: 'pessoas', txt: 'With logins for your team and your customers' },
  ],
  pronto: { mono: 'Start ready-made', titulo: 'Want to start using it today? Pick an app that’s already built.', texto: 'If your business is one of these, you don’t wait for a build: the app comes ready, with your name on it, and you can adjust anything later just by talking.', mes: '/month', comecar: 'Start ready-made', aria: (nome) => `Start ready-made: ${nome}`, avisoNegrito: 'To be fair:', aviso: 'each ready-made app belongs to one business only, yours. It isn’t shared with other businesses and can’t serve several companies at once. Sharing access means sharing the same data (customers, sales, bookings) with whoever uses it.' },
  prateleira: [
    { segmento: 'barbearia', icone: 'tesoura', nome: 'Barber shop', txt: 'Online booking, barber choice and the day’s register. Customers book on their own.', formato: 'app_e_web', grupo: 'saude' },
    { segmento: 'restaurante', icone: 'prato', nome: 'Restaurant', txt: 'Online menu, orders and kitchen connected, nothing written on paper.', formato: 'app_e_web', grupo: 'comida' },
    { segmento: 'mercearia', icone: 'caixa', nome: 'Corner store', txt: 'Stock, expiration dates and reorder alerts, with the day’s sales at hand.', formato: 'app_e_web', grupo: 'comida' },
    { segmento: 'academia', icone: 'haltere', nome: 'Gym', txt: 'Members, today’s workout, check-in and monthly fees in one place.', formato: 'app_e_web', grupo: 'saude' },
  ],
  precoPronto: { avista: '$2,400', mensalidade: '$70' },
  testar: {
    mono: 'Test the idea',
    titulo: 'Before building, your idea goes through hundreds of simulated people.',
    texto: 'They look at the screens, talk to each other and say if they would use it. You adjust, and build only when you feel sure.',
    limites: 'Up to 100 people on Start, 500 on Team and 1,000 on Master.',
    video: 'The idea test in Atlas: the idea in the center, simulated people around it talking, each dot turning blue (would use) or red (would not).',
  },
  selos: ['Windows and Mac', 'English and Portuguese', 'The code is yours, forever'],
  iaEtapas: ['Prototype', 'Idea test', 'Build', 'Live'],
  equipe: { mono: 'Inside', titulo: 'A team of 14 AI specialists works on your project.', pontos: ['A foreman organizes the work and each specialist does their part.', 'Every stage goes through a quality, security and performance review.', 'More work out of the same Claude subscription.'], ver: 'See the team inside', fechar: 'Close' },
  prontoMais: 'And more, inside Atlas',
  prontoPreco: { gratis: 'Included on Team yearly (1 app) and Master yearly (2 apps).', dentro: 'You pick and get yours inside Atlas (coming soon).', comoChega: 'How it arrives: the app comes built and ready to use in your business, not live yet. Going live is up to you, with your own accounts (web address, app stores), and Atlas guides every step.', tela: (nome, n) => `${nome}: screen ${n} of the example app` },
  avisoClaude: { titulo: 'Atlas only works with a Claude subscription', texto: 'Claude is the crew that builds your software. Its subscription is paid directly to Anthropic, separate from Atlas. The bigger the plan, the faster the project moves.', aria: 'Claude subscription' },
  duvidasCab: { mono: 'Questions', titulo: 'Questions from people who have never coded' },
  duvidas: [
    { p: 'Do I need to know how to code?', chip: 'Made for people who don’t code', r: 'No. Atlas was designed precisely for people who have never coded and want their own software. It’s the easy way to use Claude Code, the AI that programs: you talk, approve and follow along, and the AI writes the code.' },
    { p: 'Can I cancel anytime?', r: 'Yes, anytime, with no fees and no lock-in. You cancel on your own, in your account, in a few clicks. In the first 7 days, we refund everything. After that, billing stops and you keep using it until the end of the period you already paid for: on monthly, until the end of the month; on yearly, until the end of the paid year. The code of your projects stays yours.' },
    { p: 'What if my payment doesn’t go through?', r: 'You get email reminders and have 7 days to sort it out. After that, Atlas stops building until the payment comes in. What is already live keeps working for your customers, and everything you built stays yours.' },
    { p: 'How long does a project take?', r: 'Simple software is usually ready in a few days. Atlas shows you the estimate before it starts.' },
    { p: 'Do I own the software?', r: 'Yes. The code lives in your account and stays yours even if you stop using Atlas one day.' },
    { p: 'When does my software go live?', r: 'Whenever you want. From day one, Atlas delivers working software for you and your team to use inside your company, without publishing anything. To go live, with your own address and in the app stores, just ask when it’s ready: publishing unlocks from day 8 after purchase, when the 7-day withdrawal period ends.' },
  ],
  final: { titulo: 'Your idea deserves to get off the napkin.', apoio: 'Start today. Your first project starts the same day.' },
  rodape: { empresa: 'Atlas · SBL Engenharia Tecnologia e Participações LTDA', contato: 'Contact' },
}

export const TEXTOS_VENDAS: Dicionario<TextosVendas> = { pt, en }
