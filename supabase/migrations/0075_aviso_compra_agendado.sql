-- Luiz (15/12/2026 15h28): pagou o Pix no site, fez o cadastro em 44 segundos e mesmo assim recebeu "Pagamento confirmado: falta
-- um passo". O aviso passa a ser agendado na sessão da compra e só sai 15 minutos depois, para quem ainda não fez o cadastro.
alter table sessoes_checkout
  add column if not exists aviso_link text check (aviso_link is null or char_length(aviso_link) <= 600),
  add column if not exists aviso_apos timestamptz,
  add column if not exists avisado_em timestamptz;
create index if not exists sessoes_checkout_aviso_pendente on sessoes_checkout (aviso_apos) where aviso_apos is not null and avisado_em is null;

-- A cada 5 minutos o banco chama a rota aberta /compra/lembrar, que só manda o que venceu (uma vez por sessão) e se limita a
-- uma volta por minuto no total. Sem segredo.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.unschedule('atlas-compra-lembrar') where exists (select 1 from cron.job where jobname = 'atlas-compra-lembrar');
select cron.schedule('atlas-compra-lembrar', '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://jwnrzcyudurdrxhjfdua.supabase.co/functions/v1/api/compra/lembrar',
       body := '{}'::jsonb,
       headers := '{"Content-Type": "application/json"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$);
