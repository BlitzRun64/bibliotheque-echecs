// Charge une fois pour tout le site l'utilisateur connecté, son profil, son statut et les droits des
// onglets, puis les partage avec useProfil(). Recharge à chaque changement de compte (connexion,
// déconnexion) et sur demande (recharger(), par exemple après avoir modifié les droits).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../supabaseClient'
import { ContexteProfil } from '../useProfil'
import { DROITS_PAR_DEFAUT, ROLES_GESTION_MEMBRES, fusionnerDroits, niveauSuffit } from '../droits'
import { chargerDroits, chargerMonRole } from '../services/roles'
import { CLE_PREFERENCES, PREFERENCES_PAR_DEFAUT, ecrirePreferences, lirePreferences } from '../preferences'

const ETAT_INITIAL = {
  utilisateur: null,
  profil: null,
  role: 'visiteur',
  droits: DROITS_PAR_DEFAUT,
  chargement: true,
}

export default function ProfilProvider({ children }) {
  const [etat, setEtat] = useState(ETAT_INITIAL)
  const [version, setVersion] = useState(0)
  // Compte actuellement chargé (undefined tant que le premier chargement n'est pas fini).
  const idUtilisateur = useRef(undefined)

  useEffect(() => {
    let actif = true

    async function charger() {
      const { data: { user } } = await supabase.auth.getUser()
      const [reponseProfil, reponseRole, reponseDroits] = await Promise.all([
        user ? supabase.from('profils').select('*').eq('id', user.id).single() : { data: null },
        user ? chargerMonRole() : { data: 'visiteur' },
        chargerDroits(),
      ])
      if (!actif) return

      const profil = reponseProfil.data ?? null
      // Repli tant que supabase/roles_droits.sql n'est pas exécuté : seul profils.est_admin compte.
      const roleDeRepli = profil?.est_admin ? 'admin' : user ? 'connecte' : 'visiteur'
      const role = !reponseRole.error && reponseRole.data ? reponseRole.data : roleDeRepli
      if (reponseDroits.error) {
        console.warn('Droits des onglets non chargés, valeurs par défaut utilisées :', reponseDroits.error.message)
      }

      idUtilisateur.current = user?.id ?? null
      setEtat({
        utilisateur: user ?? null,
        profil,
        role,
        droits: fusionnerDroits(reponseDroits.data ?? []),
        chargement: false,
      })
    }

    charger()
    return () => {
      actif = false
    }
  }, [version])

  useEffect(() => {
    const { data: abonnement } = supabase.auth.onAuthStateChange((evenement, session) => {
      // La session de départ est déjà lue par le premier chargement ; un simple renouvellement
      // du jeton (même compte) ne change rien.
      if (evenement === 'INITIAL_SESSION') return
      const id = session?.user?.id ?? null
      const autreCompte = id !== idUtilisateur.current
      if (!autreCompte && evenement !== 'USER_UPDATED') return
      if (autreCompte) {
        idUtilisateur.current = id
        // Les pages protégées attendent le nouveau statut au lieu de rediriger trop tôt.
        setEtat((e) => ({ ...e, chargement: true }))
      }
      // Différé d'un tick : appeler Supabase directement dans ce callback peut bloquer le verrou d'authentification.
      setTimeout(() => setVersion((v) => v + 1), 0)
    })
    return () => abonnement.subscription.unsubscribe()
  }, [])

  const recharger = useCallback(() => setVersion((v) => v + 1), [])

  // Préférences de tous les comptes utilisés sur cet appareil (voir src/preferences.js).
  const [preferences, setPreferences] = useState(lirePreferences)
  const idCompte = etat.utilisateur?.id ?? null

  // Un réglage changé dans un autre onglet du navigateur s'applique aussi ici.
  useEffect(() => {
    function synchroniser(evenement) {
      if (evenement.key === CLE_PREFERENCES) setPreferences(lirePreferences())
    }
    window.addEventListener('storage', synchroniser)
    return () => window.removeEventListener('storage', synchroniser)
  }, [])

  const changerPreference = useCallback(
    (cle, valeurPreference) => {
      if (!idCompte) return
      const toutes = lirePreferences()
      const suivantes = { ...toutes, [idCompte]: { ...toutes[idCompte], [cle]: valeurPreference } }
      ecrirePreferences(suivantes)
      setPreferences(suivantes)
    },
    [idCompte],
  )

  const valeur = useMemo(() => {
    const { role, droits } = etat
    const peut = (onglet, niveau = 'lecture') => role === 'admin' || niveauSuffit(droits[onglet]?.[role], niveau)
    const mesPreferences = { ...PREFERENCES_PAR_DEFAUT, ...(idCompte ? preferences[idCompte] : null) }
    return {
      ...etat,
      estAdmin: role === 'admin',
      gereMembres: ROLES_GESTION_MEMBRES.includes(role),
      peut,
      // Boutons d'ajout, de modification et de suppression d'un onglet : droit d'écriture ET vue
      // « Modification » choisie dans les préférences. L'accès aux pages, lui, dépend seulement de `peut`.
      modifiable: (onglet) => mesPreferences.vue === 'edition' && peut(onglet, 'ecriture'),
      preferences: mesPreferences,
      changerPreference,
      // Numéro du dernier rechargement : les listes qui en dépendent se rechargent avec lui.
      actualisation: version,
      recharger,
    }
  }, [etat, recharger, version, idCompte, preferences, changerPreference])

  return <ContexteProfil.Provider value={valeur}>{children}</ContexteProfil.Provider>
}
