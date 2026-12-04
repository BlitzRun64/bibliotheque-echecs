// Onglet « Communication » des Préférences : suggestions et signalements de problèmes envoyés aux
// administrateurs (voir supabase/communication.sql). Les fonctions SQL vérifient elles-mêmes les droits
// et les limites ci-dessous ; les changer ici demande de les changer aussi dans le SQL.
import { supabase } from '../supabaseClient'

export const LONGUEUR_MAX_MESSAGE = 300
export const ENVOIS_PAR_SEMAINE = 2

export const RAISONS = [
  { id: 'suggestion', libelle: 'Suggestion', exemple: 'Une idée pour améliorer le site…' },
  { id: 'probleme', libelle: 'Problème', exemple: 'Sur quelle page, ce qui se passe, sur téléphone ou ordinateur…' },
]

/** @param {'suggestion' | 'probleme'} raison @param {string} message */
export function envoyerMessage(raison, message) {
  return supabase.rpc('envoyer_message_communication', { p_raison: raison, p_message: message })
}

/** { restants, prochain_envoi } : envois encore possibles et, à la limite, date du prochain. */
export function chargerMesEnvois() {
  return supabase.rpc('mes_envois_communication').single()
}

/** Tous les messages (admin) : { id, nom, raison, message, created_at }, les plus récents d'abord. */
export function listerMessages() {
  return supabase.rpc('liste_messages_communication')
}

/** @param {number} id */
export function supprimerMessage(id) {
  return supabase.rpc('supprimer_message_communication', { p_message: id })
}

/** Message d'erreur lisible (les fonctions SQL renvoient déjà des phrases en français). */
export function messageErreurCommunication(error) {
  if (!error) return ''
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code)) {
    return 'Fonction indisponible : exécutez supabase/communication.sql dans Supabase.'
  }
  return error.message
}
