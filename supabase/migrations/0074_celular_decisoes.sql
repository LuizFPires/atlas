-- Perguntas que mudam a construção pelo celular (Luiz, 14/12/2026): o celular manda as decisões do dono ('decisoes') e o notebook
-- continua a obra nova com elas no relato. A fase 'perguntas' fica no jsonb de celular_projetos (sem restrição de banco).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto','revisao_geral','decisoes'));
