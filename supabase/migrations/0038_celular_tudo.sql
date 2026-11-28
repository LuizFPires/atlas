-- Atlas · tudo que faz a obra andar também pelo celular (Luiz, 28/11/2026: "o telefone precisa ser uma forma do usuário fazer a
-- obra andar"). Pedidos novos: ligar_conta (GitHub/Vercel pelo código), chave_conta (Supabase, cifrada no celular), ocorrencia
-- (resolver/fazer depois), trava (deixar público), publicar (colocar no ar, corrigir, publicar já), mudanca (pós-obra),
-- teste_pausa (pausar/continuar o teste da ideia), repetir (o último pedido que deu erro) e modo (automático/etapa por etapa).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo'));
