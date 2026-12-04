import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import Bibliotheque from './pages/Bibliotheque'
import Login from './pages/Login'
import Admin from './pages/Admin'
import Inscription from './pages/Inscription'
import Profil from './pages/Profil'
import UpdatePrompt from './components/UpdatePrompt'
import MotDePasseOublie from './pages/MotDePasseOublie'
import ReinitialiserMdp from './pages/ReinitialiserMdp'
import Tournois from './pages/Tournois'
import Ressources from './pages/Ressources'
import CategorieRessources from './pages/CategorieRessources'
import Installation from './pages/Installation'
import Plan_De_Table from './pages/Plan_De_Table/Plan_De_Table'
import ProfilProvider from './components/ProfilProvider'
import RouteProtegee from './components/RouteProtegee'
import Horloge from './pages/Horloge'
import MentionsLegales from './pages/MentionsLegales'
import GestionMembres from './pages/GestionMembres'
import DroitsOnglets from './pages/DroitsOnglets'
import Preferences from './pages/Preferences'
import PiedDePage from './components/PiedDePage'
import { ROLES_GESTION_MEMBRES } from './droits'

export default function App() {
  return (
    <BrowserRouter>
      {/* Profil, statut et droits chargés une seule fois pour tout le site (voir useProfil) */}
      <ProfilProvider>
        <Navbar />
        <Routes>
          <Route path="/inscription" element={<Inscription />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/preferences/:onglet?" element={<Preferences />} />
          <Route path="/" element={<Bibliotheque />} />
          <Route path="/login" element={<Login />} />
          <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
          <Route path="/reinitialiser-mdp" element={<ReinitialiserMdp />} />
          <Route path="/admin" element={<RouteProtegee onglet="administrer"><Admin /></RouteProtegee>} />
          <Route path="/membres" element={<RouteProtegee roles={ROLES_GESTION_MEMBRES}><GestionMembres /></RouteProtegee>} />
          <Route path="/droits" element={<RouteProtegee roles={['admin']}><DroitsOnglets /></RouteProtegee>} />
          <Route path="/tournois" element={<Tournois />} />
          <Route path="/ressources" element={<Ressources />} />
          <Route path="/ressources/:categorie" element={<CategorieRessources />} />
          {/* Ancienne adresse de la page Inter-club : les études sont désormais dans Ressources */}
          <Route path="/inter-club" element={<Navigate to="/ressources/etudes" replace />} />
          <Route path="/installation" element={<Installation />} />
          <Route path="/horloge" element={<Horloge />} />
          <Route path="/mentions-legales" element={<MentionsLegales />} />
          <Route path="/Plan_De_Table/Plan_De_Table" element={<RouteProtegee onglet="plan_de_table"><Plan_De_Table /></RouteProtegee>} />
        </Routes>
        <PiedDePage />
      </ProfilProvider>
      {/* Enregistre le service worker et propose les mises à jour (voir vite.config.js, registerType 'prompt') */}
      <UpdatePrompt />
    </BrowserRouter>
  )
}
