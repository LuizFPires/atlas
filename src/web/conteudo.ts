// Textos da página de vendas (F00). O Luiz edita este arquivo conversando com o Claude (sem painel de edição).
import type { NomeIcone } from '../ui'

/** Endereço do vídeo "Atlas em 2 minutos" (16:9). Vazio = mostra o espaço reservado. */
export const VIDEO_URL = ''

export const PRECO = { implantacao: 'R$ 4.800', mensalidade: 'R$ 200' }

/** O Atlas só funciona com uma assinatura do Claude, paga à parte: o cliente precisa saber antes de comprar ou testar.
 *  Sem citar nomes de plano (mudam com o tempo). Mesmo texto dos e-mails (supabase/functions/_shared/emails.ts, AVISO_CLAUDE). */
export const AVISO_CLAUDE = {
  titulo: 'O Atlas só funciona com uma assinatura do Claude',
  texto: 'O Claude é quem constrói o seu sistema. A assinatura dele é paga direto à Anthropic, à parte do Atlas. Quanto maior o plano, mais rápido a obra anda.',
}
/** Planos (Luiz, 28/11/2026): o app pronto é comprado dentro do Atlas, uma vez, com qualquer plano ativo. */
export const PRECO_PRATELEIRA = { avista: 'R$ 590', mensalidade: 'R$ 0' }

export type SegmentoPronto = 'barbearia' | 'restaurante' | 'mercearia' | 'academia'

/** Telas de cada app pronto na página de vendas (M82): umas 6 por app, em public/vendas/<segmento>-<n>.jpg.
 *  Vazio até os apps ficarem prontos; aí o carrossel aparece sozinho. */
export interface TelaPronto { src: string; nome: string }
export const TELAS_PRONTO: Record<SegmentoPronto, TelaPronto[]> = { barbearia: [], restaurante: [], mercearia: [], academia: [] }

/** Grupos de ramos da vitrine (opção B, Luiz 28/11/2026). */
export type GrupoPronto = 'comida' | 'saude' | 'comercio' | 'servicos'
export const GRUPOS_PRONTO: Array<{ id: GrupoPronto; pt: string; en: string }> = [
  { id: 'saude', pt: 'Beleza e saúde', en: 'Beauty and health' },
  { id: 'comida', pt: 'Comida', en: 'Food' },
  { id: 'comercio', pt: 'Comércio', en: 'Retail' },
  { id: 'servicos', pt: 'Serviços', en: 'Services' },
]

/** O que cada app pronto entrega (Luiz, 28/11/2026): app no celular e sistema web juntos, só o app ou só o sistema web.
 *  Aparece na página de vendas e dentro do Atlas, para ninguém comprar esperando outra coisa. */
export type FormatoPronto = 'app_e_web' | 'app' | 'web'
export const ROTULO_FORMATO: Record<'pt' | 'en', Record<FormatoPronto, string>> = {
  pt: { app_e_web: 'App + Web', app: 'Só app', web: 'Só web' },
  en: { app_e_web: 'App + Web', app: 'App only', web: 'Web only' },
}

/** Vitrine "Comece pronto" (M32): um app já feito por segmento de lançamento. Os 4 de lançamento: app + sistema web (Luiz, 28/11/2026). */
export interface ItemPronto { segmento: SegmentoPronto; icone: NomeIcone; nome: string; txt: string; formato: FormatoPronto; grupo: GrupoPronto }
export const prateleira: ItemPronto[] = [
  { segmento: 'barbearia', icone: 'tesoura', nome: 'Barbearia', txt: 'Agenda online, escolha do barbeiro e caixa do dia. Seu cliente marca sozinho.', formato: 'app_e_web', grupo: 'saude' },
  { segmento: 'restaurante', icone: 'prato', nome: 'Restaurante', txt: 'Cardápio online, pedidos e cozinha conectados, sem anotar nada no papel.', formato: 'app_e_web', grupo: 'comida' },
  { segmento: 'mercearia', icone: 'caixa', nome: 'Mercearia', txt: 'Estoque, validade e aviso de reposição, com as vendas do dia na mão.', formato: 'app_e_web', grupo: 'comida' },
  { segmento: 'academia', icone: 'haltere', nome: 'Academia', txt: 'Alunos, treino do dia, check-in e mensalidades num lugar só.', formato: 'app_e_web', grupo: 'saude' },
]

