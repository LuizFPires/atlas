// Fidelidade da etapa do visual com o protótipo aprovado pelo Luiz em 12/12/2026 (docs/prototipos/modelos-de-design):
// os textos que o cliente lê na tela dos 10 jeitos são os mesmos do protótipo.
// Diferenças conscientes (PLAN.md, milestone 152): "Quero este, com um ajuste" e a criação pela referência a partir de um jeito
// ficam para o milestone 153; até lá, "Nenhum me agradou" leva ao caminho antigo das referências (3 estilos).
import proto from '../../docs/prototipos/modelos-de-design/index.html?raw'
import tela from './EscolherJeito.tsx?raw'
import etapa from './Estilo.tsx?raw'

const TEXTOS = [
  'Pensando em algumas telas para você escolher',
  'Lendo a sua ideia', 'Desenhando as telas do celular', 'Desenhando as telas do computador', 'Montando os 10 jeitos de usar',
  'O Atlas monta as suas telas em 10 jeitos diferentes de usar. Leva cerca de 2 minutos.',
  'Criar outro pela minha referência', 'Nenhum me agradou: criar outro pela minha referência',
  'No celular', 'No computador', 'Toque para ampliar', 'TOQUE PARA TROCAR', 'Código da cor',
  'Quero este', 'Você escolheu este', 'Usar este visual →',
  'Fundo das telas e áreas grandes',
]

test('os textos da tela dos 10 jeitos são os do protótipo aprovado', () => {
  for (const t of TEXTOS) {
    expect(proto, t).toContain(t)
    expect(tela, t).toContain(t)
  }
})

test('o título e a explicação da etapa são os do protótipo', () => {
  for (const t of ['Como o seu sistema vai parecer?', 'Estas já são as telas de verdade do seu sistema, em 10 jeitos bem diferentes de usar, cada um com o caminho completo em 5 telas. Escolha o jeito que mais combina: as telas escolhidas seguem direto para o protótipo.']) {
    expect(proto, t).toContain(t)
    expect(etapa, t).toContain(t)
  }
})
