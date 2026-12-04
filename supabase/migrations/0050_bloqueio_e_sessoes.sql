-- 0050 — Contra pirataria (Luiz, 04/12/2026): bloqueio de licença pelo admin e sessões abertas por computador.
--
-- 1. licencas.bloqueada_em / bloqueio_motivo: o botão "Bloquear esta licença" do painel do admin (e "Desbloquear").
--    Bloqueada = o Atlas daquele cliente nega (como licença não reconhecida) até o Luiz desbloquear. Não mexe em cobrança.
-- 2. radar_sessoes: cada vez que o Atlas abre, ele sorteia um número de sessão (só na memória). O servidor guarda as sessões
--    vistas por licença e computador. Uma sessão ANTIGA que continua aparecendo depois de uma mais nova ter nascido = a mesma
--    licença aberta em dois lugares ao mesmo tempo (cópia do computador). Nunca IP; só o id curto do computador e da sessão.
-- 3. radar_eventos aceita o tipo novo 'duas_sessoes' (o Radar continua SÓ AVISANDO; quem bloqueia é o Luiz, no botão).
--
-- Pode rodar duas vezes sem erro.

alter table licencas add column if not exists bloqueada_em timestamptz;
alter table licencas add column if not exists bloqueio_motivo text;
alter table licencas drop constraint if exists licencas_bloqueio_motivo_check;
alter table licencas add constraint licencas_bloqueio_motivo_check check (bloqueio_motivo is null or char_length(bloqueio_motivo) <= 300);

create table if not exists radar_sessoes (
  licenca_id uuid not null references licencas(id) on delete cascade,
  dispositivo text not null check (dispositivo ~ '^[0-9a-f]{8}$'),
  sessao text not null check (sessao ~ '^[0-9a-f]{16}$'),
  primeira_em timestamptz not null default now(),
  vista_em timestamptz not null default now(),
  primary key (licenca_id, dispositivo, sessao)
);
create index if not exists radar_sessoes_vista_idx on radar_sessoes (vista_em);
alter table radar_sessoes enable row level security;
revoke all on radar_sessoes from public, anon, authenticated;
grant select, insert, update, delete on radar_sessoes to service_role;

alter table radar_eventos drop constraint if exists radar_eventos_tipo_check;
alter table radar_eventos add constraint radar_eventos_tipo_check check (tipo in ('instancia_recusada', 'acesso', 'duas_sessoes'));
