// Encadré affiché à la place d'une page (ou d'une catégorie) que le statut ne permet pas de lire.
import { Link } from 'react-router-dom'
import { useProfil } from '../useProfil'
import BandeauTitre from './BandeauTitre'

export default function AccesRefuse({ titre }) {
  const { utilisateur, role } = useProfil()

  let explication = "Ton statut ne donne pas accès à cette page. Rapproche-toi d'un responsable du club."
  if (!utilisateur) {
    explication =
      'Cette page est réservée. Connecte-toi pour y accéder ; si tu fais partie du club, demande ensuite à devenir membre depuis le menu de ton compte.'
  } else if (role === 'connecte') {
    explication =
      'Cette page est réservée aux membres du club. Tu peux demander à devenir membre depuis le menu de ton compte (en haut à droite).'
  }

  return (
    <div className="bg-bg min-h-screen">
      <div className="bibliochess">
        {titre && <BandeauTitre titre={titre} />}
        <div className="mx-auto max-w-xl rounded-lg bg-surface p-6 text-center shadow-carte">
          <p className="text-3xl mb-2" aria-hidden="true">🔒</p>
          <p className="text-text">{explication}</p>
          {!utilisateur && (
            <Link to="/login" className="btn btn-primary mt-4">
              Connexion
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
