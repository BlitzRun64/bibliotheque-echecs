import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabaseClient'
import BandeauTitre from '../components/BandeauTitre'
import { useProfil } from '../useProfil'
import AccesRefuse from '../components/AccesRefuse'

// Catégories du tag de recherche rapide. Le thème des livres est un texte libre
// (« Ouverture Sicilienne », « Tactic Stratégie »…) : un livre entre dans une catégorie
// si son thème contient l'une des `racines`, sans tenir compte des accents ni des
// majuscules. Les racines couvrent aussi les fautes de frappe présentes dans la base
// (« Ouvertue », « Srategie », « Pshychologie »).
// Parties et Psychologie commencent toutes deux par P : Psychologie prend Ψ (psi).
const CATEGORIES_LIVRES = [
  { id: 'parties', libelle: 'Parties', lettre: 'P', racines: ['partie'] },
  { id: 'ouverture', libelle: 'Ouverture', lettre: 'O', racines: ['ouvert'] },
  { id: 'finales', libelle: 'Finales', lettre: 'F', racines: ['finale'] },
  { id: 'strategie', libelle: 'Stratégie', lettre: 'S', racines: ['strateg', 'srateg'] },
  { id: 'tactique', libelle: 'Tactique', lettre: 'T', racines: ['tacti'] },
  { id: 'psychologie', libelle: 'Psychologie', lettre: 'Ψ', racines: ['psycho', 'pshycho'] },
]

