// Préférences de chaque compte (page /preferences), enregistrées sur cet appareil (localStorage).
// Toutes les préférences des comptes utilisés sur l'appareil tiennent sous une seule clé :
// { [id du compte]: { vue: 'normale' | 'edition', … } }.

export const CLE_PREFERENCES = 'bibliochess.preferences'

/**
 * Vues proposées dans l'onglet « Affichage ». La vue ne change pas les droits : elle masque ou
 * affiche seulement les boutons d'ajout, de modification et de suppression (voir `modifiable`
 * dans ProfilProvider).
 */
export const VUES = [
  {
    id: 'normale',
    libelle: 'Normale',
    aide:
      "Les boutons d'ajout, de modification et de suppression sont masqués dans Tournois, Ressources et Événements. " +
      'Tes droits ne changent pas : les pages de gestion (Administrer, Membres…) restent accessibles, ' +
      'et tu repasses en vue Modification quand tu veux.',
  },
  {
    id: 'edition',
    libelle: 'Modification',
    aide: "Les boutons d'ajout, de modification et de suppression sont affichés partout où ton statut le permet.",
  },
]

// « edition » par défaut : rien ne change pour un compte tant qu'il n'a pas choisi la vue normale.
export const PREFERENCES_PAR_DEFAUT = { vue: 'edition' }

/** @returns {Record<string, Record<string, string>>} préférences de tous les comptes de l'appareil */
export function lirePreferences() {
  try {
    const valeur = JSON.parse(localStorage.getItem(CLE_PREFERENCES))
    return valeur && typeof valeur === 'object' ? valeur : {}
  } catch {
    return {}
  }
}

export function ecrirePreferences(preferences) {
  try {
    localStorage.setItem(CLE_PREFERENCES, JSON.stringify(preferences))
  } catch (erreur) {
    // Stockage plein ou bloqué (navigation privée) : le réglage vaut jusqu'au rechargement de la page.
    console.warn('Préférences non enregistrées sur cet appareil :', erreur)
  }
}
