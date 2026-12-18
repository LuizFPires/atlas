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

/** "17/12 às 22:14", no fuso de quem vê. */
export function quandoCurto(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} às ${p(d.getHours())}:${p(d.getMinutes())}`
}
