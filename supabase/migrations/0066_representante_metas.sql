-- Metas do mês do representante (Luiz, 13/12/2026): receita, clientes novos e reuniões. Só o servidor lê e grava
-- (service_role); a tabela já tem RLS ligado e nenhuma política para o público.
alter table public.representantes add column if not exists metas jsonb;
