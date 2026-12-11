-- Luiz, 11/12/2026: o agendador do GitHub (a cada 5 min) atrasou horas e a obra do cliente ficou parada com o computador
-- desligado. O relógio da conferência da nuvem passa a morar no próprio banco: a cada minuto chama a rota aberta
-- /nuvem/vigiar (que já se limita a uma vez por minuto no total). Sem segredo: a rota não pede chave.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('atlas-nuvem-vigiar') where exists (select 1 from cron.job where jobname = 'atlas-nuvem-vigiar');
select cron.schedule('atlas-nuvem-vigiar', '* * * * *',
  $$ select net.http_post(
       url := 'https://jwnrzcyudurdrxhjfdua.supabase.co/functions/v1/api/nuvem/vigiar',
       body := '{}'::jsonb,
       headers := '{"Content-Type": "application/json"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$);
