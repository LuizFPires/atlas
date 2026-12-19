-- Atlas · saúde das obras e onde o cliente trava (Luiz, 18/12/2026; canvas AdminSaude e AdminFunil aprovados). O computador do
-- dono manda um retrato de cada obra, por regra fixa: em que etapa ela chegou e quando, e o que o vigia achou (nuvem que não
-- ligou, conta caída, obra parada esperando o dono). Sem código, texto do cliente nem segredo. Uma linha por obra (a mais nova).
create table if not exists obra_saude (
  licenca_id    uuid not null references licencas(id) on delete cascade,
  obra_id       text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  obra_nome     text not null default '' check (char_length(obra_nome) <= 80),
  etapas        jsonb not null default '{}'::jsonb check (pg_column_size(etapas) <= 4000),
  alertas       jsonb not null default '[]'::jsonb check (pg_column_size(alertas) <= 8000),
  versao        text not null default '' check (versao ~ '^[0-9.]{0,20}$'),
  atualizado_em timestamptz not null default now(),
  primary key (licenca_id, obra_id)
);
create index if not exists obra_saude_atualizado on obra_saude (atualizado_em desc);
alter table obra_saude enable row level security;
-- Sem política: só a função do servidor (service role) lê e grava.
revoke all on obra_saude from public, anon, authenticated;
grant select, insert, update, delete on obra_saude to service_role;
