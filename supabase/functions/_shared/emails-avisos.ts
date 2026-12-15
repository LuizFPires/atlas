// Item 3 — e-mails de código de ativação (M2) e de aviso de atraso antes da pausa (M3). Mesma moldura do F01.
import { AJUDA, botao, caixa, destaque, esc, linkSeguro, moldura, MONO, COR, neutro, p, quando, rodape, type EmailMontado } from './emails.ts'

/** Código de 6 dígitos (ativação do M2). Só aceita dígitos: nada mais entra no e-mail. */
export function montarCodigoAtivacao(d: { nome?: string; codigo: string; validade_min?: number; finalidade?: 'ativacao' | 'troca' | 'entrada'; idioma?: 'pt' | 'en' }): EmailMontado {
  const codigo = d.codigo.replace(/\D/g, '').slice(0, 8)
  if (!codigo) throw new Error('codigo_vazio: o código de ativação precisa ter dígitos.')
  if (d.idioma === 'en') return codigoEn({ ...d, codigo })
  const min = d.validade_min ?? 10
  const troca = d.finalidade === 'troca'
  const entrada = d.finalidade === 'entrada'
  const onde = entrada ? 'à tela de entrada do Atlas (no celular ou na sua conta)' : 'ao instalador'
  const nome = neutro(d.nome ?? '', 60).split(' ')[0]
  const titulo = entrada ? 'Seu código para entrar no Atlas' : troca ? 'Seu código para trocar de computador' : 'Seu código para instalar o Atlas'
  const quem = nome ? `${nome}, ` : ''
  const corpo = [
    p(`${esc(quem)}volte ${esc(onde)} e digite este código${troca ? ' para passar o Atlas para o computador novo' : ''}:`),
    `<div style="margin:0 0 22px;background:${COR.caixa};border-radius:12px;padding:20px;text-align:center;font-family:${MONO};font-size:36px;letter-spacing:.3em;font-weight:500;color:${COR.tinta}">${esc(codigo)}</div>`,
    destaque('relogio', `Ele vale por <b style="color:${COR.tinta}">${min} minutos</b> e só uma vez. Passou? É só pedir outro ${entrada ? 'na mesma tela' : 'no instalador'}.`),
    destaque('microfone', `<b style="color:${COR.tinta}">Dá para falar o código.</b> No Atlas, tudo pode ser falado: aperte o microfone e leia os números em voz alta.`),
    rodape('Você não pediu este código? Ignore este e-mail: sem ele ninguém consegue entrar. Nunca passe o código para ninguém.'),
    `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:${COR.claro}">${esc(AJUDA)}</p>`,
  ].join('')
  return {
    assunto: `${codigo} é o seu código do Atlas`,
    texto: [
      `${quem}o seu código do Atlas é: ${codigo}`,
      '',
      `Volte ${onde} e digite esse código. Ele vale por ${min} minutos e só uma vez.`,
      'Você não pediu? Ignore este e-mail. Nunca passe o código para ninguém.',
      '',
      AJUDA,
    ].join('\n'),
    html: moldura({ titulo, subtitulo: 'É rapidinho: digite o código e pronto.', preheader: `Seu código: ${codigo}`, corpo }),
  }
}

// M31: o mesmo e-mail do código em inglês (licença comprada em dólar).
function codigoEn(d: { nome?: string; codigo: string; validade_min?: number; finalidade?: 'ativacao' | 'troca' | 'entrada' }): EmailMontado {
  const { codigo } = d
  const min = d.validade_min ?? 10
  const troca = d.finalidade === 'troca'
  const entrada = d.finalidade === 'entrada'
  const onde = entrada ? 'to the Atlas sign-in screen (on your phone or in your account)' : 'to the installer'
  const nome = neutro(d.nome ?? '', 60).split(' ')[0]
  const titulo = entrada ? 'Your code to sign in to Atlas' : troca ? 'Your code to switch computers' : 'Your code to install Atlas'
  const quem = nome ? `${nome}, g` : 'G'
  const ajuda = 'Stuck on a step? Inside Atlas there’s the Atlas Help, which sees what happened and walks you through it.'
  const corpo = [
    p(`${esc(quem)}o back ${esc(onde)} and type this code${troca ? ' to move Atlas to the new computer' : ''}:`),
    `<div style="margin:0 0 22px;background:${COR.caixa};border-radius:12px;padding:20px;text-align:center;font-family:${MONO};font-size:36px;letter-spacing:.3em;font-weight:500;color:${COR.tinta}">${esc(codigo)}</div>`,
    destaque('relogio', `It’s valid for <b style="color:${COR.tinta}">${min} minutes</b> and only once. Expired? Just ask for another ${entrada ? 'on the same screen' : 'in the installer'}.`),
    destaque('microfone', `<b style="color:${COR.tinta}">You can say the code.</b> In Atlas, everything can be spoken: tap the microphone and read the numbers out loud.`),
    rodape('Didn’t ask for this code? Ignore this email: no one can get in without it. Never share the code with anyone.'),
    `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:${COR.claro}">${esc(ajuda)}</p>`,
  ].join('')
  return {
    assunto: `${codigo} is your Atlas code`,
    texto: [`${nome ? `${nome}, y` : 'Y'}our Atlas code is: ${codigo}`, '', `Go back ${onde} and type this code. It’s valid for ${min} minutes and only once.`, 'Didn’t ask for it? Ignore this email. Never share the code with anyone.', '', ajuda].join('\n'),
    html: moldura({ lang: 'en-US', titulo, subtitulo: 'Quick: type the code and you’re done.', preheader: `Your code: ${codigo}`, corpo }),
  }
}

