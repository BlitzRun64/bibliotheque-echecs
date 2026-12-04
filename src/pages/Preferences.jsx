// Page /preferences/:onglet : réglages du compte, rangés en onglets (menu à gauche, contenu à droite ;
// sur téléphone le menu passe au-dessus). Pour ajouter un onglet, compléter ONGLETS ci-dessous.
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { useProfil } from '../useProfil'
import AccesRefuse from '../components/AccesRefuse'
import BandeauTitre from '../components/BandeauTitre'
import OngletAffichage from '../components/OngletAffichage'
import OngletCommunication from '../components/OngletCommunication'

const ONGLETS = [
  { id: 'affichage', libelle: 'Affichage', Contenu: OngletAffichage },
  { id: 'communication', libelle: 'Communication', Contenu: OngletCommunication },
]

export default function Preferences() {
  const { onglet: idOnglet } = useParams()
  const { utilisateur, chargement } = useProfil()
  const onglet = ONGLETS.find((o) => o.id === idOnglet)

  if (!onglet) return <Navigate to={`/preferences/${ONGLETS[0].id}`} replace />
  if (chargement) return <div className="p-4 text-text-muted">Chargement…</div>
  if (!utilisateur) return <AccesRefuse titre="Préférences" />

  const { Contenu } = onglet

  return (
    <div className="bg-bg min-h-screen">
      <div className="max-w-5xl mx-auto p-4">
        <BandeauTitre titre="Préférences" />

        <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-6">
          <nav aria-label="Rubriques des préférences" className="md:w-56 shrink-0">
            <ul className="flex md:flex-col gap-1 overflow-x-auto">
              {ONGLETS.map((o) => (
                <li key={o.id} className="shrink-0">
                  <NavLink
                    to={`/preferences/${o.id}`}
                    className={({ isActive }) =>
                      `block rounded-bouton px-4 py-2.5 text-base transition-colors ${
                        isActive
                          ? 'bg-primary text-text-inverse font-semibold shadow-bouton'
                          : 'text-text-inverse/75 hover:bg-white/10 hover:text-text-inverse'
                      }`
                    }
                  >
                    {o.libelle}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <section
            aria-labelledby="titre-onglet-preferences"
            className="flex-1 min-w-0 rounded-carte bg-surface text-text shadow-carte p-6 sm:p-10"
          >
            <h2 id="titre-onglet-preferences" className="font-display text-3xl sm:text-4xl text-primary mb-8">
              {onglet.libelle}
            </h2>
            <Contenu />
          </section>
        </div>
      </div>
    </div>
  )
}
