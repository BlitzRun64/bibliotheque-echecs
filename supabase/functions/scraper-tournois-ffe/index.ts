// @ts-nocheck — fichier écrit en JavaScript simple ; l'extension .ts est celle qu'attend Supabase.
//
// Edge Function « scraper-tournois-ffe » : lit le calendrier public des tournois homologués sur
// echecs.asso.fr, département par département, et ajoute les nouveaux tournois à liens_tournois.
// Lancée chaque nuit par pg_cron (supabase/tournois_ffe_cron.sql). Déploiement : supabase/README.md.
//
// Pages lues (publiques, sans compte) :
//   ListeTournois.aspx?Action=TOURNOICOMITE&ComiteRef=29  → tableau : n° FFE, ville, nom, date de début
//   FicheTournoi.aspx?Ref=74309                            → dates exactes et cadence d'un tournoi
// Si la FFE change la mise en page, les sélecteurs ci-dessous seront à revoir : la réponse de la
// fonction signale alors « 0 tournoi lu » pour le département concerné.

import * as cheerio from 'npm:cheerio@1.0.0'
import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE_FFE = 'https://www.echecs.asso.fr/'
// Lecture en http et non https : le serveur FFE n'accepte que d'anciens chiffrements TLS 1.2
// (ECDHE-RSA-AES256-SHA384, AES256-GCM-SHA384…) que Deno, donc Supabase, refuse de négocier :
// en https, la connexion est coupée (« Connection reset by peer »). Les pages sont publiques et
// seulement lues ; les liens enregistrés pour les visiteurs restent en https (SITE_FFE).
const LECTURE_FFE = 'http://www.echecs.asso.fr/'

// À garder synchronisé avec DEPARTEMENTS dans src/pages/Tournois.jsx (id ↔ numéro de comité FFE).
const COMITES = [
  { departement: 'dep1', comite: 14 }, // Calvados
  { departement: 'dep2', comite: 61 }, // Orne
  { departement: 'dep3', comite: 76 }, // Seine-Maritime
  { departement: 'dep4', comite: 27 }, // Eure
  { departement: 'dep5', comite: 50 }, // Manche
  { departement: 'dep6', comite: 53 }, // Mayenne
  { departement: 'dep7', comite: 29 }, // Finistère
]

// Le site FFE met 25 à 35 secondes à répondre à chaque page, et une Edge Function gratuite est coupée
// au bout de 150 secondes. On lit donc les pages par vagues de quelques requêtes simultanées
// (raisonnable pour le site), on enregistre après chaque vague, et on ne lance plus de vague quand le
// budget de temps est entamé. Ce qui reste est repris au passage suivant (plusieurs passages par nuit).
const REQUETES_SIMULTANEES = 4
const BUDGET_MS = 85_000 // au-delà, plus de nouvelle vague (une vague peut durer ~35 s, limite 150 s)
const PAUSE_MS = 500
const MAX_PAGES_PAR_COMITE = 5
// Les tournois FFE terminés depuis plus longtemps que ça sont effacés, pour que la table ne grossisse pas.
const JOURS_AVANT_PURGE = 60

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']

// --- Outils ----------------------------------------------------------------------------------
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

