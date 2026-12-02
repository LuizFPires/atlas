-- Atlas · permissões do servidor nas tabelas novas (Luiz, 02/12/2026: Travas e Consumo do admin davam "O servidor do Atlas
-- teve um problema"). As migrations 0042, 0043, 0045 e 0046 tiraram o acesso de anon/authenticated mas esqueceram de dar o
-- acesso ao service_role (o papel das funções do servidor). Aplicadas pela API de gestão, as tabelas não herdam essa permissão:
-- o servidor não conseguia ler nem gravar. Pode rodar de novo sem estrago.
grant select, insert, update, delete on apps_prontos to service_role;
grant select, insert, update, delete on obras_publicadas to service_role;
grant select, insert, update, delete on travas_obras to service_role;
grant select, insert, update, delete on consumo_obras to service_role;
grant usage, select on sequence travas_obras_id_seq to service_role;
grant usage, select on sequence consumo_obras_id_seq to service_role;
