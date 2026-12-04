-- Arquivo que a obra pediu numa parada (planilha, PDF), mandado pelo celular (Luiz, 04/12/2026).
-- Ele sobe TRANCADO (só o notebook do cliente abre) na mesma tabela das fotos de referência e some quando o notebook baixa.
-- Um arquivo de até 5 MB, trancado e em base64, passa do limite antigo (pensado para fotos de 2 MB): o limite sobe para 7,1 milhões
-- de letras. A regra de tamanho de cada tipo (foto 2 MB, arquivo 5 MB) continua na função, antes de gravar.
alter table celular_referencias drop constraint if exists celular_referencias_imagem_check;
alter table celular_referencias add constraint celular_referencias_imagem_check check (char_length(imagem) <= 7100000);
