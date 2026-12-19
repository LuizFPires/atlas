-- M154 (Luiz, 19/12/2026, opção B): escolher o jeito do sistema pelo celular. O celular manda o jeito escolhido ('jeito');
-- a fase 'jeitos' e as frases ficam no jsonb de celular_projetos (sem restrição de banco).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto','revisao_geral','decisoes','jeito'));
