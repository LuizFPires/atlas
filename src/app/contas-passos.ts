// Conteúdo da tela F04 (prototipo/F04Contas.dc.html): o passo a passo das contas do PRÓPRIO cliente.
// O Atlas não cria conta, não digita credencial e não guarda senha: ele guia e detecta.
// O site é em inglês: cada palavra em inglês vem traduzida (en -> pt).
// Os nomes dos botões dos sites reais precisam ser conferidos no /entregar (app/PENDENTE-ENTREGAR.md).

export type IdConta = 'github' | 'supabase' | 'hosp' | 'pag' | 'fly' | 'asaas' | 'stripe'
/** Quem faz o passo: o cliente (VOCÊ) ou o próprio Atlas (O ATLAS). */
export type Quem = 'voce' | 'atlas'
export const ROTULO_QUEM: Record<Quem, string> = { voce: 'VOCÊ', atlas: 'O ATLAS' }

export interface ItemSite { tipo: 'botao' | 'campo' | 'status'; txt: string; destaque?: boolean; dica?: string }
/** Linha para copiar e colar (ex.: registro de DNS). */
export interface DadoCopiar { tipo: string; nome: string; valor: string }
export interface PassoConta {
  /** Linhas para o cliente copiar e colar no site (o Atlas só mostra; quem cola é o cliente). */
  dados?: DadoCopiar[]
  faca: string
  calma: string
  quem: Quem
  site: { url: string; titulo: string; itens: ItemSite[] }
  en?: string
  pt?: string
}
export interface Conta {
  id: IdConta
  nome: string
  oque: string
  porque: string
  /** Nome curto do papel, na trilha (Luiz, 29/11/2026): "O cofre", "O caderno"... */
  papel: string
  /** Gaveta "Saber mais": para que o Atlas usa e quanto custa (nada some da tela; só sai da frente). */
  usa: string
  custo: string
  opcional?: boolean
  /** Só aparece quando a obra precisa (Fly.io, 29/11/2026): fica fora da lista de sempre. */
  soQuandoPrecisa?: boolean
  passos: PassoConta[]
}

const B = (txt: string, destaque = false, dica = 'clique aqui'): ItemSite => ({ tipo: 'botao', txt, destaque, dica })
const C = (txt: string, destaque = false, dica = 'escreva aqui'): ItemSite => ({ tipo: 'campo', txt, destaque, dica })

