-- Tournois importés automatiquement depuis le site FFE (Edge Function « scraper-tournois-ffe »).
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run. Rejouable sans erreur.
-- Prérequis : liens_tournois_dates.sql déjà exécuté.

-- D'où vient le lien : saisi à la main par un administrateur, ou importé de la FFE.
alter table public.liens_tournois add column if not exists source text not null default 'manuel';
alter table public.liens_tournois drop constraint if exists liens_tournois_source_valide;
alter table public.liens_tournois add constraint liens_tournois_source_valide
  check (source in ('manuel', 'ffe'));

-- Numéro du tournoi sur echecs.asso.fr (FicheTournoi.aspx?Ref=…) : empêche les doublons.
-- Un index unique accepte plusieurs NULL, donc les liens manuels ne sont pas concernés.
alter table public.liens_tournois add column if not exists ref_ffe integer;
create unique index if not exists liens_tournois_ref_ffe_unique on public.liens_tournois (ref_ffe);

-- Un tournoi FFE « supprimé » par un administrateur est seulement masqué : s'il était effacé,
-- le passage suivant du scraping le réimporterait.
alter table public.liens_tournois add column if not exists masque boolean not null default false;

-- Droits de l'Edge Function. Elle se connecte avec le rôle service_role : celui-ci ignore la RLS,
-- mais il lui faut quand même les droits de base sur la table, sinon Supabase répond
-- « permission denied for table liens_tournois ». (Rien ne change pour anon ni pour authenticated.)
grant select, insert, update, delete on public.liens_tournois to service_role;
grant usage, select on all sequences in schema public to service_role;
