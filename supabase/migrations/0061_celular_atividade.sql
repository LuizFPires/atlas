-- Luiz, 11/12/2026 13h56: a atividade ao vivo da obra no celular ("cada linha de código que alterar, podia ter uma informação na
-- tela, igual o Claude mesmo"). O notebook (ou a nuvem) guarda aqui as últimas ações da obra, em frases simples; o celular do dono
-- lê junto com o resto do estado. assistindo_ate: até quando a tela da obra está aberta no celular (o notebook só manda ao vivo
-- enquanto alguém olha). Nada de código: só a frase e o caminho do arquivo.
create table if not exists celular_atividade (
  licenca_id     uuid not null references licencas(id) on delete cascade,
  obra_id        text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  linhas         jsonb not null default '[]'::jsonb check (pg_column_size(linhas) <= 8000),
  em             timestamptz,
  assistindo_ate timestamptz,
  primary key (licenca_id, obra_id)
);
alter table celular_atividade enable row level security;
revoke all on celular_atividade from public, anon, authenticated;
grant select, insert, update, delete on celular_atividade to service_role;