export const CONTAS: Conta[] = [
  { id: 'github', nome: 'GitHub', papel: 'O cofre', usa: 'O Atlas guarda ali cada parte nova do seu sistema, com o histórico de cada mudança. Se algo der errado, dá para voltar a uma versão anterior.', custo: 'Grátis. O plano grátis basta para os seus sistemas.', oque: 'O GitHub é um cofre.', porque: 'É onde fica guardado o seu sistema. Ele é seu para sempre, mesmo se um dia você parar de usar o Atlas.', passos: [
    { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site do GitHub para você.', calma: 'O site é em inglês. Não tem problema: eu traduzo cada botão.', site: { url: 'github.com', titulo: 'GitHub', itens: [B('Sign up', true, 'este aqui')] }, en: 'Sign up', pt: 'Criar conta' },
    { quem: 'voce', faca: 'No site ao lado, escreva o seu e-mail no campo aceso Email.', calma: 'Use o mesmo e-mail que você usa no trabalho. Fica mais fácil de lembrar.', site: { url: 'github.com/signup', titulo: 'Welcome to GitHub!', itens: [C('seu e-mail', true), B('Create account')] } },
    { quem: 'voce', faca: 'Invente uma senha (Password) e um nome de usuário (Username) nos campos acesos. Depois clique em Create account. Anote a senha num papel.', calma: 'O Atlas nunca vê a sua senha. Ela é só sua.', site: { url: 'github.com/signup', titulo: 'Create a password', itens: [C('••••••••', true, 'sua senha'), B('Create account')] }, en: 'Password', pt: 'Senha' },
    { quem: 'voce', faca: 'O GitHub mandou um número para o seu e-mail. Abra o e-mail, copie o número e cole lá.', calma: 'Não chegou? Olhe a caixa de spam. Pode levar 1 minutinho.', site: { url: 'github.com/signup', titulo: 'Enter code', itens: [C('_ _ _ _ _ _ _ _', true, 'cole aqui')] }, en: 'Enter code', pt: 'Digite o código' },
    { quem: 'atlas', faca: 'Pronto! O Atlas já viu que a sua conta está criada.', calma: 'Pode voltar aqui. Agora vem a próxima conta.', site: { url: 'github.com', titulo: 'Bem-vindo, zé-barbearia', itens: [] } },
  ] },
  { id: 'supabase', nome: 'Supabase', papel: 'O caderno', usa: 'O Atlas cria ali o banco de dados do seu sistema e as entradas (login) dos seus clientes. Você não precisa mexer em nada lá dentro.', custo: 'Grátis até 2 sistemas com banco ao mesmo tempo. Se ficar uma semana sem uso, ele dorme; o Atlas avisa e você acorda com um clique.', oque: 'O Supabase é um caderno.', porque: 'É onde o seu sistema anota tudo: o nome dos clientes, os horários marcados, os pagamentos.', passos: [
    { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site do Supabase.', calma: 'Você não vai precisar de senha nova: vai entrar com o GitHub que acabou de criar.', site: { url: 'supabase.com', titulo: 'Supabase', itens: [B('Start your project', true, 'este aqui')] }, en: 'Start your project', pt: 'Começar o seu projeto' },
    { quem: 'voce', faca: 'Clique em Continue with GitHub.', calma: 'Assim você entra usando a conta do GitHub. Uma senha a menos para lembrar.', site: { url: 'supabase.com/dashboard/sign-in', titulo: 'Welcome back', itens: [B('Continue with GitHub', true), C('Email')] }, en: 'Continue with GitHub', pt: 'Entrar com o GitHub' },
    { quem: 'voce', faca: 'Vai aparecer uma pergunta. Clique no botão verde Authorize.', calma: 'Isso só deixa o Supabase saber quem você é. É seguro.', site: { url: 'github.com/login/oauth', titulo: 'Authorize Supabase', itens: [B('Authorize supabase', true), B('Cancel')] }, en: 'Authorize', pt: 'Deixar / Permitir' },
    { quem: 'atlas', faca: 'Pronto! O Atlas já viu que o seu caderno está criado.', calma: 'Não precisa criar nada lá dentro. O Atlas cuida do resto. Bom saber: a conta grátis do Supabase guarda até 2 sistemas com banco ao mesmo tempo; se chegar no limite, o Atlas avisa antes de publicar.', site: { url: 'supabase.com/dashboard', titulo: 'Your projects', itens: [] } },
  ] },
  { id: 'hosp', nome: 'Hospedagem', papel: 'A vitrine', usa: 'O Atlas publica ali o seu sistema e ele ganha um endereço na internet para os seus clientes abrirem no celular ou no computador.', custo: 'Grátis no plano Hobby (uso pessoal). Ele aceita até 100 publicações por dia; o Atlas cuida para não passar disso.', oque: 'A Vercel é a vitrine.', porque: 'É ela que deixa o seu sistema aberto na internet, com um endereço para os seus clientes acessarem.', passos: [
    { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site da Vercel.', calma: 'É o último passo obrigatório. Falta pouco!', site: { url: 'vercel.com/signup', titulo: "Let's create your account", itens: [B('Hobby', true, 'é o grátis'), B('Pro')] }, en: 'Hobby', pt: 'Uso pessoal (grátis)' },
    { quem: 'voce', faca: 'Clique em Continue with GitHub.', calma: 'De novo com o GitHub. Viu como fica fácil?', site: { url: 'vercel.com/signup', titulo: 'Sign up', itens: [B('Continue with GitHub', true), B('Continue with Email')] }, en: 'Continue with GitHub', pt: 'Entrar com o GitHub' },
    { quem: 'voce', faca: 'Clique em Authorize, igual você fez antes.', calma: 'É a mesma pergunta de antes, agora para a Vercel.', site: { url: 'github.com/login/oauth', titulo: 'Authorize Vercel', itens: [B('Authorize Vercel', true), B('Cancel')] }, en: 'Authorize', pt: 'Deixar / Permitir' },
    { quem: 'atlas', faca: 'Pronto! As três contas estão criadas. Você conseguiu!', calma: 'Agora o Atlas tem tudo o que precisa para construir.', site: { url: 'vercel.com/dashboard', titulo: 'Welcome to Vercel', itens: [] } },
  ] },
  { id: 'pag', nome: 'Pagamentos', papel: 'Só se for vender', usa: 'Se o seu sistema for cobrar dos clientes (Pix, cartão), o dinheiro cai direto na sua conta, nunca passa pelo Atlas.', custo: 'Sem mensalidade: Stripe ou Asaas cobram uma taxa só quando você recebe.', opcional: true, oque: 'Pagamentos online é opcional.', porque: 'Só serve se o seu sistema for cobrar dos clientes pelo celular (Pix, cartão).', passos: [
    { quem: 'atlas', faca: '', calma: '', site: { url: 'atlas-ia.app.br', titulo: 'Fica para depois', itens: [] } },
  ] },
]

export const TEXTO_OPCIONAL = {
  titulo: 'Você não precisa fazer isso agora.',
  texto: 'Se um dia o seu sistema for cobrar dos clientes, o Atlas te chama e ensina passo a passo, igual fez agora.',
  nota: 'Pagamentos fica para depois.',
}

/**
 * Contas que só aparecem quando a obra (ou uma mudança) precisa (Luiz, 29/11/2026, quadros Fly*): a trilha abre só com elas.
 * Fly.io: o funcionário dos fundos, um robô ligado o tempo todo (lembretes, tarefas agendadas). Botões conferidos no site em
 * 29/11/2026: "Sign up with GitHub" (o protótipo dizia "Continue with GitHub"; vale o site, decisão no PLAN).
 */
export const CONTAS_QUANDO_PRECISA: Conta[] = [
  { id: 'fly', nome: 'Fly.io', papel: 'O funcionário dos fundos', soQuandoPrecisa: true,
    usa: 'O Atlas coloca ali o robô do seu sistema: a parte que trabalha sozinha o tempo todo, sem ninguém clicar (mandar lembretes, rodar tarefas na hora certa).',
    custo: 'O plano grátis dá US$ 5 de uso por mês. Um robô pequeno usa cerca de US$ 2,19 por mês, então costuma caber no grátis. Ele pede um cartão de crédito; se um dia passar, a cobrança é no seu cartão e o Atlas avisa antes.',
    oque: 'O Fly.io é o funcionário dos fundos.', porque: 'É onde fica o robô do seu sistema, ligado dia e noite, fazendo sozinho o que precisa ser feito na hora certa.', passos: [
      { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site do Fly.io.', calma: 'Você não vai precisar de senha nova: vai entrar com o GitHub.', site: { url: 'fly.io/app/sign-up', titulo: 'Sign Up', itens: [B('Sign up with GitHub', true, 'este aqui')] }, en: 'Sign up', pt: 'Criar conta' },
      { quem: 'voce', faca: 'No site ao lado, clique em Sign up with GitHub, o botão aceso.', calma: 'Assim você entra usando a conta do GitHub. Uma senha a menos para lembrar.', site: { url: 'fly.io/app/sign-up', titulo: 'Sign Up', itens: [B('Sign up with GitHub', true), B('Sign up with Google'), B('Sign up with email')] }, en: 'Sign up with GitHub', pt: 'Criar conta com o GitHub' },
      { quem: 'voce', faca: 'Vai aparecer uma pergunta do GitHub. Clique no botão verde Authorize.', calma: 'Isso só deixa o Fly.io saber quem você é. É seguro.', site: { url: 'github.com/login/oauth', titulo: 'Authorize Fly.io', itens: [B('Authorize', true), B('Cancel')] }, en: 'Authorize', pt: 'Deixar / Permitir' },
      { quem: 'atlas', faca: 'Pronto! O Atlas já viu que a sua conta do Fly.io está criada.', calma: 'Falta só pôr o cartão e ligar a conta a este computador.', site: { url: 'fly.io/dashboard', titulo: 'Dashboard', itens: [] } },
    ] },
  // Pagamento da obra na conta do cliente (Luiz, 30/11/2026: "como recomendou"): só na obra que cobra; o dono escolhe uma.
  // Botões conferidos nos sites em 30/11/2026 (Asaas: "Criar conta", depois Pessoa Física ou Jurídica e o código por WhatsApp/SMS).
  { id: 'asaas', nome: 'Asaas', papel: 'Onde o dinheiro das vendas cai', soQuandoPrecisa: true,
    usa: 'O seu sistema cobra por Pix, boleto ou cartão, e o dinheiro cai direto na sua conta do Asaas. Nunca passa pelo Atlas.',
    custo: 'Sem mensalidade: o Asaas cobra uma taxa só quando você recebe.',
    oque: 'O Asaas é a sua maquininha online.', porque: 'É brasileiro, em português e com Pix. A conta é no seu nome (CPF ou CNPJ).', passos: [
      { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site do Asaas.', calma: 'A conta é sua, no seu nome. O Atlas nunca vê o seu dinheiro.', site: { url: 'asaas.com/onboarding/createAccount', titulo: 'Criar conta', itens: [B('Criar conta', true, 'este aqui')] } },
      { quem: 'voce', faca: 'No site ao lado, digite o seu e-mail, crie uma senha e clique em Criar conta.', calma: 'A senha é só sua: o Atlas não vê nem guarda.', site: { url: 'asaas.com/onboarding/createAccount', titulo: 'Criar conta', itens: [B('Criar conta', true)] } },
      { quem: 'voce', faca: 'Escolha Pessoa Física ou Pessoa Jurídica e preencha os dados do seu negócio. Vai chegar um código no seu WhatsApp ou SMS.', calma: 'É o Asaas confirmando que é você. Se quiser, dá para clicar em Preencher mais tarde e voltar depois.', site: { url: 'asaas.com/onboarding', titulo: 'Seus dados', itens: [B('Avançar', true), B('Preencher mais tarde')] } },
      { quem: 'atlas', faca: 'Pronto! A sua conta do Asaas está criada.', calma: 'Falta só ligar a conta a este computador.', site: { url: 'asaas.com', titulo: 'Início', itens: [] } },
    ] },
  { id: 'stripe', nome: 'Stripe', papel: 'Onde o dinheiro das vendas cai', soQuandoPrecisa: true,
    usa: 'O seu sistema cobra por cartão ou Pix, e o dinheiro cai direto na sua conta do Stripe. Nunca passa pelo Atlas.',
    custo: 'Sem mensalidade: o Stripe cobra uma taxa só quando você recebe.',
    oque: 'O Stripe é a sua maquininha online.', porque: 'É usado no mundo todo e aceita cartão de fora. A conta é no seu nome.', passos: [
      { quem: 'atlas', faca: 'Clique no botão verde. O Atlas vai abrir o site do Stripe.', calma: 'A conta é sua, no seu nome. O Atlas nunca vê o seu dinheiro.', site: { url: 'dashboard.stripe.com/register', titulo: 'Criar conta', itens: [B('Criar conta', true, 'este aqui')] } },
      { quem: 'voce', faca: 'No site ao lado, digite o seu e-mail, o seu nome e uma senha, e clique no botão de criar a conta.', calma: 'A senha é só sua: o Atlas não vê nem guarda.', site: { url: 'dashboard.stripe.com/register', titulo: 'Criar conta', itens: [B('Criar conta', true)] } },
      { quem: 'voce', faca: 'O Stripe manda um e-mail. Abra e clique no link para confirmar.', calma: 'Depois volte aqui: o Atlas continua de onde parou.', site: { url: 'dashboard.stripe.com', titulo: 'Confirme o e-mail', itens: [] } },
      { quem: 'atlas', faca: 'Pronto! A sua conta do Stripe está criada.', calma: 'Falta só ligar a conta a este computador.', site: { url: 'dashboard.stripe.com', titulo: 'Início', itens: [] } },
    ] },
]
/** Todas as contas que a tela sabe guiar (as de sempre e as que só aparecem quando precisa). */
export const TODAS_AS_CONTAS: Conta[] = [...CONTAS, ...CONTAS_QUANDO_PRECISA]
