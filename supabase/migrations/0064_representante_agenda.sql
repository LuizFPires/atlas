-- M92 — Agenda do representante e conversa marcada (Luiz, 04/12/2026; construção 12/12/2026).
-- Só o servidor (service role) lê e escreve: RLS ligada e nenhuma política para anon/authenticated.
alter table representantes
  add column if not exists horarios jsonb,
  add column if not exists disponivel_ate timestamptz,
  add column if not exists ultima_conversa_em timestamptz;

create table if not exists representante_travas (
  id uuid primary key default gen_random_uuid(),
  representante_id uuid not null references representantes(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  criado_em timestamptz not null default now()
);
create index if not exists representante_travas_rep on representante_travas (representante_id, inicio);
alter table representante_travas enable row level security;

create table if not exists conversas_marcadas (
  id uuid primary key default gen_random_uuid(),
  representante_id uuid references representantes(id) on delete set null,
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  nome text not null check (char_length(nome) between 1 and 80),
  email text not null check (char_length(email) <= 254),
  whatsapp text not null check (char_length(whatsapp) <= 20),
  cidade text check (cidade is null or char_length(cidade) <= 80),
  uf text check (uf is null or char_length(uf) <= 4),
  resumo jsonb,
  situacao text not null default 'marcada' check (situacao in ('marcada', 'cancelada', 'sem_representante')),
  contato_id uuid references representante_contatos(id) on delete set null,
  negocio_id uuid references representante_negocios(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists conversas_marcadas_inicio on conversas_marcadas (inicio);
create index if not exists conversas_marcadas_rep on conversas_marcadas (representante_id, inicio);
-- Um representante não tem duas conversas marcadas no mesmo horário.
create unique index if not exists conversas_marcadas_sem_choque on conversas_marcadas (representante_id, inicio) where situacao = 'marcada';
alter table conversas_marcadas enable row level security;

grant select, insert, update, delete on representante_travas to service_role;
grant select, insert, update, delete on conversas_marcadas to service_role;
