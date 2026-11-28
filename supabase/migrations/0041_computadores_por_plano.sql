-- Atlas · planos (Luiz, 28/11/2026): Start constrói em 1 computador, Team em até 2 e Master em até 4 ao mesmo tempo.
-- Antes: um computador ativo por licença. Agora: um registro ativo por (licença, computador); o limite do plano é conferido
-- no servidor (ativacao.ts) antes de inserir.
drop index if exists ativacoes_um_ativo_por_licenca;
create unique index if not exists ativacoes_um_ativo_por_computador on ativacoes (licenca_id, computador_hash) where ativo;
