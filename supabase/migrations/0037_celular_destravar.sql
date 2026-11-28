-- Atlas · destravar a obra pelo celular (Luiz, 28/11/2026: "100% das ações têm que poder avançar pelo aplicativo").
-- Pedidos novos: 'aprovar_etapa' (Pode seguir), 'decidir' (a opção escolhida) e 'ajuda' (uma mensagem para a Ajuda do Atlas).
-- O notebook publica o MOMENTO de cada obra (o mesmo do painel: motivo, opções, botões e a conversa da Ajuda) em celular_momentos.
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda'));

create table if not exists celular_momentos (
  licenca_id    uuid not null references licencas(id) on delete cascade,
  obra_id       text not null check (obra_id ~ '^[A-Za-z0-9_.-]{1,64}$'),
  dados         jsonb not null check (pg_column_size(dados) <= 40000),
  atualizado_em timestamptz not null default now(),
  primary key (licenca_id, obra_id)
);
alter table celular_momentos enable row level security;
revoke all on celular_momentos from public, anon, authenticated;
grant select, insert, update, delete on celular_momentos to service_role;
-- Sem política: só a função do servidor (service role) lê e grava, sempre filtrando pela licença.
