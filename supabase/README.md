# Migrations SQL Supabase

Tout le SQL du projet vit ici, versionné. Chaque fichier s'exécute **à la main, une fois, dans l'ordre**,
dans le tableau de bord Supabase : *SQL Editor → New query → coller le fichier → Run*.
Les scripts sont rejouables sans erreur (`if not exists`, `drop policy if exists`, `on conflict`).

| Ordre | Fichier | Contenu | État |
|-------|---------|---------|------|
| 1 | `evenements.sql` | Table `evenements` (onglet Événements, comptes à rebours) | déjà exécuté |
| 2 | `ressources.sql` | Enum `categorie_ressource`, table `ressources`, bucket Storage `ressources`, reprise des 3 études Lichess | **à exécuter** |
| 3 | `dossiers_ressources.sql` | Table `dossiers_ressources`, colonne `ressources.dossier_id` (dossiers et ordre par glisser-déposer) | **à exécuter** |
| 4 | `liens_tournois_dates.sql` | Colonnes `date_debut`, `date_fin`, `cadence` de `liens_tournois` (frise « Parcours temporel »), droit de modification admin | **à exécuter** |
| 5 | `tournois_ffe.sql` | Colonnes `source`, `ref_ffe`, `masque` de `liens_tournois` (tournois importés de la FFE) | **à exécuter** |
| 6 | `tournois_ffe_cron.sql` | Lancement nocturne de l'Edge Function `scraper-tournois-ffe` (pg_cron) — **après** son déploiement, voir plus bas | **à exécuter** |

## Import automatique des tournois FFE

L'Edge Function `functions/scraper-tournois-ffe/index.ts` lit chaque nuit (trois passages, car le site FFE met ~30 s par page) le calendrier public de
echecs.asso.fr pour les départements de la page Tournois, garde les tournois blitz, rapides et lents
ouverts à tous (sont écartés les tournois jeunes, scolaires, internes de club, par équipes, féminins
et vétérans) et les ajoute à `liens_tournois` avec le badge « FFE ». Elle ne touche jamais aux liens
saisis à la main. Une suppression par un administrateur masque le tournoi au lieu de l'effacer, pour
qu'il ne revienne pas la nuit suivante. Les tournois FFE terminés depuis plus de 60 jours sont effacés.

Mise en place, une seule fois :

1. Exécuter `tournois_ffe.sql`.
2. Choisir une clé secrète (une longue suite de caractères au hasard) et la mettre dans `.env.local`
   (`CLE_SCRAPER=…`, avec `SUPABASE_PROJECT_REF=…`) : c'est elle qui empêche n'importe qui de
   déclencher l'import. `.env.local` est le seul endroit où elle est écrite dans le projet.
3. *Edge Functions → Secrets* : ajouter `CLE_SCRAPER` = la même clé.
4. *Edge Functions → Deploy a new function → Via Editor* : nommer la fonction `scraper-tournois-ffe`,
   coller le contenu de `functions/scraper-tournois-ffe/index.ts`, déployer. Puis, dans les réglages
   de la fonction, **désactiver « Enforce JWT verification »** : la fonction vérifie elle-même la clé.
   (Avec la CLI : `npx supabase functions deploy scraper-tournois-ffe --no-verify-jwt`.)
5. Tester : `npm run tournois:test` (lit la clé dans `.env.local`, ~2 min). La réponse donne le bilan
   par département (`lus`, `ajoutes`, `erreur`).
6. `npm run tournois:cron` affiche `tournois_ffe_cron.sql` rempli avec les valeurs de `.env.local` :
   le coller dans le SQL Editor et l'exécuter. Ne jamais enregistrer ce SQL rempli dans un fichier :
   `tournois_ffe_cron.sql` garde ses chevrons `<…>`.

Changer de clé : la modifier dans `.env.local` et dans *Edge Functions → Secrets*, puis dans le Vault
(`select vault.update_secret(id, '<nouvelle clé>') from vault.secrets where name = 'cle_scraper_ffe';`).

Ajouter un département : l'ajouter à `DEPARTEMENTS` dans `src/pages/Tournois.jsx` **et** à `COMITES`
dans la fonction, puis redéployer la fonction.

## Vérifier après `ressources.sql`

- *Table Editor → ressources* : 3 lignes (études 2025, 2026, 2027).
- *Storage → ressources* : bucket public, 2 Mo maximum, types `image/png`, `image/jpeg`, `image/webp`.
- *Authentication → Policies* : lecture publique, écriture (insert / update / delete) réservée aux administrateurs,
  sur la table `ressources` et sur `storage.objects` pour ce bucket.

## Règles communes à toutes les tables

- RLS activée : lecture publique, écriture réservée aux comptes dont `profils.est_admin` est vrai.
- Toujours accorder les droits de base, sinon Supabase répond « permission denied for table … » :
  `grant select … to anon, authenticated`, `grant insert, update, delete … to authenticated`
  et `grant usage, select on sequence … to authenticated`.
  Une table lue ou écrite par une Edge Function demande aussi `grant … to service_role` :
  ce rôle ignore la RLS, mais pas les droits de base.
- Aucune clé `service_role` côté client : l'application n'utilise que `VITE_SUPABASE_ANON_KEY`
  (voir `src/supabaseClient.js`). La clé `service_role` reste dans le tableau de bord Supabase.
- Toutes les valeurs confidentielles du projet sont dans `.env.local`, et seulement là : ce fichier
  n'est jamais committé (`.gitignore`) ; `.env.example` en est le modèle versionné, sans valeurs.
  Les variables `VITE_` sont intégrées au site publié : n'y mettre que des valeurs publiques.

## Types issus du schéma (référence)

Le projet est en JavaScript : les objets manipulés sont documentés en JSDoc dans `src/types/ressources.js`.
Pour obtenir un fichier de types complet généré depuis la base (autocomplétion dans l'éditeur) :

```bash
npx supabase login
npx supabase link --project-ref <référence du projet>   # une seule fois
npm run types:supabase                                    # écrit src/types/supabase.d.ts
```

La référence du projet se lit dans l'URL du tableau de bord (`https://supabase.com/dashboard/project/<référence>`).
