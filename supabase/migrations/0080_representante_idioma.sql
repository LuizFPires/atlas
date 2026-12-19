-- M157 (Luiz, 13/12/2026): o painel do representante também em inglês. O cadastro guarda o idioma dos e-mails e do painel
-- e o fuso dos horários (nome IANA, ex.: America/New_York; null = horário de Brasília).
alter table representantes add column if not exists idioma text not null default 'pt';
alter table representantes add column if not exists fuso text;
alter table representantes drop constraint if exists representantes_idioma_check;
alter table representantes add constraint representantes_idioma_check check (idioma in ('pt', 'en'));
alter table representantes drop constraint if exists representantes_fuso_check;
alter table representantes add constraint representantes_fuso_check check (fuso is null or (char_length(fuso) between 3 and 64 and fuso ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$'));
