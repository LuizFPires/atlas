import type { SVGProps } from 'react'

/** Ícones de traço (stroke 2,2). Nunca emoji. */
const CAMINHOS = {
  microfone: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  ajuda: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />,
  pausa: <path d="M9 5v14M15 5v14" />,
  ajustes: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  lista: <path d="M4 6h16M4 12h10M4 18h6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  seta: <path d="M5 12h14M13 6l6 6-6 6" />,
  // Câmera do campo de conversa, como no WhatsApp (Luiz, 09/12/2026).
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  play: <path d="M8 5l12 7-12 7z" />,
  // Chave do modo da obra (Luiz, 18/12/2026 12h21): robozinho = automático; mão = passo a passo.
  robo: <><rect x="5" y="8" width="14" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01M10 16.5h4M3 12v3M21 12v3" /><circle cx="12" cy="3.5" r="1" /></>,
  mao: <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11.5V4.5a1.5 1.5 0 0 1 3 0V12M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.6-2.2L3.6 15a1.6 1.6 0 0 1 2.4-2.1L8 15" />,
  'seta-esquerda': <path d="M19 12H5M11 18l-6-6 6-6" />,
  recarregar: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  nuvem: <path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.9 9.1 4.5 4.5 0 0 0 7 18z" />,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  cadeado: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  lua: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  tesoura: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.1 8.1 20 20M8.1 15.9 20 4" />
    </>
  ),
  moeda: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2A2.7 2 0 0 1 9.4 15M12 6v1.5M12 16.5V18" />
    </>
  ),
  caixa: <path d="M3 8l9-5 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8" />,
  haltere: <path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12" />,
  aperto: <path d="M3 12l4-4 4 1 3-2 6 5-5 5-3-1-2 2-3-3M7 8l-4 4" />,
  prato: (
    <>
      <path d="M5 3v8a2 2 0 0 0 2 2v8M9 3v8a2 2 0 0 1-2 2M7 3v6" />
      <path d="M17 21V3c-2.5 1.5-3 5-3 8h3" />
    </>
  ),
  presente: <><rect x="4" y="11" width="16" height="9" rx="1.5" /><path d="M3 7.5h18V11H3zM12 7.5V20M12 7.5C10.5 4 7 3.5 7 5.7c0 1.3 1.6 1.8 5 1.8zM12 7.5c1.5-3.5 5-4 5-1.8 0 1.3-1.6 1.8-5 1.8z" /></>,
  brilho: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />,
  celular: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </>
  ),
  computador: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  notebook: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M2 19h20" />
    </>
  ),
  pessoas: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0M16 5a3.2 3.2 0 0 1 0 6M18 14a6 6 0 0 1 3 6" />
    </>
  ),
  pasta: <path d="M3 6h6l2 2h10v11H3z" />,
  obra: <path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" />,
  martelo: <path d="M14 4l6 6-3 3-6-6zM12 8L4 16l4 4 8-8" />,
  calendario: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  sino: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />,
  clipe: <path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.5 17.3a1.7 1.7 0 0 1-2.4-2.4L15 7" />,
  imagem: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  paleta: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3Z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="15" cy="7.5" r="1" />
    </>
  ),
  livro: <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11" />,
  escudo: <path d="M12 3 4.5 6v6c0 4.4 3.2 7.9 7.5 9 4.3-1.1 7.5-4.6 7.5-9V6L12 3zM9 12l2.2 2.2L15.5 10" />,
  chevron: <path d="m15 6-6 6 6 6" />,
  rosto: <><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 16c1.5 1.2 3.5 1.2 5 0" /></>,
  alerta: <path d="M12 3 2 20h20L12 3zM12 10v4.5M12 17.2v.1" />,
  mapa: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  'zoom-mais': (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3M11 8v6M8 11h6" />
    </>
  ),
  'zoom-menos': (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3M8 11h6" />
    </>
  ),
  olho: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  'olho-corte': (
    <>
      <path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.6 8.4 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
    </>
  ),
  qrcode: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2M7 7h0M17 7h0M7 17h0" />,
  // Atendente com fone (Luiz, 29/11/2026): o botão de ajuda do menu; o microfone fica só onde se fala.
  atendente: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><path d="M4 14h3v5H5.5A1.5 1.5 0 0 1 4 17.5zM20 14h-3v5h1.5a1.5 1.5 0 0 0 1.5-1.5z" /><path d="M18 19c0 1.7-2 2.5-5 2.5h-1" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.1" /></>,
  bandeira: <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" />,
  alvo: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  // Raio: lembra "ação" — o que você liga, bloqueia ou libera na mão.
  lupa: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  mais: <path d="M12 5v14M5 12h14" />,
  lapis: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  whatsapp: <path d="M4 20l1.3-4A8 8 0 1 1 8.2 18.8zM9 9.5c.2 2.6 2.4 4.8 5 5l1-1.2-1.8-.9-.8.7a4 4 0 0 1-2-2l.7-.8-.9-1.8z" />,
  email: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  telefone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  estrela: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  alfinete: <path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7" />,
  // Luiz, 11/12/2026: o ⋯ das opções da obra no celular.
  pontos: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth={3.2} />,
  // Grade de quadradinhos: "todas as telas" (Usar o sistema web, Luiz 30/11/2026).
  grade: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  // Análises do representante (13/12/2026): barras subindo.
  grafico: <path d="M4 20h16M7 16v-4M12 16V8M17 16V5" />,
  lixeira: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  // Seta saindo da caixa: enviar a obra para outra pessoa (Luiz, 03/12/2026).
  enviar: <path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5" />,
  raio: <path d="M13 2 3 14 12 14 11 22 21 10 12 10Z" />,
} as const

export type NomeIcone = keyof typeof CAMINHOS

export function Icone({ nome, tamanho = 20, ...resto }: { nome: NomeIcone; tamanho?: number } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-icone={nome} {...resto}>
      {CAMINHOS[nome]}
    </svg>
  )
}
