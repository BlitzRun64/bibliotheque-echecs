// Statuts des comptes et droits de chaque statut sur chaque onglet.
// Les droits réels sont dans la table Supabase `droits_onglets` (réglée dans l'onglet « Droits ») et
// appliqués par la base elle-même (voir supabase/roles_droits.sql). Les valeurs par défaut ci-dessous
// servent tant que la table n'est pas lue (ou pas encore créée) ; elles sont identiques à celles du SQL.
import { CATEGORIES } from './config/ressources'

/** @typedef {'admin' | 'president' | 'membre' | 'connecte' | 'visiteur'} Role */
/** @typedef {'aucun' | 'lecture' | 'ecriture'} Niveau */

// Du plus fort au plus faible.
export const ROLES = [
  { id: 'admin', libelle: 'Administrateur' },
  { id: 'president', libelle: 'Président du club' },
  { id: 'membre', libelle: 'Membre du club' },
  { id: 'connecte', libelle: 'Connecté' },
  { id: 'visiteur', libelle: 'Visiteur' },
]

// Statuts réglables dans l'onglet « Droits » (l'admin a toujours tous les droits).
export const ROLES_REGLABLES = ROLES.filter((r) => r.id !== 'admin')

/** @param {Role} role */
export function libelleRole(role) {
  return ROLES.find((r) => r.id === role)?.libelle ?? role
}

export const LIBELLES_NIVEAUX = {
  aucun: 'Aucun',
  lecture: 'Lecture',
  ecriture: 'Écriture',
}

const TOUS_NIVEAUX = ['aucun', 'lecture', 'ecriture']
// Pages de gestion : on y a accès complet ou pas du tout (pas de « lecture seule »).
const ACCES = ['aucun', 'ecriture']

/** Identifiant d'onglet d'une catégorie de ressources (une ligne de droits par catégorie). */
export const ongletRessource = (categorieId) => `ressources_${categorieId}`

/**
 * Onglets réglables, dans l'ordre d'affichage du tableau des droits.
 * `niveaux` : niveaux proposés ; `aide` : ce que donne l'écriture.
 */
export const ONGLETS_DROITS = [
  { id: 'bibliotheque', libelle: 'Bibliothèque', niveaux: ['aucun', 'lecture'], aide: 'Voir le catalogue et demander un emprunt' },
  { id: 'tournois', libelle: 'Tournois', niveaux: TOUS_NIVEAUX, aide: 'Écriture : ajouter, modifier, supprimer des tournois' },
  ...CATEGORIES.map((c) => ({
    id: ongletRessource(c.id),
    libelle: `Ressources · ${c.libelle}`,
    niveaux: TOUS_NIVEAUX,
    aide: 'Écriture : fiches et dossiers',
  })),
  { id: 'evenements', libelle: 'Événements', niveaux: TOUS_NIVEAUX, aide: 'Écriture : ajouter, modifier, supprimer des événements' },
  { id: 'administrer', libelle: 'Administrer', niveaux: ACCES, aide: 'Gestion des livres, des prêts et des demandes d’emprunt' },
  { id: 'plan_de_table', libelle: 'Plan de table', niveaux: ACCES, aide: 'Onglet visible et utilisable' },
]

/**
 * Onglets où l'écriture ajoute des boutons d'ajout, de modification et de suppression
 * (masqués en vue « Normale », voir la page Préférences). Les pages de gestion n'en font pas partie.
 */
export const ONGLETS_AVEC_EDITION = ONGLETS_DROITS.filter(
  (o) => o.niveaux.includes('lecture') && o.niveaux.includes('ecriture'),
).map((o) => o.id)

/** Libellé d'un niveau pour un onglet donné (« Accès » pour les pages de gestion). */
export function libelleNiveau(onglet, niveau) {
  if (niveau === 'ecriture' && onglet.niveaux.length === 2 && !onglet.niveaux.includes('lecture')) return 'Accès'
  return LIBELLES_NIVEAUX[niveau]
}

const lecturePourTous = { president: 'ecriture', membre: 'lecture', connecte: 'lecture', visiteur: 'lecture' }

/** @type {Record<string, Record<string, Niveau>>} onglet → statut → niveau */
export const DROITS_PAR_DEFAUT = {
  bibliotheque: { president: 'lecture', membre: 'lecture', connecte: 'lecture', visiteur: 'lecture' },
  tournois: { ...lecturePourTous },
  ressources_youtube: { ...lecturePourTous },
  ressources_sites: { ...lecturePourTous },
  // Les études de l'équipe sont réservées au club.
  ressources_etudes: { president: 'ecriture', membre: 'lecture', connecte: 'aucun', visiteur: 'aucun' },
  ressources_specialites: { ...lecturePourTous },
  evenements: { ...lecturePourTous },
  administrer: { president: 'ecriture', membre: 'aucun', connecte: 'aucun', visiteur: 'aucun' },
  plan_de_table: { president: 'aucun', membre: 'aucun', connecte: 'aucun', visiteur: 'aucun' },
}

/** Applique les lignes de `droits_onglets` par-dessus les valeurs par défaut. */
export function fusionnerDroits(lignes = []) {
  const droits = Object.fromEntries(Object.entries(DROITS_PAR_DEFAUT).map(([onglet, parRole]) => [onglet, { ...parRole }]))
  for (const { onglet, role, niveau } of lignes) {
    if (droits[onglet]) droits[onglet][role] = niveau
  }
  return droits
}

/** Vrai si `niveau` suffit pour `requis` ('lecture' ou 'ecriture'). */
export function niveauSuffit(niveau, requis = 'lecture') {
  if (requis === 'ecriture') return niveau === 'ecriture'
  return niveau === 'lecture' || niveau === 'ecriture'
}

/** Statuts qui gèrent les membres du club (ajout, retrait, demandes d'adhésion). */
export const ROLES_GESTION_MEMBRES = ['admin', 'president']
