// Utilisateur connecté, son profil (table profils), son statut (admin, président, membre…) et ses
// droits sur chaque onglet. Chargés une seule fois pour tout le site par <ProfilProvider> (App.jsx)
// et tenus à jour lors des connexions / déconnexions.
import { createContext, useContext } from 'react'

export const ContexteProfil = createContext(null)

/**
 * @returns {{
 *   utilisateur: object | null, profil: object | null,
 *   role: import('./droits').Role, estAdmin: boolean, gereMembres: boolean,
 *   peut: (onglet: string, niveau?: 'lecture' | 'ecriture') => boolean,
 *   modifiable: (onglet: string) => boolean,
 *   preferences: { vue: 'normale' | 'edition' },
 *   changerPreference: (cle: string, valeur: string) => void,
 *   droits: Record<string, Record<string, import('./droits').Niveau>>,
 *   chargement: boolean, recharger: () => void, actualisation: number,
 * }}
 */
export function useProfil() {
  const contexte = useContext(ContexteProfil)
  if (!contexte) throw new Error('useProfil doit être utilisé sous <ProfilProvider>.')
  return contexte
}
