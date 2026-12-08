-- M96 partes 6 a 9 (07/12/2026): minutos do GitHub (o computador do dono conta e manda), a escolha dele quando acabam, o código
-- aberto por um tempo (o Atlas fecha sozinho) e o "só com o computador ligado". Nada aqui é segredo.
alter table nuvem_obras
  add column if not exists minutos_sobrando integer check (minutos_sobrando is null or minutos_sobrando between 0 and 1000000),
  add column if not exists minutos_total integer check (minutos_total is null or minutos_total between 0 and 1000000),
  add column if not exists minutos_em timestamptz,
  add column if not exists minutos_estimado boolean not null default false,
  add column if not exists renova_em date,
  add column if not exists escolha text check (escolha is null or escolha in ('esperar-computador', 'esperar-renovar', 'comprar')),
  add column if not exists abrindo boolean not null default false,
  add column if not exists aberto_ate timestamptz,
  add column if not exists aberto_bloqueio boolean not null default false,
  add column if not exists pausada boolean not null default false;
