-- Atlas · atualizar o Atlas do notebook pelo celular (Luiz, 28/11/2026: o notebook rodava uma versão antiga e só se atualizava
-- quando alguém fechasse o Atlas). Pedido novo: 'atualizar' (o notebook fecha, instala, reabre e religa as obras sozinho).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar'));
