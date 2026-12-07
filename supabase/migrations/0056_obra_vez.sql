-- M96 (07/12/2026): a vez da obra. Só um lugar trabalha numa obra por vez: o computador do dono ou a nuvem do GitHub dele.
-- Guarda só quem está com a obra, desde quando, a última batida e se o computador pediu a obra de volta. Nada de código.
create table if not exists obra_vez (
  licenca_id uuid not null references licencas(id) on delete cascade,
  obra_id    text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  lugar      text not null check (lugar in ('computador', 'nuvem')),
  desde      timestamptz not null,
  batida     timestamptz not null,
  devolver   boolean not null default false,
  primary key (licenca_id, obra_id)
);

alter table obra_vez enable row level security;
revoke all on obra_vez from public, anon, authenticated;
grant select, insert, update, delete on obra_vez to service_role;
