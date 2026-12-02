-- Atlas · consumo no admin (Luiz, 01/12/2026). O computador do dono manda os NÚMEROS de cada rodada do Claude numa obra (custo
-- equivalente que o Claude Code informa, passos, tokens, cache, duração) e o tipo de trabalho; nunca texto da conversa nem código.
-- Guardados 30 dias. Só o servidor lê e grava.
create table if not exists consumo_obras (
  id bigserial primary key,
  licenca_id uuid not null references licencas(id) on delete cascade,
  obra_id text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  obra_nome text not null default '' check (char_length(obra_nome) <= 80),
  tipo text not null check (tipo in ('linha', 'pedido', 'ajuda', 'vistoria', 'prototipo', 'estilo', 'outro')),
  fim timestamptz not null,
  custo numeric(12, 4) not null check (custo >= 0),
  passos integer not null check (passos >= 0),
  entrada bigint not null check (entrada >= 0),
  saida bigint not null check (saida >= 0),
  cache_lido bigint not null check (cache_lido >= 0),
  cache_criado bigint not null check (cache_criado >= 0),
  duracao_ms bigint not null check (duracao_ms >= 0),
  motivo text check (motivo is null or motivo ~ '^[a-z-]{1,30}$'),
  unique (licenca_id, obra_id, tipo, fim)
);
create index if not exists consumo_obras_fim on consumo_obras (fim desc);
alter table consumo_obras enable row level security;
revoke all on consumo_obras from anon, authenticated;
