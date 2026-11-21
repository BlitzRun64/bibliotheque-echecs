-- Lancement automatique, chaque nuit, de l'Edge Function « scraper-tournois-ffe ».
-- À exécuter APRÈS avoir déployé la fonction et défini son secret CLE_SCRAPER (voir supabase/README.md).
--
-- Ne pas remplir ce fichier à la main : `npm run tournois:cron` affiche ce SQL complété avec les
-- valeurs de .env.local, à coller directement dans le SQL Editor. Ce fichier garde ses chevrons.
--   <REFERENCE_PROJET> : se lit dans l'URL du tableau de bord (https://supabase.com/dashboard/project/<référence>)
--   <CLE_SCRAPER>      : la même valeur que le secret CLE_SCRAPER de la fonction
-- Rejouable : la clé n'est enregistrée qu'une fois, et la tâche du même nom est remplacée.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- La clé est rangée dans le coffre (Vault) plutôt qu'en clair dans la définition de la tâche.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cle_scraper_ffe') then
    perform vault.create_secret('<CLE_SCRAPER>', 'cle_scraper_ffe');
  end if;
end $$;

-- Trois passages chaque nuit, à 4 h, 4 h 20 et 4 h 40 (heure UTC, soit 5 h ou 6 h en France) :
-- le site FFE est lent, chaque passage reprend là où le précédent s'est arrêté.
select cron.schedule(
  'scraper-tournois-ffe',
  '0,20,40 4 * * *',
  $$
  select net.http_post(
    url := 'https://<REFERENCE_PROJET>.supabase.co/functions/v1/scraper-tournois-ffe',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cle-scraper', (select decrypted_secret from vault.decrypted_secrets where name = 'cle_scraper_ffe')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- Vérifications utiles :
--   select * from cron.job;                                                    -- la tâche existe
--   select * from cron.job_run_details order by start_time desc limit 5;       -- ses derniers passages
--   select status_code, content from net._http_response order by created desc limit 5;  -- réponses de la fonction
-- Arrêter l'import automatique :
--   select cron.unschedule('scraper-tournois-ffe');
