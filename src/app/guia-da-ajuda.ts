// "Abrir a página certa" da Ajuda (Luiz, 21/12/2026 16h00): a página abre DENTRO do Atlas, com os passos da resposta à esquerda
// (o mesmo passo a passo clique por clique das contas e dos guias), em vez de largar o cliente no navegador comum.
import type { Guia, PassoGuia } from './guias-site'
import type { IdGuiaSite } from './ponte-navegador'
import type { RespostaAjuda } from './ponte-ajuda'

/** Páginas da Ajuda que abrem dentro do Atlas (o login do Claude e o Registro.br seguem fora ou no guia próprio). */
const DENTRO: Partial<Record<string, IdGuiaSite>> = {
  'github-apps': 'github-apps', 'github-inicio': 'github-inicio', 'vercel-novo': 'vercel-novo', 'vercel-painel': 'vercel-painel', 'supabase-painel': 'supabase-painel',
}

export function guiaDaAjuda(r: Pick<RespostaAjuda, 'texto' | 'passos' | 'traducoes' | 'pagina'>): Guia | null {
  const site = r.pagina ? DENTRO[r.pagina] : undefined
  if (!site) return null
  const frases = r.passos && r.passos.length ? r.passos : [r.texto]
  const passos: PassoGuia[] = frases.map((texto) => {
    const t = (r.traducoes ?? []).find((x) => texto.toLowerCase().includes(x.en.toLowerCase()))
    return { texto, ...(t ? { traducao: `${t.en} quer dizer "${t.pt}"` } : {}) }
  })
  return { id: 'ajuda', nome: 'a Ajuda do Atlas', rotulo: 'PASSO A PASSO DA AJUDA', onde: 'site', site, legenda: 'O site abre aqui ao lado.', passos, fimTexto: 'Pronto, fiz', saber: r.texto.slice(0, 500) }
}
