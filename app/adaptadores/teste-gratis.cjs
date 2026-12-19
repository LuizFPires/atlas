// Teste grátis novo (Luiz, 19/12/2026): vale SÓ para quem chegou pelo teste grátis da página de vendas. A tela decide com a
// licença assinada pelo servidor (src/app/teste-gratis.ts) e avisa o processo principal; aqui fica a última resposta, lembrada
// num arquivo para o trabalho em segundo plano (desenho do protótipo ao abrir o Atlas) não precisar esperar a tela.
// Regra: só `true` liga. Qualquer outra coisa, erro ou arquivo torto = o Atlas inteiro, como sempre.
const fs = require('node:fs')
const path = require('node:path')

function criarMarcaTeste({ arquivo }) {
  let valor = false
  try { valor = JSON.parse(fs.readFileSync(arquivo, 'utf8')).teste === true } catch { valor = false }
  return {
    agora: () => valor,
    definir(v) {
      const novo = v === true
      if (novo === valor) return
      valor = novo
      try { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); fs.writeFileSync(arquivo, JSON.stringify({ teste: novo })) } catch { /* vale nesta sessão */ }
    },
  }
}

module.exports = { criarMarcaTeste }