// Minuscules sans accents : « Décembre » → « decembre ».
function normaliser(texte) {return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()}
function iso(annee, mois, jour) {return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`}

export function aujourdhuiISO(date = new Date()) {return iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())}

// --- Filtre : tournois réservés à un public restreint ----------------------------------------
// Jeunes, scolaires, championnats internes de club, compétitions par équipes, féminines, vétérans.
const MOTIFS_RESTRICTIFS = [
  /\bjeunes?\b/,
  /\bu ?\d{1,2}\b/, // U8, U10, U18-U20…
  /\b(poussins?|pupilles?|benjamins?|minimes?|cadets?|juniors?)\b/,
  /\bchampionnats? (des|de|du) (colleges?|ecoles?|lycees?)\b/, // pas « Open de l'école d'échecs »
  /\b(scolaires?|unss|usep)\b/,
  /\binternes?\b/,
  /\bchampionnat du club\b/,
  /\btc\b/, // « Championnat du Finistère TC » : rondes d'une compétition par équipes
  /\b(equipes?|interclubs?|top ?\d+|nationale \d|coupe loubatiere|coupe 2000|coupe de france|coupe jean-claude loubatiere)\b/,
  /\b(feminin|feminine|feminines|dames)\b/,
  /\b(veterans?|seniors? \+|\+ ?50|\+ ?65)\b/,
]

export function estRestrictif(titre) {
  const t = normaliser(titre)
  return MOTIFS_RESTRICTIFS.some((motif) => motif.test(t))
}

// --- Cadence ---------------------------------------------------------------------------------
// Exemples FFE : « 1h30 + [30''] », « 15' + [5''] », « 3' + 2'' », « 1h30 + 30' + [30''] ».
// Durée estimée (règle FIDE, partie de 60 coups) = minutes de base + secondes d'incrément.
//   ≤ 3 min : bullet · ≤ 10 min : blitz · < 60 min : rapide · sinon : lent

function enMinutes(morceau) {
  const h = morceau.match(/(\d+)\s*h\s*(\d+)?/)
  if (h) return Number(h[1]) * 60 + Number(h[2] || 0)
  const s = morceau.match(/(\d+)\s*(''|"|s\b|sec)/)
  if (s) return Number(s[1]) / 60
  const m = morceau.match(/(\d+)\s*('|min|mn|m\b)?/)
  if (m) return Number(m[1])
  return null
}

function estEnSecondes(morceau) {return /\d+\s*(''|"|s\b|sec)/.test(morceau)}

export function classerCadence(texteCadence, titre = '') {
  const texte = (texteCadence || '').replace(/[[\]]/g, '').replace(/[’′]/g, "'").replace(/[″“”]/g, "''")
  const [base, ...suite] = texte.split('+')
  const minutesBase = base ? enMinutes(base) : null

  if (minutesBase !== null && minutesBase > 0) {
    let total = minutesBase
    for (const morceau of suite) {
      const valeur = enMinutes(morceau)
      if (valeur === null) continue
      // Un incrément en secondes compte pour autant de minutes (60 coups) ; un temps ajouté en minutes s'additionne.
      total += estEnSecondes(morceau) ? valeur * 60 : valeur
    }
    if (total <= 3) return 'bullet'
    if (total <= 10) return 'blitz'
    if (total < 60) return 'rapide'
    return 'lent'
  }

  // Cadence illisible : on se rabat sur le nom du tournoi.
  const t = normaliser(titre)
  if (/\bbullet\b/.test(t)) return 'bullet'
  if (/\bblitz\b/.test(t)) return 'blitz'
  if (/\b(rapide|semi-rapide|actif)\b/.test(t)) return 'rapide'
  return 'lent'
}

// --- Page liste ------------------------------------------------------------------------------
// Les lignes sont groupées sous des titres de mois (« décembre 2026 ») ; la cellule de date ne donne
// que le jour (« 27 déc. »). Les tournois vont du plus lointain dans le futur au plus ancien.
export function analyserListe(html) {
  const $ = cheerio.load(html)
  const tournois = []
  let mois = null
  let annee = null

  $('tr').each((_, ligne) => {
    const titreMois = $(ligne).children('td.liste_titre')
    if (titreMois.length) {
      const [nomMois, an] = normaliser(titreMois.text()).split(' ')
      const index = MOIS.indexOf(nomMois)
      mois = index >= 0 ? index + 1 : null
      annee = Number(an) || null
      return
    }

    const classe = $(ligne).attr('class') || ''
    if (!/liste_(fonce|clair)/.test(classe)) return

    const cellules = $(ligne).children('td')
    const lien = $(cellules[3]).find('a')
    const ref = Number($(cellules[0]).text().trim())
    const jour = Number($(cellules[4]).text().trim().split(' ')[0])
    if (!ref || !lien.length || !mois || !annee || !jour) return

    tournois.push({
      ref,
      ville: $(cellules[1]).text().trim(),
      titre: lien.text().trim(),
      date_debut: iso(annee, mois, jour),
    })
  })

  return tournois
}

// Champs cachés ASP.NET nécessaires pour demander la page suivante (postback).
function champsFormulaire(html) {
  const $ = cheerio.load(html)
  const champs = {}
  $('input[type=hidden]').each((_, input) => {
    const nom = $(input).attr('name')
    if (nom) champs[nom] = $(input).attr('value') ?? ''
  })
  return champs
}

function nombrePages(html) {
  const $ = cheerio.load(html)
  let max = 1
  $('a[href*="PagerHeader"]').each((_, a) => {
    const n = Number($(a).text().trim())
    if (n > max) max = n
  })
  return max
}

// --- Page fiche ------------------------------------------------------------------------------
// « dimanche 27 décembre 2026 - mardi 29 décembre 2026 » ou « samedi 5 décembre 2026 ».
export function analyserFiche(html) {
  const $ = cheerio.load(html)
  const texteDates = normaliser($('#ctl00_ContentPlaceHolderMain_LabelDates').text())
  const dates = [...texteDates.matchAll(/(\d{1,2})(?:er)? ([a-z]+) (\d{4})/g)]
    .map(([, jour, nomMois, annee]) => {
      const index = MOIS.indexOf(nomMois)
      return index >= 0 ? iso(Number(annee), index + 1, Number(jour)) : null
    })
    .filter(Boolean)

  return {
    titre: $('#ctl00_ContentPlaceHolderMain_LabelNom').text().trim() || null,
    date_debut: dates[0] ?? null,
    date_fin: dates[dates.length - 1] ?? null,
    cadence: $('#ctl00_ContentPlaceHolderMain_LabelCadence').text().trim() || null,
  }
}

// --- Réseau ----------------------------------------------------------------------------------
const ENTETES = {
  'User-Agent': 'Mozilla/5.0 (compatible; BiblioChess-calendrier/1.0; un passage par jour)',
  'Accept-Language': 'fr-FR,fr;q=0.9',
}

async function lirePage(url, options = {}) {
  const reponse = await fetch(url, { ...options, headers: { ...ENTETES, ...(options.headers || {}) } })
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status} sur ${url}`)
  return reponse.text()
}

