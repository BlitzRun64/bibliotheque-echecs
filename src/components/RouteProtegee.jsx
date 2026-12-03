import { Navigate } from 'react-router-dom'
import { useProfil } from '../useProfil'

// Page réservée : soit d'après les droits d'un onglet (`onglet` + `niveau`, voir src/droits.js),
// soit d'après une liste de statuts (`roles`). Les autres sont renvoyés vers l'accueil.
export default function RouteProtegee({ onglet, niveau = 'ecriture', roles, children }) {
  const { role, peut, chargement } = useProfil()

  if (chargement) {
    return <div className="p-4 text-text-muted">Chargement…</div>
  }

  const autorise = roles ? roles.includes(role) : peut(onglet, niveau)
  if (!autorise) {
    return <Navigate to="/" replace />
  }

  return children
}
