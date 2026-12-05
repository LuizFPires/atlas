-- Atlas · M90: a participação do representante é calculada sobre o valor LÍQUIDO (decisão do Luiz, 04/12/2026):
-- o que o cliente pagou, menos a taxa do meio de pagamento. Aqui fica guardada a taxa que a Stripe cobrou em cada
-- pagamento. Nulo = a taxa ainda não foi lida (pagamento antigo, ou a Stripe ainda não informou). Pode rodar de novo.
alter table pagamentos add column if not exists taxa_gateway numeric(12, 2) check (taxa_gateway is null or taxa_gateway >= 0);
grant select, update on pagamentos to service_role;
