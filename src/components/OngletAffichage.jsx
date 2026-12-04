// Préférences › Affichage : vue normale (boutons d'édition masqués) ou vue modification.
import { useProfil } from '../useProfil'
import { VUES } from '../preferences'
import { ONGLETS_AVEC_EDITION } from '../droits'
import { ChoixSegmente, TitreReglage } from './Reglages'

export default function OngletAffichage() {
  const { peut, preferences, changerPreference } = useProfil()
  // La vue ne concerne que les comptes qui ont au moins un droit d'écriture sur ces onglets.
  const aDesDroitsDeModification = ONGLETS_AVEC_EDITION.some((onglet) => peut(onglet, 'ecriture'))
  const vueChoisie = VUES.find((v) => v.id === preferences.vue) ?? VUES[0]

  return (
    <section aria-labelledby="titre-vue">
      <TitreReglage id="titre-vue">Vue</TitreReglage>
      {aDesDroitsDeModification ? (
        <>
          <ChoixSegmente
            nom="vue"
            idTitre="titre-vue"
            options={VUES}
            valeur={vueChoisie.id}
            onChange={(vue) => changerPreference('vue', vue)}
          />
          <p className="mt-3 text-sm text-text-muted" aria-live="polite">
            {vueChoisie.aide}
          </p>
          <p className="mt-6 text-xs text-text-muted">Réglage enregistré sur cet appareil.</p>
        </>
      ) : (
        <p className="text-sm text-text-muted">
          Ton statut ne donne aucun droit de modification : tu vois déjà le site en vue normale.
        </p>
      )}
    </section>
  )
}
