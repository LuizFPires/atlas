-- Modelos de mensagem do representante (Luiz, 13/12/2026, 14h22): títulos e textos que ele reusa no WhatsApp e no e-mail.
-- Só o servidor lê e escreve (a tabela já tem RLS ligada e nenhuma política para anon/authenticated).
alter table public.representantes add column if not exists modelos jsonb;
