-- Atlas · canal de teste (revisão geral, Luiz 02/12/2026). Cada versão nova vai primeiro para as licenças marcadas aqui (o gestor
-- marca no admin); as outras recebem a versão já liberada (promovida depois de algumas horas sem problema). Pode rodar de novo.
alter table licencas add column if not exists canal_teste boolean not null default false;
grant select, update on licencas to service_role;
