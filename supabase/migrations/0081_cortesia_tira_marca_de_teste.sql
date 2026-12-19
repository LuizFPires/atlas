-- Luiz, 19/12/2026: o fluxo do teste grátis (degustação no computador) vale SÓ para quem chegou pelo teste grátis do site
-- (licencas.origem = 'degustacao', gravada só por criar_degustacao). A cortesia que o gestor libera no painel é a do Atlas inteiro.
-- Furo: liberar cortesia para quem estava no teste grátis mantinha origem = 'degustacao' (plano Start, trava de 1 teste por
-- computador e, agora, o teste limitado). A cortesia do gestor passa a tirar a marca de teste.
create or replace function criar_cortesia(p_email text, p_nome text, p_validade timestamptz, p_agora timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cli uuid; lic licencas%rowtype; res text;
begin
  perform pg_advisory_xact_lock(hashtextextended('cliente:' || lower(trim(p_email)), 0));
  select id into cli from clientes where email_compra = p_email;
  if cli is null then
    insert into clientes (email_compra, nome_tratamento) values (p_email, p_nome) returning id into cli;
  end if;
  select * into lic from licencas where cliente_id = cli order by criada_em limit 1;
  if not found then
    insert into licencas (cliente_id, status, plano_valor, tipo, validade_em, comprada_em, avisos_atraso)
    values (cli, 'ativa', 0, 'cortesia', p_validade, null, 0) returning * into lic;
    res := 'criada';
  elsif lic.tipo = 'cortesia' then
    update licencas set status = 'ativa', validade_em = p_validade, origem = null where id = lic.id returning * into lic;
    res := 'atualizada';
  else
    res := 'ja_tem_paga';
  end if;
  return jsonb_build_object('resultado', res, 'licenca', jsonb_build_object(
    'id', lic.id, 'cliente_id', lic.cliente_id, 'status', lic.status, 'pausa_prevista_em', lic.pausa_prevista_em,
    'troca_liberada_em', lic.troca_liberada_em, 'comprada_em', lic.comprada_em, 'avisos_atraso', lic.avisos_atraso,
    'conta_gateway_id', lic.conta_gateway_id, 'gateway_cliente_ref', lic.gateway_cliente_ref,
    'gateway_assinatura_ref', lic.gateway_assinatura_ref, 'mensalidade_encerra_em', lic.mensalidade_encerra_em,
    'tipo', lic.tipo, 'validade_em', lic.validade_em));
end $$;
