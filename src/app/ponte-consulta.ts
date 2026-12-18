import { fusoDaTela } from '../i18n/formato'
// Consulta das etapas já feitas (Luiz, 18/12/2026 05h15 e 05h42): tocar numa etapa anterior mostra o que foi decidido,
// com o selo "Guardado", sem nada ser refeito. Lê só arquivos da obra (adaptadores/consulta.cjs).

export type EtapaConsultavel = 'ideia' | 'estilo' | 'batismo'

export interface IdeiaGuardada { relato: string; quando: string }
export interface VisualGuardado {
  tipo: 'jeito' | 'estilo' | 'identidade'
  nome: string
  de: string
  cores: { fundo: string; topo: string; destaque: string } | null
  /** Telas do celular do jeito escolhido (HTML não confiável: só em iframe sandbox). */
  telas: { nome: string; html: string }[]
  quando: string
}
export interface MarcaGuardada { nome: string; slogan: string; logo: { tipo: 'icone'; id: string } | { tipo: 'imagem'; dataUrl: string } | null; quando: string }

export interface PonteConsulta {
  ler(pasta: string, etapa: 'ideia'): Promise<IdeiaGuardada | null>
  ler(pasta: string, etapa: 'estilo'): Promise<VisualGuardado | null>
  ler(pasta: string, etapa: 'batismo'): Promise<MarcaGuardada | null>
  ler(pasta: string, etapa: EtapaConsultavel): Promise<IdeiaGuardada | VisualGuardado | MarcaGuardada | null>
}

/** Para testes e para o modo de demonstração. */
export function criarConsultaFixture(dados: Partial<{ ideia: IdeiaGuardada | null; estilo: VisualGuardado | null; batismo: MarcaGuardada | null }> = {}): PonteConsulta {
  return { ler: (async (_pasta: string, etapa: EtapaConsultavel) => dados[etapa] ?? null) as PonteConsulta['ler'] }
}

/** "17/12 às 22:14", no fuso de quem vê (Brasília em português; o do computador em inglês). */
export function quandoCurto(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const partes = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: fusoDaTela(), day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((p) => [p.type, p.value]))
  return `${partes.day}/${partes.month} às ${partes.hour}:${partes.minute}`
}
