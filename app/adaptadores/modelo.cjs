// Modelo do Claude usado pelo Atlas. Decisão do Luiz (02/12/2026): o cliente não escolhe mais; os agentes da construção já
// têm o modelo deles (frontmatter em .claude/agents), e o resto do Atlas (protótipo, estilo, nomes, Ajuda, coordenador da
// obra) usa o Opus 5.5. Uma escolha antiga guardada em <userData>\modelo.json é ignorada.
// Economia de cota (Luiz, 24/11/2026): na construção da obra, Opus só no plano Max; no Pro, Sonnet.
//
// COMO TESTAR: `node --test app/adaptadores/modelo.teste.cjs`.
'use strict'

const RECOMENDADO = 'claude-opus-5-5'
const ECONOMICO = 'claude-sonnet-5-5'

function criarModelo() {
  return {
    ler: () => RECOMENDADO,
    /** Argumentos para o Claude Code. */
    args: () => ['--model', RECOMENDADO],
    /** A linha de produção: Opus só no plano Max; no Pro (ou sem saber o plano), Sonnet. */
    argsDaLinha: (plano) => ['--model', plano === 'max' ? RECOMENDADO : ECONOMICO],
  }
}

module.exports = { criarModelo, RECOMENDADO, ECONOMICO }
