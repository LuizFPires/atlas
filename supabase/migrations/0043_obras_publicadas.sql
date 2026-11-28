-- Atlas · regra B (Luiz, 28/11/2026): parou de pagar o Atlas, o sistema construído continua para os clientes do dono; a área do
-- dono mostra um aviso e, depois de 30 dias, fica limitada. Cada obra publicada tem uma CHAVE pública que o sistema usa só para
-- perguntar "assinatura ativa ou não" (/obras/assinatura). Só o servidor lê e grava.
create table if not exists obras_publicadas (
  chave text primary key check (chave ~ '^[a-f0-9]{32}$'),
  licenca_id uuid not null references licencas(id) on delete cascade,
  obra_id text not null check (obra_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  criado_em timestamptz not null default now(),
  unique (licenca_id, obra_id)
);
alter table obras_publicadas enable row level security;
revoke all on obras_publicadas from anon, authenticated;
