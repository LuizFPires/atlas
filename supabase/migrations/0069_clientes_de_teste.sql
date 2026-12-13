-- Clientes fictícios de teste (Luiz, 13/12/2026, 14h32): para ver 2 anos de recebimentos no painel de um representante.
-- Marcados com teste = true: aparecem só no painel do representante deles; ficam fora das listas do administrador,
-- dos números, das comissões e dos e-mails. Para apagar todos: delete from pagamentos where teste; delete from licencas
-- where teste; delete from clientes where teste.
alter table public.clientes add column if not exists teste boolean not null default false;
alter table public.licencas add column if not exists teste boolean not null default false;
alter table public.pagamentos add column if not exists teste boolean not null default false;
