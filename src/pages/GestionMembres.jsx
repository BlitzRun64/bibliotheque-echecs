// Page /membres (menu du compte → « Gérer les membres ») : administrateurs et présidents du club.
//   - Demandes d'adhésion : accepter (le compte devient membre) ou refuser.
//   - Comptes : un président ajoute ou retire des membres ; un administrateur peut aussi nommer
//     des présidents et d'autres administrateurs. Personne ne change son propre statut.
// Les règles sont vérifiées par la base (fonctions definir_role / traiter_adhesion, supabase/roles_droits.sql).
import { useCallback, useEffect, useState } from 'react'
import { useProfil } from '../useProfil'
import {
  definirRole,
  listerComptes,
  listerDemandesAdhesion,
  messageErreur,
  traiterAdhesion,
} from '../services/roles'

const STATUTS = [
  { id: 'admin', libelle: 'Administrateur', classe: 'bg-danger/10 text-danger' },
  { id: 'president', libelle: 'Président du club', classe: 'bg-primary/15 text-primary' },
  { id: 'membre', libelle: 'Membre du club', classe: 'bg-etudes/10 text-etudes' },
  { id: 'connecte', libelle: 'Sans statut', classe: 'bg-surface-alt text-text-muted' },
]
const statut = (id) => STATUTS.find((s) => s.id === id) ?? STATUTS[STATUTS.length - 1]
const rang = (id) => STATUTS.findIndex((s) => s.id === id)

const LIBELLES_DEMANDE = { en_attente: 'En attente', acceptee: 'Acceptée', refusee: 'Refusée' }

const dateCourte = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '')

function Badge({ role }) {
  const s = statut(role)
  return <span className={`text-xs px-2 py-0.5 rounded whitespace-nowrap ${s.classe}`}>{s.libelle}</span>
}

