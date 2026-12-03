// Page /droits (onglet « Droits », administrateurs seulement) : pour chaque onglet, le niveau de
// chaque statut (aucun, lecture, écriture). Chaque changement est enregistré tout de suite dans la
// table droits_onglets ; la base applique ces droits elle-même (supabase/roles_droits.sql).
import { useCallback, useEffect, useState } from 'react'
import { useProfil } from '../useProfil'
import { DROITS_PAR_DEFAUT, ONGLETS_DROITS, ROLES_REGLABLES, fusionnerDroits, libelleNiveau, libelleRole } from '../droits'
import { chargerDroits, enregistrerDroits, messageErreur } from '../services/roles'

const COULEURS_NIVEAU = {
  aucun: 'bg-danger/10 text-danger border-danger/40',
  lecture: 'bg-admin-surface text-admin-text border-admin-border',
  ecriture: 'bg-primary/10 text-primary border-primary/40',
}

export default function DroitsOnglets() {
  const { recharger } = useProfil()
  const [droits, setDroits] = useState(DROITS_PAR_DEFAUT)
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState(null) // { texte, erreur? }
  const [enregistrement, setEnregistrement] = useState(false)

  const charger = useCallback(
    () =>
      chargerDroits().then(({ data, error }) => {
        setErreur(error ? messageErreur(error) : '')
        setDroits(fusionnerDroits(data ?? []))
        setChargement(false)
      }),
    [],
  )

  useEffect(() => {
    charger()
  }, [charger])

  async function enregistrer(lignes, texteSucces) {
    setEnregistrement(true)
    setMessage(null)
    const { error } = await enregistrerDroits(lignes)
    setEnregistrement(false)
    if (error) {
      setMessage({ texte: `Non enregistré : ${messageErreur(error)}`, erreur: true })
      charger()
      return
    }
    setMessage({ texte: texteSucces })
    // Met à jour les onglets affichés partout sur le site.
    recharger()
  }

  function changer(onglet, role, niveau) {
    setDroits((d) => ({ ...d, [onglet.id]: { ...d[onglet.id], [role.id]: niveau } }))
    enregistrer(
      [{ onglet: onglet.id, role: role.id, niveau }],
      `${onglet.libelle} · ${role.libelle} : ${libelleNiveau(onglet, niveau).toLowerCase()}.`,
    )
  }

  function retablirDefauts() {
    if (!confirm('Remettre tous les droits à leurs valeurs par défaut ?')) return
    const lignes = Object.entries(DROITS_PAR_DEFAUT).flatMap(([onglet, parRole]) =>
      Object.entries(parRole).map(([role, niveau]) => ({ onglet, role, niveau })),
    )
    setDroits(fusionnerDroits())
    enregistrer(lignes, 'Droits par défaut rétablis.')
  }

  return (
    <div className="bg-black min-h-screen">
      <div className="admin-page max-w-5xl mx-auto p-4">
        <div className="relative overflow-hidden rounded-lg mb-6">
          <div className="absolute inset-0 motif-damier2"></div>
          <h1 className="relative z-10 text-center text-3xl font-bold text-heading p-4">
            <mark className="StitreB">Droits des onglets</mark>
          </h1>
        </div>

        <ul className="admin-texte-discret mb-4 list-disc pl-5 space-y-1">
          <li><strong>Aucun</strong> : l'onglet est caché et son contenu inaccessible.</li>
          <li><strong>Lecture</strong> : voir l'onglet et son contenu.</li>
          <li><strong>Écriture</strong> : voir, ajouter, modifier et supprimer. <strong>Accès</strong> : page de gestion utilisable.</li>
          <li>L'{libelleRole('admin').toLowerCase()} a toujours tous les droits. « Gérer les membres » (menu du compte) est réservé aux administrateurs et aux présidents.</li>
        </ul>

        {message && (
          <p role={message.erreur ? 'alert' : 'status'} className={message.erreur ? 'mb-4 text-sm bg-danger/10 text-danger border border-danger/30 rounded p-2' : 'admin-message'}>
            {message.texte}
          </p>
        )}
        {erreur && (
          <p role="alert" className="mb-4 text-sm bg-danger/10 text-danger border border-danger/30 rounded p-2">
            {erreur} Les valeurs affichées sont celles par défaut.
          </p>
        )}

        <div className="overflow-x-auto rounded border border-admin-border bg-admin-surface">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-admin-surface-alt text-left">
                <th scope="col" className="p-2 font-semibold">Onglet</th>
                <th scope="col" className="p-2 font-semibold whitespace-nowrap">{libelleRole('admin')}</th>
                {ROLES_REGLABLES.map((role) => (
                  <th key={role.id} scope="col" className="p-2 font-semibold whitespace-nowrap">{role.libelle}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ONGLETS_DROITS.map((onglet) => (
                <tr key={onglet.id} className="border-t border-admin-border align-top">
                  <th scope="row" className="p-2 text-left font-medium">
                    {onglet.libelle}
                    <span className="block text-xs font-normal text-admin-text-muted">{onglet.aide}</span>
                  </th>
                  <td className="p-2 text-admin-text-muted whitespace-nowrap">Tous les droits</td>
                  {ROLES_REGLABLES.map((role) => {
                    const valeur = droits[onglet.id]?.[role.id] ?? 'aucun'
                    // Une valeur posée à la main en base hors des choix prévus reste affichée.
                    const niveaux = onglet.niveaux.includes(valeur) ? onglet.niveaux : [...onglet.niveaux, valeur]
                    return (
                      <td key={role.id} className="p-2">
                        <select
                          value={valeur}
                          disabled={chargement || enregistrement || !!erreur}
                          onChange={(e) => changer(onglet, role, e.target.value)}
                          aria-label={`${onglet.libelle} : droits du statut ${role.libelle}`}
                          className={`rounded border px-2 py-1 text-sm disabled:opacity-60 ${COULEURS_NIVEAU[valeur]}`}
                        >
                          {niveaux.map((niveau) => (
                            <option key={niveau} value={niveau}>{libelleNiveau(onglet, niveau)}</option>
                          ))}
                        </select>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-right">
          <button
            type="button"
            onClick={retablirDefauts}
            disabled={chargement || enregistrement || !!erreur}
            className="admin-btn-secondaire disabled:opacity-60"
          >
            Rétablir les droits par défaut
          </button>
        </p>
      </div>
    </div>
  )
}
