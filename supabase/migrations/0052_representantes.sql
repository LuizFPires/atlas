-- Atlas · M89: representantes (pedido do Luiz, 04/12/2026). Quem vende o Atlas tem um link e um código; a venda só entra na
-- carteira dele quando o cliente chega por esse link ou código (ou quando o gestor liga à mão no admin). Pode rodar de novo.
-- 1) representantes: quem são, o código de venda e a situação (ativo, suspenso, desligado).
-- 2) clientes: de qual representante é (representante_id), o código que chegou com a compra (representante_codigo, mesmo que
--    não seja de ninguém: é a lista "vendas sem representante definido") e como foi ligado (pelo link ou à mão).
create table if not exists representantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 80),
  cidade text check (cidade is null or char_length(cidade) between 1 and 80),
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  email text not null unique check (email = lower(email) and char_length(email) between 5 and 160),
  telefone text check (telefone is null or char_length(telefone) between 8 and 30),
  codigo text not null unique check (codigo ~ '^[a-z0-9]{3,20}$'),
  situacao text not null default 'ativo' check (situacao in ('ativo', 'suspenso', 'desligado')),
  criado_em timestamptz not null default now(),
  suspenso_em timestamptz,
  desligado_em timestamptz,
  -- Percentual do dia da saída (direito adquirido): vale pelos 12 meses seguintes ao desligamento.
  percentual_saida numeric(5, 2) check (percentual_saida is null or percentual_saida between 0 and 100)
);
alter table representantes enable row level security;
revoke all on representantes from public, anon, authenticated;
grant select, insert, update on representantes to service_role;

alter table clientes add column if not exists representante_id uuid references representantes(id);
alter table clientes add column if not exists representante_codigo text check (representante_codigo is null or representante_codigo ~ '^[a-z0-9]{3,20}$');
alter table clientes add column if not exists representante_origem text check (representante_origem is null or representante_origem in ('link', 'manual'));
alter table clientes add column if not exists representante_ligado_em timestamptz;
create index if not exists clientes_representante_idx on clientes (representante_id) where representante_id is not null;
grant select, update on clientes to service_role;