export default function GestionMembres() {
  const { utilisateur, role: monRole, recharger, actualisation } = useProfil()
  const estAdmin = monRole === 'admin'
  const [comptes, setComptes] = useState([])
  const [demandes, setDemandes] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState(null) // { texte, erreur? }
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState('tous')
  const [enCours, setEnCours] = useState(null) // id du compte ou de la demande en cours de traitement

  const charger = useCallback(
    () =>
      Promise.all([listerComptes(), listerDemandesAdhesion()]).then(([reponseComptes, reponseDemandes]) => {
        const probleme = reponseComptes.error || reponseDemandes.error
        setErreur(probleme ? messageErreur(probleme) : '')
        setComptes(reponseComptes.data ?? [])
        setDemandes(reponseDemandes.data ?? [])
        setChargement(false)
      }),
    [],
  )

  // « actualisation » : rechargé après chaque changement (ici ou depuis la cloche).
  useEffect(() => {
    charger()
  }, [charger, actualisation])

  async function changerRole(compte, nouveauRole) {
    if (nouveauRole === compte.role) return
    const nom = compte.nom || 'ce compte'
    if (nouveauRole === 'admin' && !confirm(`Donner à ${nom} tous les droits d'administrateur (dont le réglage des droits et des statuts) ?`)) return
    if (compte.role === 'admin' && !confirm(`Retirer à ${nom} ses droits d'administrateur ?`)) return
    if (nouveauRole === 'connecte' && compte.role !== 'admin' && !confirm(`Retirer ${nom} du club ?`)) return

    setEnCours(compte.id)
    setMessage(null)
    const { error } = await definirRole(compte.id, nouveauRole)
    setEnCours(null)
    if (error) {
      setMessage({ texte: messageErreur(error), erreur: true })
      return
    }
    setMessage({ texte: `${compte.nom || 'Compte'} : ${statut(nouveauRole).libelle.toLowerCase()}.` })
    recharger()
  }

  async function repondre(demande, accepter) {
    setEnCours(`demande-${demande.id}`)
    setMessage(null)
    const { error } = await traiterAdhesion(demande.id, accepter)
    setEnCours(null)
    if (error) {
      setMessage({ texte: messageErreur(error), erreur: true })
      return
    }
    setMessage({
      texte: accepter
        ? `${demande.nom || 'Le compte'} est maintenant membre du club.`
        : `Demande de ${demande.nom || 'ce compte'} refusée.`,
    })
    // Recharge cette page, la cloche et le menu du compte (nombre de demandes en attente).
    recharger()
  }

  const enAttente = demandes.filter((d) => d.statut === 'en_attente')
  const traitees = demandes.filter((d) => d.statut !== 'en_attente')

  const texteRecherche = recherche.trim().toLowerCase()
  const comptesAffiches = comptes
    .filter((c) => filtre === 'tous' || c.role === filtre)
    .filter((c) => !texteRecherche || (c.nom ?? '').toLowerCase().includes(texteRecherche))
    .sort((a, b) => rang(a.role) - rang(b.role) || (a.nom ?? '').localeCompare(b.nom ?? '', 'fr'))

  // Actions possibles sur un compte, selon son statut et celui de la personne connectée.
  function actions(compte) {
    if (compte.id === utilisateur?.id) return <span className="admin-texte-discret">(toi)</span>
    const occupe = enCours === compte.id

    if (estAdmin) {
      return (
        <select
          value={compte.role}
          disabled={occupe}
          onChange={(e) => changerRole(compte, e.target.value)}
          className="admin-input"
          aria-label={`Statut de ${compte.nom || 'ce compte'}`}
        >
          {STATUTS.map((s) => (
            <option key={s.id} value={s.id}>{s.libelle}</option>
          ))}
        </select>
      )
    }
    if (compte.role === 'connecte') {
      return (
        <button type="button" disabled={occupe} onClick={() => changerRole(compte, 'membre')} className="admin-btn-primaire">
          Ajouter au club
        </button>
      )
    }
    if (compte.role === 'membre') {
      return (
        <button type="button" disabled={occupe} onClick={() => changerRole(compte, 'connecte')} className="admin-btn-danger">
          Retirer du club
        </button>
      )
    }
    return null
  }

  return (
    <div className="bg-black min-h-screen">
      <div className="admin-page max-w-4xl mx-auto p-4">
        <div className="relative overflow-hidden rounded-lg mb-6">
          <div className="absolute inset-0 motif-damier2"></div>
          <h1 className="relative z-10 text-center text-3xl font-bold text-heading p-4">
            <mark className="StitreB">Membres du club</mark>
          </h1>
        </div>

        <p className="admin-texte-discret mb-4">
          {estAdmin
            ? 'Administrateur : tu peux ajouter des membres, nommer des présidents et des administrateurs, ou retirer un statut.'
            : 'Président : tu peux ajouter des comptes comme membres du club, ou les retirer.'}{' '}
          Les membres lisent les tournois, les ressources (études comprises) et les événements.
        </p>

        {message && (
          <p role={message.erreur ? 'alert' : 'status'} className={message.erreur ? 'mb-4 text-sm bg-danger/10 text-danger border border-danger/30 rounded p-2' : 'admin-message'}>
            {message.texte}
          </p>
        )}
        {erreur && (
          <p role="alert" className="mb-4 text-sm bg-danger/10 text-danger border border-danger/30 rounded p-2">{erreur}</p>
        )}

        <section className="mb-8">
          <h2 className="admin-sous-titre">Demandes d'adhésion</h2>
          {chargement ? (
            <p className="admin-texte-discret">Chargement…</p>
          ) : enAttente.length === 0 ? (
            <p className="admin-texte-discret">Aucune demande en attente</p>
          ) : (
            enAttente.map((d) => (
              <div key={d.id} className="admin-carte mb-2 flex flex-wrap justify-between items-center gap-2">
                <span className="text-admin-text">
                  <strong>{d.nom || 'Compte sans nom'}</strong> demande à devenir membre
                  <span className="admin-texte-discret"> · le {dateCourte(d.created_at)}</span>
                </span>
                <span className="flex gap-2">
                  <button type="button" disabled={enCours === `demande-${d.id}`} onClick={() => repondre(d, true)} className="admin-btn-primaire">
                    Accepter
                  </button>
                  <button type="button" disabled={enCours === `demande-${d.id}`} onClick={() => repondre(d, false)} className="admin-btn-danger">
                    Refuser
                  </button>
                </span>
              </div>
            ))
          )}

          {traitees.length > 0 && (
            <details className="mt-3">
              <summary className="admin-texte-discret cursor-pointer">Demandes traitées ({traitees.length})</summary>
              <ul className="mt-2 text-sm">
                {traitees.map((d) => (
                  <li key={d.id} className="admin-ligne flex flex-wrap justify-between gap-2">
                    <span>{d.nom || 'Compte sans nom'}</span>
                    <span className="admin-texte-discret">
                      {LIBELLES_DEMANDE[d.statut]} le {dateCourte(d.traitee_le)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section>
          <h2 className="admin-sous-titre">Comptes ({comptes.length})</h2>
          <div className="flex flex-wrap gap-2 mb-3">
            <input
              type="search"
              placeholder="Rechercher un nom…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              className="admin-input flex-1 min-w-48"
            />
            <select value={filtre} onChange={(e) => setFiltre(e.target.value)} className="admin-input" aria-label="Filtrer par statut">
              <option value="tous">Tous les statuts</option>
              {STATUTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.libelle} ({comptes.filter((c) => c.role === s.id).length})
                </option>
              ))}
            </select>
          </div>

          {!chargement && comptesAffiches.length === 0 && <p className="admin-texte-discret">Aucun compte</p>}
          {comptesAffiches.map((c) => (
            <div key={c.id} className="admin-ligne flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-admin-text">{c.nom || 'Compte sans nom'}</span>
                <Badge role={c.role} />
              </span>
              {actions(c)}
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
