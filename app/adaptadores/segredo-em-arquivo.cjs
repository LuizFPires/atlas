// Chave nunca vai em arquivo (Luiz, 29/12/2026 14h35, FIO): a obra mandou o dono colar a chave do Claude no Bloco de Notas e enviar por
// "Enviar arquivo". Regra fixa: o Atlas nunca mostra um pedido assim. A chave entra só no campo de chave, direto para os segredos do
// servidor do cliente. As mesmas 4 linhas estão em .claude/hooks/ocorrencias.cjs (o teste compara).
'use strict'
const RE_ARQUIVO_DE_CHAVE = /bloco de notas|arquivo de texto|(?:num|em um|no|nesse|esse|um) arquivo|enviar arquivo|\.txt\b|\.env\b/i
const RE_SEGREDO = /\bchaves?\b(?! (?:de acesso|pix|da nota|da nf|prim[aá]ria))|\btokens?\b|\bapi[ _-]?keys?\b|\bsegredos?\b/i
const RE_SENHA_EM_TEXTO = /\bsenhas?\b[^.]{0,120}(?:bloco de notas|arquivo de texto|\.txt\b)|(?:bloco de notas|arquivo de texto|\.txt\b)[^.]{0,120}\bsenhas?\b/i
const pedeSegredoEmArquivo = (t) => (RE_SEGREDO.test(String(t || '')) && RE_ARQUIVO_DE_CHAVE.test(String(t || ''))) || RE_SENHA_EM_TEXTO.test(String(t || ''))
module.exports = { pedeSegredoEmArquivo }
