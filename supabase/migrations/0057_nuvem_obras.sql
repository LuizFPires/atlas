-- M96 (07/12/2026): obras com a nuvem do GitHub ligada. Guarda o repositório e só o RESUMO (sha-256) da chave da nuvem,
-- a credencial que a máquina do GitHub do cliente usa para falar com o Atlas. A chave em si nunca fica no banco.
create table if not exists nuvem_obras (
  licenca_id  uuid not null references licencas(id) on delete cascade,
  obra_id     text not null check (obra_id ~ '^g[0-9a-f]{32}$'),
  repo        text not null check (char_length(repo) <= 201 and repo ~ '^[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*$'),
  chave_hash  text not null unique check (chave_hash ~ '^[0-9a-f]{64}$'),
  ligada_em   timestamptz not null,
  primary key (licenca_id, obra_id)
);

alter table nuvem_obras enable row level security;
revoke all on nuvem_obras from public, anon, authenticated;
grant select, insert, update, delete on nuvem_obras to service_role;
