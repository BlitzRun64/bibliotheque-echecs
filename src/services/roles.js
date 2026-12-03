// Rôles du club, demandes d'adhésion et droits des onglets (voir supabase/roles_droits.sql).
// Les fonctions SQL appelées ici vérifient elles-mêmes qui a le droit de faire quoi.
import { supabase } from '../supabaseClient'

/** Statut de la personne connectée : admin, president, membre, connecte ou visiteur. */
export function chargerMonRole() {
  return supabase.rpc('mon_role')
}

/** Lignes { onglet, role, niveau } de la table droits_onglets. */
export function chargerDroits() {
  return supabase.from('droits_onglets').select('onglet, role, niveau')
}

/** Enregistre le niveau d'un statut sur un onglet (réservé à l'admin). */
export function enregistrerDroits(lignes) {
  return supabase.from('droits_onglets').upsert(lignes, { onConflict: 'onglet,role' })
}

// ----- Comptes et statuts (admin et présidents) -----

/** Tous les comptes : { id, nom, role }. */
export function listerComptes() {
  return supabase.rpc('liste_comptes')
}

/** @param {string} utilisateurId @param {'admin' | 'president' | 'membre' | 'connecte'} role */
export function definirRole(utilisateurId, role) {
  return supabase.rpc('definir_role', { p_utilisateur: utilisateurId, p_role: role })
}

// ----- Demandes d'adhésion -----

/** Envoie la demande de la personne connectée (une seule par compte). */
export function demanderAdhesion() {
  return supabase.rpc('demander_adhesion')
}

/** État de sa propre demande : null, 'en_attente', 'acceptee' ou 'refusee'. */
export function chargerMaDemandeAdhesion() {
  return supabase.rpc('ma_demande_adhesion')
}

/** Toutes les demandes (en attente d'abord) : { id, utilisateur_id, nom, statut, created_at, traitee_le }. */
export function listerDemandesAdhesion() {
  return supabase.rpc('liste_demandes_adhesion')
}

/** @param {number} demandeId @param {boolean} accepter */
export function traiterAdhesion(demandeId, accepter) {
  return supabase.rpc('traiter_adhesion', { p_demande: demandeId, p_accepter: accepter })
}

/** Message d'erreur lisible (les fonctions SQL renvoient déjà des phrases en français). */
export function messageErreur(error) {
  if (!error) return ''
  if (error.code === 'PGRST202' || error.code === '42P01' || error.code === 'PGRST205') {
    return 'Fonction indisponible : exécutez supabase/roles_droits.sql dans Supabase.'
  }
  return error.message
}
