// Os 10 jeitos de usar (Luiz, 12/12/2026): o que o Atlas escreve no design system da obra sobre o jeito escolhido.
// O nome e a arrumação saem DAQUI, nunca da tela: o que a tela manda é só o número do jeito.
// As telas dos jeitos ficam em src/app/jeitos (geradas de docs/prototipos/modelos-de-design).
'use strict'

const ARRUMACAO = Object.freeze({
  1: { nome: 'Vitrine',
    celular: 'Fotos grandes ocupam a tela e os títulos usam letra clássica (com serifa). A tela inicial abre com uma foto de ponta a ponta e uma frase curta; os itens aparecem como cartões com foto; menu de 4 abas embaixo.',
    computador: 'Menu em cima, com a marca no centro. A tela inicial é dividida em duas metades: uma foto grande de um lado e a lista do dia do outro. As pessoas aparecem como cartões com foto.' },
  2: { nome: 'Painel',
    celular: 'Os números na frente: um cartão grande com o número mais importante, três números menores e a lista do dia. Menu embaixo com um botão redondo de "mais" no meio. Formulários em passos, com barra de progresso.',
    computador: 'Menu na lateral esquerda. Em cima, o cartão do número principal e três números; embaixo, a lista do dia e um gráfico de barras da semana. Listas em tabela com etiquetas de situação.' },
  3: { nome: 'Linha do tempo',
    celular: 'O dia inteiro como um calendário: faixa da semana em cima e as horas descendo, com blocos coloridos. Criar e ver detalhes abre uma folha por cima, vinda de baixo. Botão de "mais" flutuando no canto.',
    computador: 'A semana inteira em grade (dias nas colunas, horas nas linhas). Um calendário pequeno do mês na lateral esquerda. O detalhe abre numa gaveta à direita; criar abre uma janela no centro.' },
  4: { nome: 'Conversa',
    celular: 'Sem menus: a tela é um bate-papo. A pessoa escreve ou fala e o sistema responde em balões, com cartões dentro da resposta e botões de resposta rápida. Barra de escrever com microfone embaixo.',
    computador: 'Três colunas: atalhos de pedidos prontos à esquerda, a conversa no meio e um resumo do assunto à direita (o dia, a pessoa ou a confirmação).' },
  5: { nome: 'Um de cada vez',
    celular: 'Letras gigantes em caixa alta e uma decisão por tela. O item da vez ocupa a tela toda, com dois botões enormes embaixo. Cantos retos, sem enfeite. Pensado para usar em pé, com pressa.',
    computador: 'Tela dividida ao meio: o item da vez em letras gigantes de um lado e a fila do outro. As escolhas aparecem como colunas inteiras, lado a lado.' },
  6: { nome: 'Cofre',
    celular: 'Topo escuro com a saudação e um cartão claro do valor principal por cima; embaixo, uma folha clara com ações redondas e a lista de movimentos, com valores à direita. Teclado de números para digitar e comprovante no final.',
    computador: 'Lado esquerdo escuro com o valor principal e as ações redondas; lado direito, uma folha clara com o movimento em lista.' },
  7: { nome: 'Quadro',
    celular: 'Colunas de etapas com bilhetes coloridos para arrastar de uma para a outra. Criar é preencher um bilhete grande; abrir um bilhete mostra a lista de passos e as anotações.',
    computador: 'Quatro colunas de etapas enchendo a tela, com os bilhetes dentro. Criar abre o bilhete grande no centro, por cima do quadro.' },
  8: { nome: 'Lista',
    celular: 'Simples como os ajustes do celular: título grande, busca, grupos de linhas brancas com seta à direita e botão principal preto embaixo. Sem cor de enfeite.',
    computador: 'Três colunas: os assuntos à esquerda, a lista no meio e o detalhe à direita, em grupos de linhas.' },
  9: { nome: 'Mosaico',
    celular: 'Blocos arredondados de tamanhos diferentes, em dois grupos com título, e um só bloco na cor de destaque. Uma barrinha escura flutuando embaixo faz o papel de menu.',
    computador: 'Blocos enchendo a tela em 4 colunas, com um só em destaque, e a barrinha flutuante embaixo, no centro.' },
  10: { nome: 'Mural',
    celular: 'Como uma rede social: fileira de histórias redondas em cima, publicações com foto grande, botões de curtir e comentar, e perfil com grade de fotos. Menu embaixo com o botão de criar no meio.',
    computador: 'Menu à esquerda com a marca em letra cursiva, o mural no meio e sugestões à direita. Criar abre uma janela com a foto de um lado e os campos do outro.' },
})

// As mesmas de src/app/jeitos/jeitos.ts (um teste confere que são iguais).
const REGRAS_DE_UI = Object.freeze([
  'Alinhamento: tudo numa mesma grade; nada fora de linha.',
  'Espaçamento: margens, respiros e vãos sempre na grade de 4 px (4, 8, 12, 16, 20, 24, 32).',
  'Hierarquia: em cada tela, um título, uma informação principal e um botão principal; o resto é apoio.',
  'Leitura: todo texto e toda letra de botão com contraste de 4,5 ou mais em relação ao fundo.',
  'Consistência: o mesmo botão, a mesma cor e o mesmo ícone querem dizer a mesma coisa em todas as telas.',
  'Estados: todo botão tem o jeito normal, apertado, carregando e desligado; toda lista tem a tela vazia e a tela de erro, com o que fazer em seguida.',
  'Tamanhos de tela: funciona no celular, no tablet e no computador; nada cortado nem espremido.',
  'O botão principal é grande, fica perto do polegar (embaixo, no celular) e é o único com a cor de destaque na tela.',
  'Poucas escolhas por tela; o que anda junto fica junto.',
])

module.exports = { ARRUMACAO, REGRAS_DE_UI }
