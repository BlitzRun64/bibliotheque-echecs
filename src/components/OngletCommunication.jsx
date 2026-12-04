// Préférences › Communication. Les comptes connectés envoient une suggestion ou signalent un problème
// (300 caractères, 2 messages par semaine) ; les administrateurs voient à la place la liste des
// messages reçus, chacun dépliable, et les suppriment une fois lus. Voir supabase/communication.sql.
import { useCallback, useEffect, useState } from 'react'
import { useProfil } from '../useProfil'
import { ChoixSegmente, TitreReglage } from './Reglages'
import IconeDeroulement from './IconeDeroulement'
import {
  ENVOIS_PAR_SEMAINE,
  LONGUEUR_MAX_MESSAGE,
  RAISONS,
  chargerMesEnvois,
  envoyerMessage,
  listerMessages,
  messageErreurCommunication,
  supprimerMessage,
} from '../services/communication'

const libelleRaison = (raison) => RAISONS.find((r) => r.id === raison)?.libelle ?? raison

const COULEURS_RAISON = {
  suggestion: 'bg-primary/10 text-primary',
  probleme: 'bg-danger/10 text-danger',
}

// ----- Envoi (comptes connectés) -----

function texteEnvoisRestants(envois) {
  if (envois.restants > 0) {
    return `Tu peux encore envoyer ${envois.restants} message${envois.restants > 1 ? 's' : ''} cette semaine (${ENVOIS_PAR_SEMAINE} au maximum sur 7 jours).`
  }
  const prochain = envois.prochain_envoi
    ? new Date(envois.prochain_envoi).toLocaleString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null
  return `Tu as envoyé ${ENVOIS_PAR_SEMAINE} messages ces 7 derniers jours.${prochain ? ` Prochain envoi possible le ${prochain}.` : ''}`
}

function FormulaireMessage() {
  const [raison, setRaison] = useState(RAISONS[0].id)
  const [message, setMessage] = useState('')
  const [envois, setEnvois] = useState(null) // { restants, prochain_envoi } ; null pendant le chargement
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const [retour, setRetour] = useState(null) // { texte, erreur? }

  const chargerEnvois = useCallback(
    () =>
      chargerMesEnvois().then(({ data, error }) => {
        if (error) {
          setRetour({ texte: messageErreurCommunication(error), erreur: true })
          return
        }
        setEnvois(data)
      }),
    [],
  )

  useEffect(() => {
    chargerEnvois()
  }, [chargerEnvois])

  const limiteAtteinte = envois?.restants === 0
  const texte = message.trim()

  function envoyer(evenement) {
    evenement.preventDefault()
    setEnvoiEnCours(true)
    setRetour(null)
    envoyerMessage(raison, texte).then(({ error }) => {
      setEnvoiEnCours(false)
      if (error) {
        setRetour({ texte: messageErreurCommunication(error), erreur: true })
      } else {
        setMessage('')
        setRetour({ texte: 'Merci ! Ton message a été envoyé aux administrateurs.' })
      }
      chargerEnvois()
    })
  }

  const raisonChoisie = RAISONS.find((r) => r.id === raison) ?? RAISONS[0]

  return (
    <form onSubmit={envoyer} className="space-y-8">
      <p className="text-sm text-text-muted">
        Une idée pour améliorer le site, ou quelque chose qui ne marche pas ? Écris-le ici : seuls les
        administrateurs lisent ces messages.
      </p>

      <section aria-labelledby="titre-raison">
        <TitreReglage id="titre-raison">Type de message</TitreReglage>
        <ChoixSegmente nom="raison" idTitre="titre-raison" options={RAISONS} valeur={raison} onChange={setRaison} />
      </section>

      <section>
        <TitreReglage>
          <label htmlFor="message-communication">Message</label>
        </TitreReglage>
        <textarea
          id="message-communication"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={LONGUEUR_MAX_MESSAGE}
          rows={4}
          placeholder={raisonChoisie.exemple}
          aria-describedby="compteur-message"
          className="champ resize-y"
        />
        <p id="compteur-message" className="mt-1 text-right text-xs text-text-muted">
          {message.length} / {LONGUEUR_MAX_MESSAGE} caractères
        </p>
      </section>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-text-muted">{envois && texteEnvoisRestants(envois)}</p>
        <button
          type="submit"
          disabled={!texte || envoiEnCours || limiteAtteinte || !envois}
          className="btn btn-primary shrink-0"
        >
          {envoiEnCours ? 'Envoi…' : 'Envoyer'}
        </button>
      </div>

      {retour && (
        <p role={retour.erreur ? 'alert' : 'status'} className={`text-sm ${retour.erreur ? 'text-danger' : 'text-primary'}`}>
          {retour.texte}
        </p>
      )}
    </form>
  )
}

