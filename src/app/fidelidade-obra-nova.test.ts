// Fidelidade da obra nova com o desenho aprovado pelo Luiz em 12/12/2026 (docs/prototipos/obra-nova, PLAN Milestone 155):
// a tela de obra nova (uma pergunta só, microfone grande), "O que você já tem?" e o protótipo trazido em 2 passos.
// Diferenças conscientes: o microfone tem os anéis pulsando (pedido do Luiz no mesmo dia, depois do desenho); o passo 2 pede
// o nome da obra (a pasta da obra nasce ali, como antes); as opções de sistema, planilha e obra recebida só aparecem onde existem.
import proto from '../../docs/prototipos/obra-nova/index.html?raw'
import obras from './Obras.tsx?raw'
import trazer from './Trazer.tsx?raw'

test.each([
  ['a pergunta', obras, ['O que você quer construir, ', 'Conte falando', 'Toque no microfone e conte a sua ideia', 'Conte escrevendo', 'Escreva ou cole um texto pronto', 'ROTEIRO · ', 'aqui do lado esquerdo', ' mostra o que contar. Leia antes, pense no que vai contar e tente responder todas as perguntas. Pode misturar os dois jeitos.', 'Já tem algo pronto?', 'Trazer protótipo, sistema ou planilha', 'Como funciona? (1 minuto)', 'Pode contar o tempo que quiser, na ordem que quiser. O Atlas desenha as telas com você e nada é construído antes de você aprovar.']],
  ['o que você já tem', obras, ['O que você já tem?', 'O Atlas continua de onde você parou.', 'Um protótipo', 'Telas feitas no Claude, ChatGPT, Lovable ou outra IA', 'Um sistema', 'Já existe e você quer continuar ou melhorar', 'Uma planilha', 'O Atlas transforma a planilha em sistema', 'Uma obra que me mandaram', '← Voltar']],
  ['já tenho um protótipo', trazer, ['JÁ TENHO UM PROTÓTIPO · 1 DE 2', 'Peça o protótipo para a IA que fez', 'Copiar o recado', 'Ver o que o recado diz', 'Já tenho o arquivo .zip →', 'JÁ TENHO UM PROTÓTIPO · 2 DE 2', 'Traga o arquivo que a IA devolveu', 'Escolher o arquivo .zip', 'O Atlas confere o que chegou e completa o que faltar, no mesmo estilo.', 'Tem também o link do protótipo no ar?', 'Colar o link']],
])('%s: os textos da tela são os do desenho aprovado', (_nome, tela, textos) => {
  for (const t of textos) {
    expect(proto, t).toContain(t)
    expect(tela, t).toContain(t)
  }
})
