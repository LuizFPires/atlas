-- Luiz (27/12/2026 14h47): tela "Seu notebook" no celular. Pedido novo: 'tampa' (o notebook ajusta para trabalhar com a tampa fechada).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto','revisao_geral','decisoes','jeito','tampa'));