// ----- Messages reçus (administrateurs) -----

function MessageRecu({ message, onSupprimer }) {
  const [ouvert, setOuvert] = useState(false)
  const idContenu = `message-communication-${message.id}`

  return (
    <li className="border-b border-secondary-light/30 last:border-0">
      <button
        type="button"
        onClick={() => setOuvert(!ouvert)}
        aria-expanded={ouvert}
        aria-controls={idContenu}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-alt"
      >
        <span className="flex-1 min-w-0 flex items-center gap-2">
          <strong className="truncate">{message.nom}</strong>
          <span aria-hidden="true" className="text-text-muted">—</span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${COULEURS_RAISON[message.raison] ?? ''}`}>
            {libelleRaison(message.raison)}
          </span>
        </span>
        <IconeDeroulement ouvert={ouvert} taille={24} />
      </button>
      <div id={idContenu} className="pliable" data-ouvert={ouvert} inert={!ouvert}>
        <div>
          <div className="px-4 pb-4 space-y-3">
            <p className="text-sm whitespace-pre-line break-words">{message.message}</p>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-text-muted">
                Envoyé le{' '}
                {new Date(message.created_at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
              </p>
              <button type="button" onClick={() => onSupprimer(message)} className="btn btn-danger btn-sm">
                Supprimer
              </button>
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}

function MessagesRecus() {
  const [messages, setMessages] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')

  const charger = useCallback(
    () =>
      listerMessages().then(({ data, error }) => {
        setErreur(error ? messageErreurCommunication(error) : '')
        setMessages(data ?? [])
        setChargement(false)
      }),
    [],
  )

  useEffect(() => {
    charger()
  }, [charger])

  function supprimer(message) {
    if (!confirm(`Supprimer le message de ${message.nom} ?`)) return
    setErreur('')
    supprimerMessage(message.id).then(({ error }) => {
      if (error) {
        setErreur(messageErreurCommunication(error))
        return
      }
      setMessages((liste) => liste.filter((m) => m.id !== message.id))
    })
  }

  return (
    <section aria-labelledby="titre-messages-recus">
      <TitreReglage id="titre-messages-recus">
        Messages reçus{!chargement && ` (${messages.length})`}
      </TitreReglage>
      <p className="mb-4 text-sm text-text-muted">
        Suggestions et problèmes envoyés par les comptes connectés. Supprime un message une fois traité.
      </p>

      {erreur && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {erreur}
        </p>
      )}

      {chargement ? (
        <p className="text-sm text-text-muted">Chargement…</p>
      ) : messages.length === 0 ? (
        !erreur && <p className="text-sm text-text-muted">Aucun message pour l'instant.</p>
      ) : (
        <ul className="rounded-carte border border-secondary-light/30 overflow-hidden">
          {messages.map((m) => (
            <MessageRecu key={m.id} message={m} onSupprimer={supprimer} />
          ))}
        </ul>
      )}
    </section>
  )
}

export default function OngletCommunication() {
  const { estAdmin } = useProfil()
  return estAdmin ? <MessagesRecus /> : <FormulaireMessage />
}
