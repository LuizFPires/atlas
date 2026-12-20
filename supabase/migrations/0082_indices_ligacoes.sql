-- Luiz, 19/12/2026 20h28 ("pode criar"): índices nas ligações entre tabelas que não tinham (achado do engenheiro de desempenho
-- em 06/12/2026, eram 9; conferido no banco hoje, são 11). Sem eles, apagar um cliente ou listar o que é de uma licença lê a
-- tabela inteira, e isso pesa quando o Atlas crescer. Tabelas pequenas hoje: criar leva milissegundos.
create index if not exists links_instalacao_cliente_id_idx on links_instalacao (cliente_id);
create index if not exists entregas_kit_licenca_id_idx on entregas_kit (licenca_id);
create index if not exists pagamentos_licenca_id_idx on pagamentos (licenca_id);
create index if not exists ocorrencias_admin_cliente_id_idx on ocorrencias_admin (cliente_id);
create index if not exists contas_gateway_cliente_id_idx on contas_gateway (cliente_id);
create index if not exists sessoes_checkout_conta_gateway_id_idx on sessoes_checkout (conta_gateway_id);
create index if not exists provisionamentos_licenca_id_idx on provisionamentos (licenca_id);
create index if not exists representante_negocios_contato_id_idx on representante_negocios (contato_id);
create index if not exists representante_atividades_representante_id_idx on representante_atividades (representante_id);
create index if not exists conversas_marcadas_contato_id_idx on conversas_marcadas (contato_id);
create index if not exists conversas_marcadas_negocio_id_idx on conversas_marcadas (negocio_id);