// Ordem do caminho novo (pedido do Luiz, 23/11/2026): a ideia primeiro; as telas começam a nascer enquanto você segue.
export const tresPassos: Array<{ nome: string; icone: NomeIcone; apoio: string }> = [
  { nome: 'Conte a sua ideia.', icone: 'microfone', apoio: 'Falando, do seu jeito, com um roteiro do lado. As telas começam a nascer na hora.' },
  { nome: 'Escolha o visual.', icone: 'imagem', apoio: 'Mostre um site ou app que você gosta. O Atlas monta 3 estilos e você escolhe um.' },
  { nome: 'Escolha um nome.', icone: 'brilho', apoio: 'Um dos nomes que o Atlas sugere, ou o seu. Só isso.' },
]

export const exemplos: Array<{ icone: NomeIcone; nome: string; txt: string }> = [
  { icone: 'tesoura', nome: 'Agenda de barbearia', txt: 'Clientes marcam horário sozinhos e você vê tudo do celular.' },
  { icone: 'obra', nome: 'Controle de obra', txt: 'Diário, medições, equipes e fotos de cada obra num lugar só.' },
  { icone: 'moeda', nome: 'Sistema financeiro', txt: 'Contas a pagar e receber, fluxo de caixa e relatórios.' },
  { icone: 'caixa', nome: 'Estoque', txt: 'Entradas, saídas, validade e aviso de reposição.' },
  { icone: 'haltere', nome: 'App de treinos', txt: 'Treino do dia, check-in e evolução de cada aluno.' },
  { icone: 'aperto', nome: 'Vendas e clientes', txt: 'Funil de vendas, propostas e histórico de cada cliente.' },
  { icone: 'prato', nome: 'Pedidos e cardápio', txt: 'Cardápio online, pedidos e cozinha conectados.' },
  { icone: 'brilho', nome: 'A sua ideia', txt: 'Qualquer processo da sua empresa que hoje vive no papel ou no WhatsApp.' },
]

export const formas: Array<{ icone: NomeIcone; txt: string }> = [
  { icone: 'celular', txt: 'No celular, como aplicativo' },
  { icone: 'computador', txt: 'No computador, pelo navegador' },
  { icone: 'pessoas', txt: 'Com login para a sua equipe e os seus clientes' },
]

// Depois dos 3 passos do cliente, quem trabalha é o Atlas (Luiz, 28/11/2026: "para o usuário não achar que tem que fazer 9 coisas").
export const etapas = [
  { n: '1', nome: 'Protótipo', txt: 'O Atlas desenha todas as telas. Você navega no celular, pede o que quiser mudar e aprova.' },
  { n: '2', nome: 'Testar a ideia', txt: 'Centenas de pessoas simuladas olham as telas e dizem se usariam, quanto pagariam e o que falta.' },
  { n: '3', nome: 'Construção', txt: 'A IA constrói, testa e confere sozinha, dia e noite. Você vê o prédio subir pelo celular.' },
  { n: '4', nome: 'No ar', txt: 'O sistema vai para a internet com endereço, QR code e o link para mandar à sua equipe.' },
  { n: '5', nome: 'Mudanças', txt: 'Quer mudar algo? É só pedir, falando. Vai ao ar quando você aprovar.' },
]
/** O que o cliente ainda faz, dito sem esconder (Luiz, 28/11/2026). */
export const etapasNota = 'Você só confere e aprova. Na primeira obra, você liga as suas contas (GitHub, Supabase e Vercel) com um clique em cada; o Atlas mostra onde.'

export const recebe = [
  { t: 'O Atlas instalado no seu computador.', d: 'Com ele você faz quantas obras quiser.' },
  { t: 'Curso e treinamento.', d: 'Para você usar com segurança desde o primeiro dia.' },
  { t: 'Guia de mão dada na configuração.', d: 'Passo a passo, em português simples.' },
  { t: 'O código é seu, para sempre.', d: 'Fica guardado na sua conta, no seu nome.' },
  { t: 'Sistemas para celular e computador.', d: 'Cada obra funciona como aplicativo no celular e como site no computador.' },
  { t: 'Acompanhamento de onde você estiver.', d: 'Notícias da obra no app do Claude, no celular.' },
  { t: 'Ajuda a qualquer hora.', d: 'Travou? O próprio Atlas vê o que aconteceu e te guia, passo a passo.' },
]

