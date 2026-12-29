-- Luiz, 28/12/2026 (protótipo aprovado): quem tem cortesia é avisado no celular quando faltam 7 dias ou menos.
-- Todo dia às 10h de Brasília o banco chama a rota aberta /cortesia/lembrar, que manda no máximo um aviso por cortesia e se limita a
-- uma volta por hora no total. Sem segredo e sem devolver dado de cliente.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.unschedule('atlas-cortesia-lembrar') where exists (select 1 from cron.job where jobname = 'atlas-cortesia-lembrar');
select cron.schedule('atlas-cortesia-lembrar', '0 13 * * *',
  $$ select net.http_post(
       url := 'https://jwnrzcyudurdrxhjfdua.supabase.co/functions/v1/api/cortesia/lembrar',
       body := '{}'::jsonb,
       headers := '{"Content-Type": "application/json"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$);
