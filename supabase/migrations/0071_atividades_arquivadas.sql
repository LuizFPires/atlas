-- Anotações arquivadas (Luiz, 13/12/2026, 17h12): a anotação resolvida sai da lista e fica em "Arquivadas", e pode voltar.
-- Só o servidor lê e escreve (a tabela já tem RLS ligada e nenhuma política para anon/authenticated).
alter table public.representante_atividades add column if not exists arquivada_em timestamptz;
