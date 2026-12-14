-- M158 (Luiz, 14/12/2026): vendas em real pelo Asaas da SBL, ao lado da Stripe (dólar).
-- contas_gateway passa a dizer de qual meio de pagamento é a conta. Nenhum segredo no banco: segredo_ref
-- continua sendo só o NOME (ASAAS_<ref>_SK e ASAAS_<ref>_WEBHOOK no cofre do Supabase).
alter table contas_gateway
  add column if not exists gateway text not null default 'stripe' check (gateway in ('stripe','asaas'));

-- A conta do Asaas da SBL, em modo de teste (sandbox). conta_stripe_id é a chave única antiga da tabela: aqui só um rótulo.
insert into contas_gateway (conta_stripe_id, segredo_ref, modo, base_retorno, gateway)
values ('asaas-sbl', 'SBL', 'teste', 'https://atlas-ia.app.br', 'asaas')
on conflict (conta_stripe_id) do nothing;
