-- Atlas · planos (Luiz, 28/11/2026): sem implantação. Start (usar na sua empresa), Team (começar a vender) e Master (o Atlas
-- completo), mensal ou anual (12 meses com 20% de desconto). Quem comprou antes fica no Start mensal.
alter table licencas add column if not exists plano text not null default 'start' check (plano in ('start', 'team', 'master'));
alter table licencas add column if not exists ciclo text not null default 'mensal' check (ciclo in ('mensal', 'anual'));
