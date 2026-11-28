-- Atlas · M82 (Luiz, 28/11/2026): apps prontos dentro do Atlas. Cada licença tem no máximo um de cada segmento,
-- comprado (R$ 590 / US$ 590, pagamento único) ou incluso no plano anual (Team 1, Master 2). Só o servidor lê e grava.
create table if not exists apps_prontos (
  id uuid primary key default gen_random_uuid(),
  licenca_id uuid not null references licencas(id) on delete cascade,
  segmento text not null check (segmento in ('barbearia', 'restaurante', 'mercearia', 'academia')),
  origem text not null check (origem in ('compra', 'incluso')),
  sessao_ref text unique,
  criado_em timestamptz not null default now(),
  unique (licenca_id, segmento)
);
alter table apps_prontos enable row level security;
revoke all on apps_prontos from anon, authenticated;

-- Pelo celular: pedido 'app_pronto' (o notebook monta o app como obra nova).
alter table celular_pedidos drop constraint if exists celular_pedidos_tipo_check;
alter table celular_pedidos add constraint celular_pedidos_tipo_check
  check (tipo in ('obra_nova','ajuste','aprovar_telas','nome','construir','pausar','continuar','foto_ajuda','testar','entrevistar','aprovar_etapa','decidir','ajuda',
                  'ligar_conta','chave_conta','ocorrencia','trava','publicar','mudanca','teste_pausa','repetir','modo','atualizar','app_pronto'));