// Tournois à venir d'un comité : on tourne les pages tant que la dernière ligne lue est encore future.
export async function tournoisAVenir(comite, aujourdhui) {
  const url = `${LECTURE_FFE}ListeTournois.aspx?Action=TOURNOICOMITE&ComiteRef=${comite}`
  let html = await lirePage(url)
  const pages = Math.min(nombrePages(html), MAX_PAGES_PAR_COMITE)
  const tous = analyserListe(html)

  for (let page = 2; page <= pages; page++) {
    const derniere = tous[tous.length - 1]
    if (!derniere || derniere.date_debut < aujourdhui) break
    await pause(PAUSE_MS)
    const corps = new URLSearchParams({
      ...champsFormulaire(html),
      __EVENTTARGET: 'ctl00$ContentPlaceHolderMain$PagerHeader',
      __EVENTARGUMENT: String(page),
    })
    html = await lirePage(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: corps.toString(),
    })
    tous.push(...analyserListe(html))
  }

  return { lus: tous.length, aVenir: tous.filter((t) => t.date_debut >= aujourdhui) }
}

export async function lireFiche(ref) {
  return analyserFiche(await lirePage(`${LECTURE_FFE}FicheTournoi.aspx?Ref=${ref}`))
}

// Traite les éléments par vagues de REQUETES_SIMULTANEES ; une erreur n'arrête pas les autres.
// `continuer()` est consulté avant chaque vague (budget de temps).
async function parVagues(elements, traiter, continuer = () => true) {
  const resultats = []
  for (let i = 0; i < elements.length; i += REQUETES_SIMULTANEES) {
    if (!continuer()) break
    const vague = elements.slice(i, i + REQUETES_SIMULTANEES)
    const issues = await Promise.allSettled(vague.map(traiter))
    issues.forEach((issue, j) => resultats.push({ element: vague[j], ...issue }))
  }
  return resultats
}

