-- Atlas · o protótipo da obra no celular, a qualquer hora (Luiz, 16/12/2026). O notebook publica as telas navegáveis da obra
-- (já protegidas) no armazém de protótipos e guarda aqui só o token, um por obra. O projeto (celular_projetos) não muda.
create table if not exists celular_prototipos (
  licenca_id    uuid not null references licencas(id) on delete cascade,
  obra_id       text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  token         text not null check (token ~ '^[A-Za-z0-9_-]{40,64}$'),
  atualizado_em timestamptz not null default now(),
  primary key (licenca_id, obra_id)
);
alter table celular_prototipos enable row level security;
-- Sem política: só a função do servidor (service role) lê e grava, sempre filtrando pela licença.
revoke all on celular_prototipos from public, anon, authenticated;
grant select, insert, update, delete on celular_prototipos to service_role;
