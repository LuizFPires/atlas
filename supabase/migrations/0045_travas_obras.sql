-- Atlas · travas recentes no admin (Luiz, 01/12/2026). O computador do dono manda as PARADAS do diário da obra (parada, defeito,
-- pedido a você, retomada), já resumidas e limpas (sem código, link, caminho de arquivo nem segredo), para o Luiz ver no painel
-- onde as obras emperram. Guardadas 30 dias. Só o servidor lê e grava.
create table if not exists travas_obras (
  id bigserial primary key,
  licenca_id uuid not null references licencas(id) on delete cascade,
  obra_id text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  obra_nome text not null default '' check (char_length(obra_nome) <= 80),
  tipo text not null check (tipo in ('parada', 'defeito', 'pedido', 'retomada')),
  texto text not null check (char_length(texto) <= 300),
  em timestamptz not null,
  unique (licenca_id, obra_id, tipo, em)
);
create index if not exists travas_obras_em on travas_obras (em desc);
alter table travas_obras enable row level security;
revoke all on travas_obras from anon, authenticated;
