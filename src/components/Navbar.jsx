// src/components/Navbar.jsx
import { Link, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../supabaseClient'
import { useProfil } from '../useProfil'
import IconeDeroulement from './IconeDeroulement'
import { CATEGORIES, cheminCategorie } from '../config/ressources'
import { ongletRessource } from '../droits'
import { MESSAGES_MISE_A_JOUR, verifierMiseAJour } from '../miseAJourPwa'
import {
  chargerMaDemandeAdhesion,
  demanderAdhesion,
  listerDemandesAdhesion,
  messageErreur,
  traiterAdhesion,
} from '../services/roles'

// Étapes de la cloche de messagerie : 0 = état normal ; après un clic sans rien de nouveau,
// les étapes suivantes défilent toutes les 5 s et la dernière reste affichée jusqu'au
// prochain message. La planche contient 2 cloches empilées : object-position choisit
// celle du haut ou celle du bas.
const ETAPES_CLOCHE = [
  { src: '/image/Boutons/Messagerie/cloche-rien.png', position: 'center' },
  { src: '/image/Boutons/Messagerie/cloche.png', position: 'center' },
  { src: '/image/Boutons/Messagerie/cloche-planche.png', position: '0 0' },
  { src: '/image/Boutons/Messagerie/cloche-planche.png', position: '0 100%' },
]

// Libellé de la première ligne du menu du compte (son statut).
const TITRES_STATUT = { admin: 'Admin', president: 'Président' }

export default function Navbar() {
  const { utilisateur, profil, role, gereMembres, peut, chargement: chargementProfil, recharger, actualisation } = useProfil()
  const peutAdministrer = peut('administrer', 'ecriture')
  const idUtilisateur = utilisateur?.id ?? null
  const [demandes, setDemandes] = useState([])
  const [notifications, setNotifications] = useState([])
  // Demandes d'adhésion en attente (admin et présidents) et état de sa propre demande (comptes sans statut).
  const [demandesAdhesion, setDemandesAdhesion] = useState([])
  const [erreurAdhesions, setErreurAdhesions] = useState('')
  const [maDemande, setMaDemande] = useState(null)
  const [confirmationAdhesion, setConfirmationAdhesion] = useState(false)
  const [envoiAdhesion, setEnvoiAdhesion] = useState(false)
  const [messageAdhesion, setMessageAdhesion] = useState('')
  const [menuDemandesOuvert, setMenuDemandesOuvert] = useState(false)
  const [menuProfilOuvert, setMenuProfilOuvert] = useState(false)
  const [menuMobileOuvert, setMenuMobileOuvert] = useState(false)
  const navigate = useNavigate()
  const refDemandes = useRef(null)
  const refProfil = useRef(null)
  const audioRef = useRef(null)
  const [musiqueActive, setMusiqueActive] = useState(false)
  const [playlist, setplaylist] = useState([])
  const [IndexMorceau, setIndexMorceau] = useState(0)
  const [MenuPlaylistOuverte, setMenuPlaylistOuverte] = useState(false)
  const [etatMiseAJour, setEtatMiseAJour] = useState('')
  const [verificationEnCours, setVerificationEnCours] = useState(false)
  // Animation de la cloche après un clic sur une messagerie vide (voir ETAPES_CLOCHE).
  const [etapeCloche, setEtapeCloche] = useState(0)
  const minuterieCloche = useRef(null)

  // ----- Chargement des données -----

  function chargerPlaylist() {
    return supabase
      .from('playlist')
      .select('*')
      .order('ordre', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          console.error('Erreur lors du chargement de la playlist :', error)
          return
        }
        setplaylist(data || [])
      })
  }

  function chargerDemandes() {
    return supabase
      .from('demandes_emprunt')
      .select('*, livres(titre)')
      .eq('statut', 'en_attente')
      .order('created_at', { ascending: false })
      .then(({ data }) => setDemandes(data || []))
  }

  const chargerNotifications = useCallback(() => {
    if (!idUtilisateur) return Promise.resolve()
    // Qui administre reçoit aussi les notifications « admin » (en plus des siennes).
    const requete = peutAdministrer
      ? supabase.from('notifications').select('*').or(`destinataire_admin.eq.true,destinataire_id.eq.${idUtilisateur}`).eq('lue', false)
      : supabase.from('notifications').select('*').eq('destinataire_id', idUtilisateur).eq('lue', false)
    return requete
      .order('created_at', { ascending: false })
      .then(({ data }) => setNotifications(data || []))
  }, [idUtilisateur, peutAdministrer])

  const chargerAdhesions = useCallback(() => {
    if (!gereMembres) return Promise.resolve()
    return listerDemandesAdhesion().then(({ data, error }) => {
      if (error) console.warn("Demandes d'adhésion non chargées :", error.message)
      setDemandesAdhesion((data || []).filter((d) => d.statut === 'en_attente'))
    })
  }, [gereMembres])

  const chargerMaDemande = useCallback(() => {
    if (!idUtilisateur || role !== 'connecte') return Promise.resolve()
    return chargerMaDemandeAdhesion().then(({ data, error }) => setMaDemande(error ? null : (data ?? null)))
  }, [idUtilisateur, role])

  useEffect(() => {
    chargerPlaylist()
  }, [])

  useEffect(() => {
    if (!profil) return
    if (peutAdministrer) chargerDemandes()
    chargerNotifications()
  }, [profil, peutAdministrer, chargerNotifications])

  // « actualisation » : rechargé aussi après une réponse donnée ici ou sur la page Membres.
  useEffect(() => {
    chargerAdhesions()
  }, [chargerAdhesions, actualisation])

  useEffect(() => {
    chargerMaDemande()
  }, [chargerMaDemande])

  useEffect(() => {
    function gererClicExterieur(e) {
      if (refDemandes.current && !refDemandes.current.contains(e.target)) {
        setMenuDemandesOuvert(false)
      }
      if (refProfil.current && !refProfil.current.contains(e.target)) {
        setMenuProfilOuvert(false)
      }
    }
    document.addEventListener('mousedown', gererClicExterieur)
    return () => document.removeEventListener('mousedown', gererClicExterieur)
  }, [])

  useEffect(() => () => clearTimeout(minuterieCloche.current), [])

  // Les listes ne s'affichent que si le statut actuel y donne droit (utile après un changement de compte).
  const demandesVisibles = peutAdministrer ? demandes : []
  const adhesionsVisibles = gereMembres ? demandesAdhesion : []
  const nbMessages = demandesVisibles.length + adhesionsVisibles.length + notifications.length
  // Dès qu'un message arrive, la cloche revient à l'état normal.
  const etapeAffichee = nbMessages > 0 ? 0 : etapeCloche

  function cliquerMessagerie() {
    const ouverture = !menuDemandesOuvert
    setMenuDemandesOuvert(ouverture)
    if (!ouverture) return
    marquerNotifsLues()
    if (nbMessages > 0) {
      clearTimeout(minuterieCloche.current)
      setEtapeCloche(0)
      return
    }
    // Animation déjà lancée ou terminée : on n'y touche pas.
    if (etapeCloche !== 0) return
    const passerA = (etape) => {
      setEtapeCloche(etape)
      if (etape === ETAPES_CLOCHE.length - 1) return
      minuterieCloche.current = setTimeout(() => passerA(etape + 1), 5000)
    }
    passerA(1)
  }

  async function deconnexion() {
    await supabase.auth.signOut()
    setMenuProfilOuvert(false)
    navigate('/')
  }

  async function marquerNotifsLues() {
    const idsAMarquer = notifications.map((n) => n.id)
    if (idsAMarquer.length === 0) return
    await supabase.from('notifications').update({ lue: true }).in('id', idsAMarquer)
  }

  async function verifierLesMisesAJour() {
    setVerificationEnCours(true)
    setEtatMiseAJour('')
    const resultat = await verifierMiseAJour()
    setEtatMiseAJour(MESSAGES_MISE_A_JOUR[resultat])
    setVerificationEnCours(false)
  }

  // ----- Adhésion au club -----

  async function repondreAdhesion(demande, accepter) {
    setErreurAdhesions('')
    const { error } = await traiterAdhesion(demande.id, accepter)
    if (error) setErreurAdhesions(messageErreur(error))
    recharger()
  }

  async function envoyerAdhesion() {
    setEnvoiAdhesion(true)
    setMessageAdhesion('')
    const { error } = await demanderAdhesion()
    setEnvoiAdhesion(false)
    setConfirmationAdhesion(false)
    if (error) {
      setMessageAdhesion(messageErreur(error))
      chargerMaDemande()
      return
    }
    setMaDemande('en_attente')
  }

  // ----- Musique -----

  function lancerMusique() {
    if (!audioRef.current) return
    audioRef.current
      .play()
      .then(() => setMusiqueActive(true))
      .catch((error) => console.error('Impossible de lancer la musique :', error))
  }

  function arreterMusique() {
    if (!audioRef.current) return
    audioRef.current.pause()
    setMusiqueActive(false)
  }

  function morceauSuivant() {
    if (playlist.length === 0) return
    setIndexMorceau((i) => (i + 1) % playlist.length)
  }

  function jouerMorceau(i) {
    setIndexMorceau(i)
    setMusiqueActive(true)
  }

  useEffect(() => {
    if (musiqueActive && audioRef.current) {
      audioRef.current
        .play()
        .catch((error) => console.error('Impossible de lire le morceau :', error))
    }
  }, [IndexMorceau, musiqueActive])

  // ----- Onglets (affichés selon les droits du statut, voir src/droits.js) -----

  const sousMenuRessources = CATEGORIES.filter((categorie) => peut(ongletRessource(categorie.id))).map((categorie) => ({
    label: categorie.libelle,
    to: cheminCategorie(categorie.id),
    couleur: categorie.couleur,
  }))

  const onglets = [
    peut('bibliotheque') && { label: 'Bibliothèque', to: '/' },
    peut('tournois') && { label: 'Tournois', to: '/tournois' },
    sousMenuRessources.length > 0 && { label: 'Ressources', to: '/ressources', sousMenu: sousMenuRessources },
    peut('evenements') && { label: 'Événements', to: '/horloge' },
    { label: "Installer l'app", to: '/installation' },
    peutAdministrer && { label: 'Administrer', to: '/admin' },
    peut('plan_de_table', 'ecriture') && { label: 'Plan_De_Table', to: '/Plan_De_Table/Plan_De_Table' },
    // Réglage des droits de chaque statut : administrateurs seulement.
    role === 'admin' && { label: 'Droits', to: '/droits' },
  ].filter(Boolean)

  const classeItemMenu = 'block w-full text-left px-4 py-2 text-sm hover:bg-surface-alt'

  return (
    <>
      <nav className="bg-nav-bg border-b border-secondary-light px-4 py-3 flex justify-between items-center relative">
        <div className="flex gap-4 items-center">
          <Link to="https://www.echecs.asso.fr/FicheClub.aspx?Ref=213" className="font-display font-bold text-nav-text">
            Orbec
          </Link>
          <button
            type="button"
            onClick={() => setMenuMobileOuvert(!menuMobileOuvert)}
            className="sm:hidden text-2xl leading-none w-8 h-8 flex items-center justify-center text-nav-text hover:opacity-80"
            aria-label={menuMobileOuvert ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuMobileOuvert}
          >
            {menuMobileOuvert ? '✕' : '☰'}
          </button>

          <div className="hidden sm:flex gap-4 items-center">
            {onglets.map((o) =>
              o.sousMenu ? (
                // Sous-menu déplié au survol de « Ressources » (ou au clavier, via le focus).
                <div key={o.to} className="relative group">
                  <Link
                    to={o.to}
                    className="text-sm text-nav-text opacity-80 hover:opacity-100 inline-flex items-center gap-1"
                    aria-haspopup="menu"
                  >
                    {o.label}
                    <IconeDeroulement survol taille={24} />
                  </Link>
                  <div className="absolute left-0 top-full pt-2 hidden group-hover:block group-focus-within:block z-50">
                    <div className="w-56 rounded-lg bg-black text-white shadow-carte-survol border border-white/15 overflow-hidden py-1">
                      {o.sousMenu.map((categorie, rang) => (
                        <Link
                          key={categorie.to}
                          to={categorie.to}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-white/10 focus:bg-white/10 focus:outline-none"
                        >
                          <span
                            aria-hidden="true"
                            // Point lumineux qui pulse à tour de rôle (voir .point-lumineux dans index.css).
                            className="point-lumineux w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ '--point': `var(--color-${categorie.couleur})`, '--rang': rang }}
                          ></span>
                          {categorie.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <Link key={o.to} to={o.to} className="text-sm text-nav-text opacity-80 hover:opacity-100">
                  {o.label}
                </Link>
              ),
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {playlist.length > 0 && (
            <audio ref={audioRef} src={playlist[IndexMorceau]?.fichier_url} onEnded={morceauSuivant} />
          )}

          <button
            type="button"
            onClick={musiqueActive ? arreterMusique : lancerMusique}
            className={`text-xl leading-none ${musiqueActive ? 'animate-pulse' : ''}`}
            title={musiqueActive ? 'Couper la musique' : 'Lancer la musique'}
            disabled={playlist.length === 0}
          >
            {musiqueActive ? '🎵' : '🔇'}
          </button>

          {playlist.length > 0 && (
            <button
              type="button"
              onClick={() => setMenuPlaylistOuverte(!MenuPlaylistOuverte)}
              className="text-sm text-nav-text inline-flex items-center"
              title="Voir la playlist"
              aria-label="Voir la playlist"
              aria-expanded={MenuPlaylistOuverte}
            >
              <IconeDeroulement ouvert={MenuPlaylistOuverte} taille={24} />
            </button>
          )}

          {MenuPlaylistOuverte && (
            <div className="absolute right-0 top-8 w-64 bg-surface text-text border border-secondary-light rounded-lg shadow-carte-survol max-h-72 overflow-y-auto z-50">
              {playlist.map((morceau, i) => (
                <button
                  type="button"
                  key={morceau.id}
                  onClick={() => { jouerMorceau(i); setMenuPlaylistOuverte(false) }}
                  className={`block w-full text-left px-3 py-2 text-sm hover:bg-primary/10 ${i === IndexMorceau ? 'font-semibold text-primary' : ''}`}
                >
                  {i === IndexMorceau && musiqueActive ? '▶ ' : ''}{morceau.titre}
                </button>
              ))}
            </div>
          )}

          {utilisateur && (
            <div className="relative" ref={refDemandes}>
              <button
                type="button"
                onClick={cliquerMessagerie}
                className="relative block leading-none"
                aria-label="Notifications"
              >
                <img
                  src={ETAPES_CLOCHE[etapeAffichee].src}
                  alt=""
                  width={24}
                  height={24}
                  className="block h-6 w-6 object-cover [image-rendering:pixelated]"
                  style={{ objectPosition: ETAPES_CLOCHE[etapeAffichee].position }}
                />
                {nbMessages > 0 && (
                  <span className="absolute -top-2 -right-2 bg-danger text-text-inverse text-xs rounded-full w-5 h-5 flex items-center justify-center">
                    {nbMessages}
                  </span>
                )}
              </button>

              {menuDemandesOuvert && (
                <div className="fixed sm:absolute left-1/2 sm:left-auto right-auto sm:right-0 -translate-x-1/2 sm:translate-x-0 top-16 sm:top-auto sm:mt-2 w-[90vw] sm:w-72 bg-surface text-text border border-secondary-light rounded-lg shadow-carte-survol max-h-80 overflow-y-auto z-50">
                  {adhesionsVisibles.map((d) => (
                    <div key={`adhesion-${d.id}`} className="p-3 border-b border-secondary-light/40 text-sm">
                      <p>
                        <strong>{d.nom || 'Un compte'}</strong> demande à devenir membre du club
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => repondreAdhesion(d, true)} className="btn btn-primary btn-sm">
                          Accepter
                        </button>
                        <button type="button" onClick={() => repondreAdhesion(d, false)} className="btn btn-danger btn-sm">
                          Refuser
                        </button>
                      </div>
                    </div>
                  ))}
                  {erreurAdhesions && (
                    <p role="alert" className="p-3 text-sm text-danger border-b border-secondary-light/40">{erreurAdhesions}</p>
                  )}
                  {demandesVisibles.map((d) => (
                    <div key={d.id} className="p-3 border-b border-secondary-light/40 text-sm">
                      <strong>{d.nom_demandeur}</strong> veut emprunter <em>{d.livres?.titre}</em>
                    </div>
                  ))}
                  {notifications.map((n) => (
                    <div key={n.id} className="p-3 border-b border-secondary-light/40 text-sm">{n.message}</div>
                  ))}
                  {nbMessages === 0 && (
                    <p className="text-sm text-text-muted p-3">Rien de nouveau</p>
                  )}
                  {gereMembres && (
                    <Link to="/membres" onClick={() => setMenuDemandesOuvert(false)} className="block text-center text-primary text-sm p-2 hover:bg-surface-alt">
                      Gérer les membres →
                    </Link>
                  )}
                  {peutAdministrer && (
                    <Link to="/admin" onClick={() => setMenuDemandesOuvert(false)} className="block text-center text-primary text-sm p-2 hover:bg-surface-alt">
                      Gérer les demandes d'emprunt →
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {chargementProfil ? null : utilisateur ? (
            <div className="relative" ref={refProfil}>
              <button
                type="button"
                onClick={() => setMenuProfilOuvert(!menuProfilOuvert)}
                className="bouton-profil text-sm text-nav-text flex items-center gap-1"
                aria-expanded={menuProfilOuvert}
              >
                {profil?.nom || '...'}
                <span aria-hidden="true" className="icone-profil" />
              </button>
              {menuProfilOuvert && (
                <div className="absolute right-0 mt-2 w-64 bg-surface text-text border border-secondary-light rounded-lg shadow-carte-survol z-50 overflow-hidden">
                  {/* Statut du compte */}
                  <Link
                    to={peutAdministrer ? '/admin' : '/profil'}
                    onClick={() => setMenuProfilOuvert(false)}
                    className={classeItemMenu}
                  >
                    {TITRES_STATUT[role] ?? 'Mon profil'}
                    {role === 'membre' && <span className="block text-xs text-text-muted">Membre du club</span>}
                  </Link>

                  {/* Admin et présidents : ajouter / retirer des membres, nommer présidents et admins */}
                  {gereMembres && (
                    <Link to="/membres" onClick={() => setMenuProfilOuvert(false)} className={`${classeItemMenu} flex items-center justify-between gap-2`}>
                      Gérer les membres
                      {adhesionsVisibles.length > 0 && (
                        <span className="bg-danger text-text-inverse text-xs rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
                          {adhesionsVisibles.length}
                        </span>
                      )}
                    </Link>
                  )}

                  {/* Comptes sans statut : une seule demande d'adhésion par compte */}
                  {role === 'connecte' && (
                    maDemande === 'en_attente' ? (
                      <p className="px-4 py-2 text-sm text-text-muted">Demande d'adhésion envoyée, en attente de réponse</p>
                    ) : maDemande ? (
                      <p className="px-4 py-2 text-sm text-text-muted">
                        {maDemande === 'refusee' ? "Demande d'adhésion refusée" : "Demande d'adhésion déjà traitée"}
                      </p>
                    ) : confirmationAdhesion ? (
                      <div className="px-4 py-2 text-sm">
                        <p className="mb-2">Demander à devenir membre du club ?</p>
                        <p className="mb-2 text-xs text-text-muted">
                          Les responsables du club recevront ta demande. Une seule demande possible par compte.
                        </p>
                        <div className="flex gap-2">
                          <button type="button" onClick={envoyerAdhesion} disabled={envoiAdhesion} className="btn btn-primary btn-sm">
                            {envoiAdhesion ? 'Envoi…' : 'Envoyer'}
                          </button>
                          <button type="button" onClick={() => setConfirmationAdhesion(false)} className="btn btn-ghost btn-sm">
                            Annuler
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setConfirmationAdhesion(true)} className={classeItemMenu}>
                        Devenir membre du club
                      </button>
                    )
                  )}
                  {messageAdhesion && (
                    <p role="alert" className="px-4 pb-2 text-xs text-danger">{messageAdhesion}</p>
                  )}

                  <Link
                    to="/preferences/affichage"
                    onClick={() => setMenuProfilOuvert(false)}
                    className={`${classeItemMenu} flex items-center gap-2`}
                  >
                    <span aria-hidden="true">⚙</span>
                    Préférences
                  </Link>

                  <button
                    type="button"
                    onClick={verifierLesMisesAJour}
                    disabled={verificationEnCours}
                    className={`${classeItemMenu} disabled:opacity-60`}
                  >
                    {verificationEnCours ? 'Vérification…' : 'Vérifier les mises à jour'}
                  </button>
                  {etatMiseAJour && (
                    <p role="status" className="px-4 pb-2 text-xs text-text-muted">{etatMiseAJour}</p>
                  )}
                  <button
                    type="button"
                    onClick={deconnexion}
                    className={`${classeItemMenu} text-danger`}
                  >
                    Déconnexion
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn-secondary btn-sm">Connexion</Link>
          )}
        </div>
      </nav>

      {menuMobileOuvert && (
        <div className="sm:hidden fixed inset-0 top-[57px] bg-surface z-40 flex flex-col overflow-y-auto">
          {onglets.map((o) => (
            <Link
              key={o.to}
              to={o.to}
              onClick={() => setMenuMobileOuvert(false)}
              className="text-lg font-onglets border-b border-secondary-light/40 px-6 py-4"
            >
              {o.label}
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
