// Luiz, 19/12/2026: o teste grátis novo (até 15 telas, o sistema funcionando só no computador, sem ligar contas) vale SÓ para quem
// chegou pelo teste grátis da página de vendas. Esta é a ÚNICA regra que decide isso no app; a marca vem do servidor
// (licencas.origem = 'degustacao', gravada só por criar_degustacao; a compra e a cortesia do gestor apagam).
// Sem resposta, resposta torta, compra ou cortesia do gestor: o Atlas inteiro, como sempre.
import type { ResumoLicenca } from './licenca-resumo'

export function ehTesteGratis(r: ResumoLicenca | null | undefined): boolean {
  return !!r && r.tipo === 'cortesia' && r.origem === 'degustacao'
}
