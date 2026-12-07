-- Revisão geral pelo celular (Luiz, 07/12/2026: "deixa esse botão de revisão geral pronto para todos").
-- Pedido 'revisao_geral': começar a revisão, consertar o que ela achou ou "Agora não". O notebook executa; o servidor só leva.
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto','revisao_geral'));
