-- =============================================================================
-- CRM FEMIK × Zoho Calendar — parte 2: sincronização automática a cada 5 minutos
-- Rode DEPOIS de publicar a Edge Function "zoho-calendar" e de criar o secret
-- CRON_SECRET nela. Antes de rodar, troque COLE_AQUI_O_CRON_SECRET pelo MESMO
-- valor que pôs no secret CRON_SECRET (fica guardado cifrado no Vault do banco).
-- Pode rodar de novo: apaga e recria o agendamento e os segredos.
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- segredos no Vault (cifrados): endereço da função e a senha do cron
delete from vault.secrets where name in ('zoho_fn_url', 'zoho_cron_secret');
select vault.create_secret('https://vtsadzpnrueugqrvdpux.supabase.co/functions/v1/zoho-calendar', 'zoho_fn_url');
select vault.create_secret('COLE_AQUI_O_CRON_SECRET', 'zoho_cron_secret');

-- agendamento: a cada 5 minutos chama a função com a ação "sync"
select cron.unschedule(jobid) from cron.job where jobname = 'zoho-calendar-sync';
select cron.schedule(
  'zoho-calendar-sync',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'zoho_fn_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'zoho_cron_secret')
    ),
    body := '{"action":"sync","source":"cron"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);

-- Para conferir depois: select * from cron.job_run_details order by start_time desc limit 10;
-- Respostas da função:   select id, status_code, content from net._http_response order by id desc limit 10;