export interface DadosAvisoAtraso { n: 1 | 2 | 3; pausa_em: Date; nome: string; link_pagamento?: string; idioma?: 'pt' | 'en' }

/** Aviso de mensalidade atrasada antes da pausa (M3: status 'atrasada', pausa_prevista_em). Avisos 1, 2 e 3. */
export function montarAvisoAtraso(d: DadosAvisoAtraso, agora: Date = new Date()): EmailMontado {
  if (d.idioma === 'en') return atrasoEn(d, agora)
  const nome = neutro(d.nome, 60).split(' ')[0]
  const quem = nome ? `${nome}, ` : ''
  const dias = Math.max(0, Math.ceil((d.pausa_em.getTime() - agora.getTime()) / 86_400_000))
  const data = quando(d.pausa_em, false)
  const prazo = dias <= 1 ? 'até amanhã' : `em ${dias} dias`
  const ultimo = d.n === 3
  const titulo = ultimo ? 'Última chamada: a mensalidade do Atlas' : 'A mensalidade do Atlas não passou'
  const link = d.link_pagamento ? linkSeguro(d.link_pagamento) : ''
  const corpo = [
    p(`${esc(quem)}a cobrança da sua mensalidade não deu certo (às vezes é cartão vencido ou limite). Acontece com todo mundo.`),
    destaque('relogio', `Suas obras continuam andando <b style="color:${COR.tinta}">até ${esc(data)}</b> (${esc(prazo)}). Depois disso o Atlas <b style="color:${COR.tinta}">pausa</b> e espera você acertar.`),
    link ? botao(link, 'Acertar a mensalidade') : '',
    caixa('O que acontece se eu não fizer nada', ['As obras já feitas continuam suas, no seu GitHub.', 'Só a produção de coisas novas fica parada.', 'Quando você paga, o Atlas volta sozinho de onde parou.']),
    rodape('A cobrança é feita pela conta que você usou na compra. O Atlas não guarda os dados do seu cartão.'),
    `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:${COR.claro}">${esc(AJUDA)}</p>`,
  ].join('')
  return {
    assunto: ultimo ? 'Última chamada: a mensalidade do Atlas' : 'A mensalidade do Atlas precisa de um acerto',
    texto: [
      `${quem}a cobrança da sua mensalidade não deu certo.`,
      `Suas obras continuam andando até ${data} (${prazo}). Depois disso o Atlas pausa e espera você acertar.`,
      'O que já foi feito continua seu, no seu GitHub. Quando você paga, o Atlas volta sozinho de onde parou.',
      ...(link ? ['', `Acertar a mensalidade: ${link}`] : []),
      '',
      AJUDA,
    ].join('\n'),
    html: moldura({ titulo, subtitulo: 'Sem susto: dá tempo de resolver.', preheader: `Suas obras continuam até ${data}.`, corpo }),
  }
}