// --- Point d'entrée --------------------------------------------------------------------------
export async function importer(supabase) {
  const debut = Date.now()
  const resteDuTemps = () => Date.now() - debut < BUDGET_MS
  const aujourdhui = aujourdhuiISO()
  const bilan = { ajoutes: 0, restrictifs: 0, dejaConnus: 0, reportes: 0, purges: 0, erreurs: [], comites: [] }

  // Numéros déjà en base, masqués compris : on ne les relit pas et on ne les réimporte pas.
  const { data: existants, error: erreurLecture } = await supabase
    .from('liens_tournois')
    .select('ref_ffe')
    .not('ref_ffe', 'is', null)
  if (erreurLecture) throw new Error(`Lecture de liens_tournois : ${erreurLecture.message}`)
  const connus = new Set(existants.map((l) => l.ref_ffe))

  // 1. Listes des comités.
  const candidats = []
  const listes = await parVagues(COMITES, ({ comite }) => tournoisAVenir(comite, aujourdhui))
  for (const { element, status, value, reason } of listes) {
    const etat = { departement: element.departement, comite: element.comite, lus: 0, ajoutes: 0, erreur: null }
    bilan.comites.push(etat)
    if (status === 'rejected') { etat.erreur = reason?.message ?? String(reason); continue }
    etat.lus = value.lus
    if (value.lus === 0) etat.erreur = '0 tournoi lu : la mise en page FFE a peut-être changé'
    for (const tournoi of value.aVenir) {
      if (connus.has(tournoi.ref)) bilan.dejaConnus++
      else if (estRestrictif(tournoi.titre)) bilan.restrictifs++
      else candidats.push({ ...tournoi, departement: element.departement })
    }
  }

  // 2. Fiches des nouveaux tournois (dates exactes, cadence), enregistrées vague par vague pour
  //    que rien ne soit perdu si la fonction est coupée.
  let traites = 0
  for (let i = 0; i < candidats.length && resteDuTemps(); i += REQUETES_SIMULTANEES) {
    const vague = candidats.slice(i, i + REQUETES_SIMULTANEES)
    traites += vague.length
    const fiches = await parVagues(vague, (t) => lireFiche(t.ref))

    const nouveaux = []
    for (const { element: tournoi, status, value: fiche, reason } of fiches) {
      if (status === 'rejected') { bilan.erreurs.push(`Fiche ${tournoi.ref} : ${reason?.message ?? reason}`); continue }
      const titre = fiche.titre || tournoi.titre
      if (estRestrictif(titre)) { bilan.restrictifs++; continue }
      const date_debut = fiche.date_debut || tournoi.date_debut
      const date_fin = fiche.date_fin && fiche.date_fin >= date_debut ? fiche.date_fin : date_debut
      nouveaux.push({
        departement: tournoi.departement,
        titre,
        url: `${SITE_FFE}FicheTournoi.aspx?Ref=${tournoi.ref}`,
        date_debut,
        date_fin,
        cadence: classerCadence(fiche.cadence, titre),
        source: 'ffe',
        ref_ffe: tournoi.ref,
      })
    }

    if (nouveaux.length) {
      const { error } = await supabase
        .from('liens_tournois')
        .upsert(nouveaux, { onConflict: 'ref_ffe', ignoreDuplicates: true })
      if (error) { bilan.erreurs.push(`Enregistrement : ${error.message}`); continue }
      for (const n of nouveaux) {
        const etat = bilan.comites.find((c) => c.departement === n.departement)
        if (etat) etat.ajoutes++
      }
      bilan.ajoutes += nouveaux.length
    }
  }
  bilan.reportes = candidats.length - traites

  // 3. Ménage : tournois FFE terminés depuis longtemps (jamais les liens saisis à la main).
  const limite = new Date(Date.now() - JOURS_AVANT_PURGE * 86400000)
  const { data: purges, error: erreurPurge } = await supabase
    .from('liens_tournois')
    .delete()
    .eq('source', 'ffe')
    .lt('date_fin', aujourdhuiISO(limite))
    .select('id')
  if (erreurPurge) bilan.erreurs.push(`Ménage : ${erreurPurge.message}`)
  else bilan.purges = purges.length

  bilan.dureeSecondes = Math.round((Date.now() - debut) / 1000)
  return bilan
}

if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve(async (requete) => {
    // Seul pg_cron (ou un administrateur qui connaît la clé) peut lancer l'import.
    const cle = Deno.env.get('CLE_SCRAPER')
    if (!cle || requete.headers.get('x-cle-scraper') !== cle) {
      return new Response(JSON.stringify({ erreur: 'Clé absente ou invalide' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    try {
      const bilan = await importer()
      return new Response(JSON.stringify(bilan, null, 2), { headers: { 'Content-Type': 'application/json' } })
    } catch (e) {
      return new Response(JSON.stringify({ erreur: e.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }
  })
}
