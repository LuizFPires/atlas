-- Atlas · M91 (parte 2): o CRM do representante (Luiz, 05/12/2026), aproveitando o Pipeflow CRM dele:
-- contatos (os "leads"), negócios do quadro de Propostas (com a posição para arrastar e soltar) e o histórico de cada contato.
-- Cada linha é de UM representante. Só o servidor enxerga (RLS ligado, nada para o navegador). Pode rodar de novo.
create table if not exists representante_contatos (
  id uuid primary key default gen_random_uuid(),
  representante_id uuid not null references representantes(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  email text check (email is null or char_length(email) between 5 and 160),
  telefone text check (telefone is null or char_length(telefone) between 8 and 30),
  empresa text check (empresa is null or char_length(empresa) <= 120),
  cargo text check (cargo is null or char_length(cargo) <= 60),
  cidade text check (cidade is null or char_length(cidade) <= 80),
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  situacao text not null default 'novo' check (situacao in ('novo', 'em_contato', 'convertido', 'perdido')),
  -- De onde veio: digitado pelo representante, ou marcado pelo assistente do site (M93).
  origem text not null default 'manual' check (origem in ('manual', 'site')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists representante_contatos_rep_idx on representante_contatos (representante_id, criado_em desc);

create table if not exists representante_negocios (
  id uuid primary key default gen_random_uuid(),
  representante_id uuid not null references representantes(id) on delete cascade,
  contato_id uuid references representante_contatos(id) on delete set null,
  titulo text not null check (char_length(titulo) between 2 and 100),
  valor numeric(12, 2) not null default 0 check (valor >= 0),
  etapa text not null default 'novo' check (etapa in ('novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao', 'ganho', 'perdido')),
  prazo date,
  -- Ordem dentro da coluna: ao soltar entre dois cartões, vale a média das posições vizinhas (só o cartão movido é salvo).
  posicao double precision not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists representante_negocios_rep_idx on representante_negocios (representante_id, etapa, posicao);

create table if not exists representante_atividades (
  id uuid primary key default gen_random_uuid(),
  representante_id uuid not null references representantes(id) on delete cascade,
  contato_id uuid not null references representante_contatos(id) on delete cascade,
  tipo text not null check (tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'nota')),
  descricao text not null check (char_length(descricao) between 1 and 2000),
  ocorreu_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index if not exists representante_atividades_contato_idx on representante_atividades (contato_id, ocorreu_em desc);

alter table representante_contatos enable row level security;
alter table representante_negocios enable row level security;
alter table representante_atividades enable row level security;
revoke all on representante_contatos, representante_negocios, representante_atividades from public, anon, authenticated;
grant select, insert, update, delete on representante_contatos to service_role;
grant select, insert, update, delete on representante_negocios to service_role;
grant select, insert, update, delete on representante_atividades to service_role;
