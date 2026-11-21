// Outils du scraper des tournois FFE, qui lisent les secrets dans .env.local (jamais committé).
//
//   npm run tournois:test   → lance l'Edge Function maintenant et affiche son bilan (~2 min)
//   npm run tournois:cron   → affiche supabase/tournois_ffe_cron.sql rempli, à coller dans le SQL Editor
//
// Ainsi la clé n'est jamais tapée dans une commande ni écrite dans un fichier versionné.

import { readFileSync } from 'node:fs'

const { SUPABASE_PROJECT_REF: reference, CLE_SCRAPER: cle } = process.env

if (!reference || !cle) {
  console.error('SUPABASE_PROJECT_REF et CLE_SCRAPER doivent être remplis dans .env.local (modèle : .env.example).')
  process.exit(1)
}

const action = process.argv[2]

if (action === 'test') {
  console.log('Appel de la fonction scraper-tournois-ffe (environ 2 minutes, le site FFE est lent)…')
  const reponse = await fetch(`https://${reference}.supabase.co/functions/v1/scraper-tournois-ffe`, {
    method: 'POST',
    headers: { 'x-cle-scraper': cle },
    signal: AbortSignal.timeout(160_000),
  })
  const texte = await reponse.text()
  console.log(`HTTP ${reponse.status}`)
  try {
    console.log(JSON.stringify(JSON.parse(texte), null, 2))
  } catch {
    console.log(texte)
  }
  process.exit(reponse.ok ? 0 : 1)
} else if (action === 'cron') {
  const modele = readFileSync(new URL('../supabase/tournois_ffe_cron.sql', import.meta.url), 'utf8')
  // Le SQL affiché contient la clé : le coller dans Supabase, ne pas l'enregistrer dans un fichier.
  console.log(modele.replaceAll('<REFERENCE_PROJET>', reference).replaceAll('<CLE_SCRAPER>', cle))
} else {
  console.error('Usage : node --env-file=.env.local scripts/tournois-ffe.js test|cron')
  process.exit(1)
}