// M31: o mesmo aviso para quem comprou em inglês (data no formato americano, sem "obra": "project").
const AJUDA_EN = 'Stuck on a step? Inside Atlas there’s the Atlas Help, which sees what happened and walks you through it.'
function atrasoEn(d: DadosAvisoAtraso, agora: Date): EmailMontado {
  const nome = neutro(d.nome, 60).split(' ')[0]
  const quem = nome ? `${nome}, ` : ''
  const dias = Math.max(0, Math.ceil((d.pausa_em.getTime() - agora.getTime()) / 86_400_000))
  const data = d.pausa_em.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' })
  const prazo = dias <= 1 ? 'by tomorrow' : `in ${dias} days`
  const ultimo = d.n === 3
  const titulo = ultimo ? 'Last call: your Atlas subscription' : 'Your Atlas subscription payment didn’t go through'
  const link = d.link_pagamento ? linkSeguro(d.link_pagamento) : ''
  const cap = (s: string) => (quem ? s : s.charAt(0).toUpperCase() + s.slice(1))
  const corpo = [
    p(`${esc(quem)}${cap('the charge for your subscription didn’t go through (sometimes it’s an expired card or a limit). It happens to everyone.')}`),
    destaque('relogio', `Your projects keep moving <b style="color:${COR.tinta}">until ${esc(data)}</b> (${esc(prazo)}). After that, Atlas <b style="color:${COR.tinta}">pauses</b> and waits for you to sort it out.`),
    link ? botao(link, 'Update my payment') : '',
    caixa('What happens if I do nothing', ['The projects already built stay yours, on your GitHub.', 'Only building new things is paused.', 'Once you pay, Atlas picks up where it left off on its own.']),
    rodape('The charge is made on the account you used when you bought. Atlas doesn’t keep your card details.'),
    `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:${COR.claro}">${esc(AJUDA_EN)}</p>`,
  ].join('')
  return {
    assunto: ultimo ? 'Last call: your Atlas subscription' : 'Your Atlas subscription needs attention',
    texto: [
      `${quem}${cap('the charge for your subscription didn’t go through.')}`,
      `Your projects keep moving until ${data} (${prazo}). After that, Atlas pauses and waits for you to sort it out.`,
      'What’s already built stays yours, on your GitHub. Once you pay, Atlas picks up where it left off on its own.',
      ...(link ? ['', `Update my payment: ${link}`] : []),
      '',
      AJUDA_EN,
    ].join('\n'),
    html: moldura({ lang: 'en-US', titulo, subtitulo: 'No stress: there’s time to fix it.', preheader: `Your projects keep going until ${data}.`, corpo }),
  }
}

/** Asaas (auditoria de 15/12/2026): o 1º pagamento caiu e a pessoa ainda não fez o cadastro. Boleto compensa dias depois e o Pix
 *  pode ser pago com a página fechada: sem este e-mail, quem pagou não tinha como chegar ao Atlas. Só Brasil, só português. */
export function montarPagamentoConfirmado(d: { link: string }): EmailMontado {
  const link = linkSeguro(d.link)
  const corpo = [
    p('Recebemos o seu pagamento. Obrigado por escolher o Atlas!'),
    p('Agora falta <b>um passo só</b>: contar o seu nome e o que a sua empresa faz. Leva 1 minuto. Depois disso, o Atlas te manda o e-mail para instalar.'),
    link ? botao(link, 'Terminar o meu cadastro') : '',
    caixa('O que vai acontecer', ['1. Você clica no botão e responde 4 perguntas curtas.', '2. Chega outro e-mail, com o botão de instalar o Atlas.', '3. Você abre esse e-mail no computador onde vai trabalhar.']),
    rodape('Já fez o cadastro logo depois de pagar? Então está tudo certo: pode ignorar este e-mail.'),
    `<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:${COR.claro}">Perdeu este e-mail depois? Entre em Minha conta, no site do Atlas, com o e-mail da compra.</p>`,
  ].join('')
  return {
    assunto: 'Pagamento confirmado: falta um passo para usar o Atlas',
    texto: [
      'Recebemos o seu pagamento. Obrigado por escolher o Atlas!',
      '',
      'Agora falta um passo só: contar o seu nome e o que a sua empresa faz. Leva 1 minuto.',
      ...(link ? ['', `Termine o seu cadastro aqui: ${link}`] : []),
      '',
      'Depois disso, o Atlas te manda o e-mail para instalar.',
      'Já fez o cadastro logo depois de pagar? Então está tudo certo: pode ignorar este e-mail.',
    ].join('\n'),
    html: moldura({ titulo: 'Pagamento confirmado.', subtitulo: 'Falta um passo só para você começar a usar o Atlas.', preheader: 'Clique no botão e termine o seu cadastro. Leva 1 minuto.', corpo }),
  }
}