const sansAccents = (texte) => (texte || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Bibliotheque() {
  const [livres, setLivres] = useState([])
  const [recherche, setRecherche] = useState('')
  const [categorieId, setCategorieId] = useState(null)
  const [menuCategoriesOuvert, setMenuCategoriesOuvert] = useState(false)
  const boutonTagRef = useRef(null)
  const [demandesEnAttente, setDemandesEnAttente] = useState([])
  const [demandeEnCours, setDemandeEnCours] = useState(null)
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [imageAgrandie, setImageAgrandie] = useState(null)
  const { utilisateur, profil, peut, chargement: chargementProfil } = useProfil() // utilisateur null = pas connecté

  function chargerLivres() {
    return supabase
      .from('livres')
      .select('*')
      .order('titre')
      .then(({ data, error }) => {
        if (!error) setLivres(data)
      })
  }

  useEffect(() => {
    chargerLivres()
  }, [])

  useEffect(() => {
    if (!imageAgrandie) return
    const onKey = (e) => { if (e.key === 'Escape') setImageAgrandie(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [imageAgrandie])

  useEffect(() => {
    if (!menuCategoriesOuvert) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setMenuCategoriesOuvert(false)
      boutonTagRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuCategoriesOuvert])

  function fermerMenuCategories() {
    setMenuCategoriesOuvert(false)
    boutonTagRef.current?.focus()
  }

  function choisirCategorie(id) {
    setCategorieId(id)
    fermerMenuCategories()
  }

  async function envoyerDemande(livreId) {
    const nomFinal = utilisateur ? profil?.nom : nom.trim()
    const emailFinal = utilisateur ? utilisateur.email : email.trim()

    if (!nomFinal) { setMessage("Merci d'indiquer ton nom"); return }

    const { error } = await supabase.from('demandes_emprunt').insert({
      livre_id: livreId,
      nom_demandeur: nomFinal,
      email_demandeur: emailFinal,
      utilisateur_id: utilisateur ? utilisateur.id : null,
    })

    if (error) {
      setMessage('Erreur : ' + error.message)
    } else {
      setMessage("Demande envoyée ! L'admin va la traiter.")
      setDemandesEnAttente([...demandesEnAttente, livreId])
      setDemandeEnCours(null)
      setNom('')
      setEmail('')
    }
  }

  const categorie = CATEGORIES_LIVRES.find((c) => c.id === categorieId) || null

  const livresFiltres = livres.filter((l) => {
    const texte = recherche.toLowerCase()
    const correspondRecherche =
      l.titre.toLowerCase().includes(texte) ||
      l.auteur.toLowerCase().includes(texte) ||
      (l.theme || '').toLowerCase().includes(texte)
    if (!correspondRecherche) return false
    if (!categorie) return true
    const theme = sansAccents(l.theme)
    return categorie.racines.some((racine) => theme.includes(racine))
  })

  if (!chargementProfil && !peut('bibliotheque')) return <AccesRefuse titre="Bibliothèque du club" />

  const total = livres.length
  const nbFiltres = livresFiltres.length

  return (
    <div className="bg-bg min-h-screen">
      {/* Bandeau animé : overflow-x-clip laisse la pièce sortir de l'écran sur mobile
          au lieu d'élargir la page (l'animation est en transform, voir .logo-perspective). */}
      <div className="bg-primary w-full flex justify-center py-4 overflow-x-clip">
        <div className="logo-perspective">
          <img src="/image/icon-192.png" alt="Logo" className="logo-3d w-40 h-40" />
        </div>
      </div>

      <div className="bibliochess">
        <BandeauTitre titre="Bibliothèque du club" />

        <div className="relative w-full max-w-md mb-6">
          <input
            type="text"
            placeholder="Rechercher par titre, auteur ou thème..."
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="champ pr-28"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
            <button
              ref={boutonTagRef}
              type="button"
              onClick={() => setMenuCategoriesOuvert((ouvert) => !ouvert)}
              aria-haspopup="dialog"
              aria-expanded={menuCategoriesOuvert}
              aria-label={categorie ? `Catégorie : ${categorie.libelle} (changer)` : 'Filtrer par catégorie'}
              title={categorie ? categorie.libelle : 'Filtrer par catégorie'}
              className={`w-7 h-7 rounded-md flex items-center justify-center text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                categorie
                  ? 'bg-primary text-text-inverse hover:bg-primary-light'
                  : 'border border-dashed border-secondary-light text-text-muted hover:border-primary hover:text-primary'
              }`}
            >
              {categorie ? categorie.lettre : (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
                  <circle cx="7.5" cy="7.5" r="1.5" />
                </svg>
              )}
            </button>
            <span className="text-sm text-text-muted pointer-events-none tabular-nums">
              {nbFiltres}/{total}
            </span>
          </div>

          {menuCategoriesOuvert && (
            <>
              {/* Voile transparent : un clic à côté ferme le menu */}
              <div className="fixed inset-0 z-10" onClick={fermerMenuCategories} aria-hidden="true" />
              <div
                role="dialog"
                aria-label="Choisir une catégorie"
                className="absolute right-0 top-full mt-2 z-20 w-60 bg-surface rounded-lg shadow-lg border border-secondary-light p-1"
              >
                {CATEGORIES_LIVRES.map((c) => {
                  const actif = c.id === categorieId
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => choisirCategorie(actif ? null : c.id)}
                      aria-pressed={actif}
                      autoFocus={actif || (!categorie && c === CATEGORIES_LIVRES[0])}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-left text-text hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-primary ${actif ? 'bg-primary/10 font-semibold' : ''}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded flex items-center justify-center text-xs font-bold ${actif ? 'bg-primary text-text-inverse' : 'bg-primary/10 text-primary'}`}
                      >
                        {c.lettre}
                      </span>
                      {c.libelle}
                    </button>
                  )
                })}
                {categorie && (
                  <button
                    type="button"
                    onClick={() => choisirCategorie(null)}
                    className="w-full mt-1 border-t border-surface-alt px-3 py-2 text-sm text-left text-text-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    ✕ Retirer le filtre
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {message && (
          <p role="status" className="mb-4 text-sm bg-surface text-primary border border-primary rounded-lg px-3 py-2">
            {message}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {livresFiltres.map((livre) => {
            const dejaDemande = demandesEnAttente.includes(livre.id)
            return (
              <div key={livre.id} className="bg-surface rounded-lg p-4 shadow-sm flex gap-4">
                {livre.couverture_url ? (
                  <div className="relative w-20 h-28 flex-shrink-0 border-2 border-black rounded overflow-hidden">
                    <img
                      src={livre.couverture_url}
                      alt={livre.titre}
                      loading="lazy"
                      decoding="async"
                      className="block w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImageAgrandie(livre.couverture_url)}
                      aria-label="Agrandir l'image"
                      className="absolute bottom-1 right-1 rounded-full bg-black/60 text-white w-6 h-6 text-xs flex items-center justify-center"
                    >
                      ⤢
                    </button>
                  </div>
                ) : (
                  <div className="w-20 h-28 bg-surface-alt rounded flex-shrink-0 flex items-center justify-center text-text-muted text-xs text-center">
                    Pas d'image
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <h2 className="font-display font-semibold text-text">{livre.titre}</h2>
                  <p className="text-sm text-text-muted">{livre.auteur}</p>
                  <p className="text-sm text-text-muted mb-2">{livre.theme}</p>
                  <span className={`text-xs px-2 py-1 rounded ${livre.disponible ? 'bg-primary/10 text-primary' : 'bg-danger/10 text-danger'}`}>
                    {livre.disponible ? 'Disponible' : 'Emprunté'}
                  </span>

                  {livre.disponible && !dejaDemande && (
                    <div className="mt-3">
                      {demandeEnCours === livre.id ? (
                        <div className="flex flex-col gap-2">
                          {utilisateur ? (
                            <p className="text-sm text-text-muted">
                              Demande au nom de <strong>{profil?.nom}</strong> ({utilisateur.email})
                            </p>
                          ) : (
                            <>
                              <input placeholder="Ton nom" value={nom} onChange={(e) => setNom(e.target.value)} className="champ" />
                              <input placeholder="Email (optionnel)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="champ" />
                            </>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => envoyerDemande(livre.id)} className="btn btn-primary btn-sm">
                              Confirmer la demande
                            </button>
                            <button type="button" onClick={() => setDemandeEnCours(null)} className="btn btn-ghost btn-sm">
                              Annuler
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setDemandeEnCours(livre.id)} className="btn btn-secondary btn-sm">
                          Demander l'emprunt
                        </button>
                      )}
                    </div>
                  )}

                  {dejaDemande && (
                    <p className="mt-3 text-xs text-text-muted italic">Demande envoyée, en attente</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {imageAgrandie && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
          onClick={() => setImageAgrandie(null)}
        >
          <button
            type="button"
            onClick={() => setImageAgrandie(null)}
            aria-label="Fermer"
            className="absolute right-4 top-4 text-3xl text-white"
          >
            ✕
          </button>
          <img
            src={imageAgrandie}
            alt="Couverture agrandie"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[90vw] object-contain"
          />
        </div>
      )}
    </div>
  )
}