export const ehParaVoce = [
  'Você tem uma empresa ou uma ideia e sabe explicar como ela funciona.',
  'Hoje você controla as coisas no papel, em planilhas ou no WhatsApp.',
  'Quer um sistema do seu jeito, e não se adaptar a um sistema pronto.',
  'Topa conversar com o Atlas, aprovar as etapas e testar o resultado.',
  'Quer que o sistema seja seu, sem mensalidade por usuário.',
]

export const naoEhParaVoce = [
  'Você quer que alguém faça tudo sem você participar.',
  'Precisa de um sistema pronto amanhã, sem tempo para o projeto.',
  'Não tem um computador (Windows ou Mac) para deixar ligado durante a obra.',
  'Procura um site institucional simples, só de vitrine.',
  'Não quer assinar o Claude, que é a força de trabalho da obra.',
]

export const duvidas = [
  // Luiz (02/12/2026): destaque — o Atlas foi pensado para o leigo, o jeito fácil de programar com o Claude Code.
  { p: 'Preciso saber programar?', chip: 'Feito para quem não programa', r: 'Não. O Atlas foi pensado justamente para quem nunca programou e quer ter o próprio sistema. Ele é o jeito fácil de usar o Claude Code, a IA que programa: você conversa, aprova e acompanha, e quem escreve o código é a IA.' },
  // Luiz (02/12/2026): cancelamento claro, logo depois do "Preciso saber programar?" (a grade fecha sozinha: com número ímpar, a última ocupa a linha inteira).
  { p: 'Posso cancelar quando quiser?', r: 'Sim, a qualquer momento, sem multa e sem fidelidade. Você cancela sozinho, na sua conta, com poucos cliques. Nos primeiros 7 dias, devolvemos tudo. Depois disso, a cobrança para e você segue usando até o fim do período já pago: no mensal, até o fim do mês; no anual, até o fim do ano pago. O código das suas obras continua seu.' },
  // Luiz (04/12/2026): a trava por falta de pagamento, bem comunicada antes da compra (a regra é a dos Termos 4.2 e 4.3).
  { p: 'E se o pagamento não passar?', r: 'Você recebe avisos por e-mail e tem 7 dias para regularizar. Depois disso, o Atlas para de construir até o pagamento entrar. O que já está no ar continua funcionando para os seus clientes, e tudo o que você construiu continua seu.' },
  { p: 'Quanto tempo leva uma obra?', r: 'Um sistema simples costuma ficar pronto em poucos dias. O Atlas mostra a previsão antes de começar.' },
  { p: 'O computador precisa ficar ligado?', r: 'Não o tempo todo. A obra anda enquanto ele está ligado, mas se você desligar nada se perde: quando ligar de novo e abrir o Atlas, ela continua de onde parou. E depois que o sistema está no ar, ele funciona na internet mesmo com o computador desligado.' },
  { p: 'O sistema é meu?', r: 'Sim. O código fica na sua conta e continua seu mesmo se um dia você parar de usar o Atlas.' },
  { p: 'Quando o meu sistema vai para o ar?', r: 'Quando você quiser. Desde o primeiro dia, o Atlas entrega o sistema funcionando para você e a sua equipe usarem por dentro da empresa, sem publicar nada. Para colocar no ar, com o seu endereço e nas lojas, é só pedir quando estiver pronto: a publicação libera a partir do 8º dia da compra, quando termina o prazo de 7 dias para desistir.' },
  { p: 'E se eu quiser mudar algo depois?', r: 'Você pede com as suas palavras. O Atlas mostra o que vai mudar e só publica quando você aprovar.' },
  { p: 'Funciona no meu computador?', r: 'Funciona no Windows 10 ou 11 e no Mac, com internet. O instalador confere tudo para você.' },
]
