import { Navigate } from 'react-router-dom';
import { useProfil } from '../useProfil';

// Page réservée aux administrateurs : les autres sont renvoyés vers l'accueil.
export default function AdminRoute({ children }) {
  const { estAdmin, chargement } = useProfil();

  if (chargement) {
    return <div>Chargement...</div>;
  }

  if (!estAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}
