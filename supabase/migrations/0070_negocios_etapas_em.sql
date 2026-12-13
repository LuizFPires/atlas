-- Análises do representante (Luiz, 13/12/2026, 14h24): o funil precisa saber até onde cada cartão chegou e quando.
-- etapas_em guarda a primeira chegada em cada coluna ({"novo": "2026-12-01T12:00:00Z", ...}). Só o servidor lê e escreve
-- (a tabela já tem RLS ligada e nenhuma política para anon/authenticated).
alter table public.representante_negocios add column if not exists etapas_em jsonb not null default '{}'::jsonb;

-- Cartões que já existiam: sem histórico, contam como tendo passado pelas colunas até a atual, na data em que foram criados.
-- Perdido: só "novo" e "perdido" (não dá para saber até onde foi).
update public.representante_negocios n
set etapas_em = (
  select coalesce(jsonb_object_agg(e.etapa, to_jsonb(n.criado_em)), '{}'::jsonb)
  from unnest(array['novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao', 'ganho']) with ordinality as e(etapa, ordem)
  where n.etapa <> 'perdido'
    and e.ordem <= array_position(array['novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao', 'ganho'], n.etapa)
) || case when n.etapa = 'perdido' then jsonb_build_object('novo', n.criado_em, 'perdido', n.criado_em) else '{}'::jsonb end
where n.etapas_em = '{}'::jsonb;
