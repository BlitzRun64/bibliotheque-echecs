import { Link, useLocation } from 'react-router-dom'

// Pages sans pied de page (choix d'affichage : la page de connexion reste épurée).
const PAGES_SANS_PIED = ['/login']

// Pied de page discret : accès aux mentions légales (obligation LCEN / RGPD).
export default function PiedDePage() {
  const { pathname } = useLocation()
  if (PAGES_SANS_PIED.includes(pathname)) return null

  return (
    <footer className="bg-bg border-t border-secondary-light/40 py-4 text-center text-xs text-text-inverse/60">
      <Link to="/mentions-legales" className="underline hover:text-text-inverse">
        Mentions légales et confidentialité
      </Link>
    </footer>
  )
}
