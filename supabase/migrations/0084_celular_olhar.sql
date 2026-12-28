-- Agente de sucesso no celular (Luiz, 27/12/2026). Pedido novo: 'olhar' (o Claude do dono, no notebook, olha a tela em que ele travou).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto','revisao_geral','decisoes','jeito','tampa','olhar'));
