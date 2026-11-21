import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { DndContext, useDraggable, useDroppable, useSensor, useSensors, PointerSensor } from '@dnd-kit/core'
import html2canvas from 'html2canvas'
const TAILLE_CASE = 24 // pixels par unité de grille

  function dimensionsEffectives(table) {
  const permute = table.rotation === 90 || table.rotation === 270
  return permute
    ? { largeur: table.longueur, longueur: table.largeur }
    : { largeur: table.largeur, longueur: table.longueur }
}

export default function Plan_de_Table() {

  const [evenements, setEvenements] = useState([])
  const [evenementId, setEvenementId] = useState(null)
  const [nouvelEvenement, setNouvelEvenement] = useState('')

  const [modeles, setModeles] = useState([])
  const [menuModelesOuvert, setMenuModelesOuvert] = useState(false)
  const [modeleLargeurInput, setModeleLargeurInput] = useState(4)
  const [modeleLongueurInput, setModeleLongueurInput] = useState(2)
  const [modeleQuantiteInput, setModeleQuantiteInput] = useState(5)

  const refPlan = useRef(null)
  const [exportEnCours, setExportEnCours] = useState(false)

  const [menuParticipantsOuvert, setMenuParticipantsOuvert] = useState(false)
  const [participantEnEdition, setParticipantEnEdition] = useState(null)
  const [editPrenom, setEditPrenom] = useState('')
  const [editNom, setEditNom] = useState('')
  const [editProfession, setEditProfession] = useState('')

  const [sidebarOuvert, setSidebarOuvert] = useState(true)


  const [participants, setParticipants] = useState([])
  const [prenomInput, setPrenomInput] = useState('')
  const [nomInput, setNomInput] = useState('')
  const [professionInput, setProfessionInput] = useState('')

  const [placements, setPlacements] = useState([])

  const [cartes, setCartes] = useState([])
  const [carteId, setCarteId] = useState(null)
  // Carte sélectionnée, déduite de la liste : pas d'état séparé à resynchroniser.
  const carte = cartes.find((c) => c.id === carteId) || null

  const [nomCarteInput, setNomCarteInput] = useState('Jour 1')
  const [largeurInput, setLargeurInput] = useState(20)
  const [longueurInput, setLongueurInput] = useState(15)

  const [zoom, setZoom] = useState(1)
  const [erreur, setErreur] = useState(null)
 

  const [tables, setTables] = useState([])
  const [largeurTableInput, setLargeurTableInput] = useState(4)
  const [longueurTableInput, setLongueurTableInput] = useState(2)
  const [tableSelectionneeId, setTableSelectionneeId] = useState(null)
  const sensors = useSensors(
  useSensor(PointerSensor, {
    activationConstraint: {
      distance: 8 // pixels à parcourir avant de considérer que c'est un drag
    }
  })
)

  // --- Chargements ------------------------------------------------------------------------
  // Chaînes de promesses mémorisées (useCallback) : les effets ci-dessous les relancent quand
  // l'événement ou la carte change, et la règle react-hooks/set-state-in-effect est respectée
  // (aucun setState synchrone dans un effet). Les listes sont vidées dans changerEvenement /
  // changerCarte, au moment du choix, plutôt que dans les effets.

  const chargerCartes = useCallback(() => {
    return supabase
      .from('pt_map')
      .select('*')
      .eq('evenement_id', evenementId)
      .order('nom')
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return }
        setCartes(data || [])
        if (data && data.length > 0) setCarteId(data[0].id)
      })
  }, [evenementId])

  const chargerParticipants = useCallback(() => {
    return supabase
      .from('pt_participant')
      .select('*')
      .eq('evenement_id', evenementId)
      .order('nom')
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return }
        setParticipants(data || [])
      })
  }, [evenementId])

  const chargerTables = useCallback(() => {
    return supabase
      .from('pt_table')
      .select('*')
      .eq('map_id', carte.id)
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return }
        setTables(data || [])
      })
  }, [carte])

  const chargerPlacements = useCallback(() => {
    const requete = tables.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from('pt_placement')
          .select('*, pt_participant(*)')
          .in('table_id', tables.map((t) => t.id))
    return requete.then(({ data, error }) => {
      if (error) { setErreur(error.message); return }
      setPlacements(data || [])
    })
  }, [tables])

  const chargerModeles = useCallback(() => {
    return supabase
      .from('pt_modele_table')
      .select('*')
      .eq('map_id', carte.id)
      .order('largeur')
      .then(({ data, error }) => {
        if (error) { setErreur(error.message); return }
        setModeles(data || [])
      })
  }, [carte])

  useEffect(() => { chargerEvenements() }, [])

  useEffect(() => {
    if (evenementId) {
      chargerCartes()
      chargerParticipants()
    }
  }, [evenementId, chargerCartes, chargerParticipants])

  useEffect(() => {
    if (carte) {
      chargerTables()
      chargerModeles()
    }
  }, [carte, chargerTables, chargerModeles])

  useEffect(() => {
    if (carte) chargerPlacements()
  }, [carte, chargerPlacements])

  // Changer d'événement repart d'une sélection vide (la première carte est choisie au chargement).
  function changerEvenement(id) {
    setEvenementId(id)
    setCarteId(null)
    setCartes([])
    setParticipants([])
    viderCarte()
  }

  function changerCarte(id) {
    setCarteId(id)
    if (!id) viderCarte()
  }

  function viderCarte() {
    setTables([])
    setPlacements([])
    setModeles([])
  }

  // Les champs largeur / longueur reprennent la taille de la carte quand elle change
  // (ajustement pendant le rendu, motif recommandé par React plutôt qu'un effet).
  const [carteDesChamps, setCarteDesChamps] = useState(null)
  if (carte !== carteDesChamps) {
    setCarteDesChamps(carte)
    if (carte) {
      setLargeurInput(carte.largeur_map)
      setLongueurInput(carte.longueur_map)
    }
  }

  async function creerParticipant() {
    if (!prenomInput.trim() || !nomInput.trim()) return
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_participant')
      .insert({
        evenement_id: evenementId,
        prenom: prenomInput.trim(),
        nom: nomInput.trim(),
        profession: professionInput.trim() || null
      })
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    setPrenomInput('')
    setNomInput('')
    setProfessionInput('')
    setParticipants((prev) => [...prev, data].sort((a, b) => a.nom.localeCompare(b.nom)))
  }

  async function assignerParticipant(tableId, participantId) {
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_placement')
      .insert({ table_id: tableId, participant_id: participantId })
      .select('*, pt_participant(*)')
      .single()
    if (error) { setErreur(error.message); return }
    setPlacements((prev) => [...prev, data])
  }

  async function retirerPlacement(placementId) {
    setErreur(null)
    const { error } = await supabase.from('pt_placement').delete().eq('id', placementId)
    if (error) { setErreur(error.message); return }
    setPlacements((prev) => prev.filter((p) => p.id !== placementId))
  }

  async function changerStatut(table, nouveauStatut) {
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_table')
      .update({ statut: nouveauStatut })
      .eq('id', table.id)
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    setTables((prev) => prev.map((t) => (t.id === data.id ? data : t)))
  }

    async function ajouterTable() {
        const largeur = parseInt(largeurTableInput, 10)
        const longueur = parseInt(longueurTableInput, 10)
        if (!carte || !largeur || !longueur || largeur < 1 || longueur < 1) return
        setErreur(null)

        const { data, error } = await supabase
            .from('pt_table')
            .insert({
            map_id: carte.id,
            largeur,
            longueur,
            x: 0,
            y: 0,
            rotation: 0,
            statut: 'vide'
            })
            .select()
            .single()

        if (error) { setErreur(error.message); return }
        setTables((prev) => [...prev, data])
        }

    
        async function exporterImage() {
            if (!refPlan.current || !carte) return
            setExportEnCours(true)
            setErreur(null)

            try {
              // Ferme toute popover ouverte avant la capture pour ne pas la voir sur l'image
              setTableSelectionneeId(null)
              await new Promise((resolve) => setTimeout(resolve, 50)) // laisse React re-render sans la popover

              const canvas = await html2canvas(refPlan.current, {
                backgroundColor: '#ffffff',
                scale: 2 // meilleure résolution
              })

              const lien = document.createElement('a')
              lien.download = `plan-${carte.nom.replace(/\s+/g, '-')}.png`
              lien.href = canvas.toDataURL('image/png')
              lien.click()
            } catch (e) {
              setErreur("Erreur lors de l'export : " + e.message)
            } finally {
              setExportEnCours(false)
            }
          }

   function ouvrirEdition(participant) {
    setParticipantEnEdition(participant.id)
    setEditPrenom(participant.prenom)
    setEditNom(participant.nom)
    setEditProfession(participant.profession || '')
    }

  function annulerEdition() {
    setParticipantEnEdition(null)
  }

  async function sauvegarderParticipant(id) {
    if (!editPrenom.trim() || !editNom.trim()) return
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_participant')
      .update({
        prenom: editPrenom.trim(),
        nom: editNom.trim(),
        profession: editProfession.trim() || null
      })
      .eq('id', id)
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? data : p)).sort((a, b) => a.nom.localeCompare(b.nom))
    )
    setParticipantEnEdition(null)
  }

  async function supprimerParticipant(id) {
    setErreur(null)
    const { error } = await supabase.from('pt_participant').delete().eq('id', id)
    if (error) { setErreur(error.message); return }
    setParticipants((prev) => prev.filter((p) => p.id !== id))
    setPlacements((prev) => prev.filter((pl) => pl.participant_id !== id))
  }     
   function couleurTable(table, nbParticipants) {
      if (table.statut === 'reflexion') return '#f97316' // orange
      if (table.statut === 'warning') return '#eab308'    // jaune
      return nbParticipants > 0 ? '#22c55e' : '#ef4444'    // vert / rouge
    }

  async function chargerEvenements() {
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_evenement')
      .select('*')
      .order('nom')
    if (error) { setErreur(error.message); return }
    setEvenements(data || [])
  }

  async function creerEvenement() {
    if (!nouvelEvenement.trim()) return
    setErreur(null)
    const { data, error } = await supabase
      .from('pt_evenement')
      .insert({ nom: nouvelEvenement.trim() })
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    setNouvelEvenement('')
    await chargerEvenements()
    changerEvenement(data.id)
  }

    async function deplacerTable(id, x, y) {
        setErreur(null)
        const { data, error } = await supabase
            .from('pt_table')
            .update({ x, y })
            .eq('id', id)
            .select()
            .single()

        if (error) { setErreur(error.message); return }
        setTables((prev) => prev.map((t) => (t.id === id ? data : t)))
        }

    function gererFinDrag(event, tailleCasePx) {
        const { active,over, delta } = event
        const type = active.data.current?.type

         if (type === 'persona') {
          if (!over) return
          const tableId = over.data.current?.tableId
          if (!tableId) return
          assignerParticipant(tableId, active.data.current.participantId)
          return
        }



        const table = tables.find((t) => t.id === active.id)
        if (!table) return

        const dim = dimensionsEffectives(table)
        const deltaXCases = delta.x / tailleCasePx
        const deltaYCases = delta.y / tailleCasePx

        let nouveauX = Math.round(table.x + deltaXCases)
        let nouveauY = Math.round(table.y + deltaYCases)

        // Empêcher de sortir de la carte
        nouveauX = Math.max(0, Math.min(nouveauX, carte.largeur_map - dim.largeur))
        nouveauY = Math.max(0, Math.min(nouveauY, carte.longueur_map - dim.longueur))

        deplacerTable(table.id, nouveauX, nouveauY)
    }

    

  async function creerCarte() {
    const largeur = parseInt(largeurInput, 10)
    const longueur = parseInt(longueurInput, 10)
    if (!nomCarteInput.trim() || !largeur || !longueur || largeur < 1 || longueur < 1) return
    setErreur(null)

    const { data, error } = await supabase
      .from('pt_map')
      .insert({
        evenement_id: evenementId,
        nom: nomCarteInput.trim(),
        largeur_map: largeur,
        longueur_map: longueur
      })
      .select()
      .single()

    if (error) { setErreur(error.message); return }
    await chargerCartes()
    setCarteId(data.id)
  }

  async function majTailleCarte() {
    if (!carte) return
    const largeur = parseInt(largeurInput, 10)
    const longueur = parseInt(longueurInput, 10)
    if (!largeur || !longueur || largeur < 1 || longueur < 1) return
    setErreur(null)

    const { data, error } = await supabase
      .from('pt_map')
      .update({ largeur_map: largeur, longueur_map: longueur })
      .eq('id', carte.id)
      .select()
      .single()

    if (error) { setErreur(error.message); return }
    setCartes((prev) => prev.map((c) => (c.id === data.id ? data : c)))
  }


async function creerModele() {
  const largeur = parseInt(modeleLargeurInput, 10)
  const longueur = parseInt(modeleLongueurInput, 10)
  const quantite = parseInt(modeleQuantiteInput, 10)
  if (!carte || !largeur || !longueur || largeur < 1 || longueur < 1 || quantite < 1) return
  setErreur(null)
  const { data, error } = await supabase
    .from('pt_modele_table')
    .insert({ map_id: carte.id, largeur, longueur, quantite_disponible: quantite })
    .select()
    .single()
  if (error) { setErreur(error.message); return }
  setModeles((prev) => [...prev, data])
}

async function dupliquerCarte(carteSource, nouveauNom) {
  if (!nouveauNom.trim()) return
  setErreur(null)

  const { data: nouvelleCarte, error: erreurCarte } = await supabase
    .from('pt_map')
    .insert({
      evenement_id: carteSource.evenement_id,
      nom: nouveauNom.trim(),
      largeur_map: carteSource.largeur_map,
      longueur_map: carteSource.longueur_map,
      configuration: carteSource.configuration
    })
    .select()
    .single()
  if (erreurCarte) { setErreur(erreurCarte.message); return }

  const { data: modelesSource } = await supabase
    .from('pt_modele_table').select('*').eq('map_id', carteSource.id)
  const { data: tablesSource } = await supabase
    .from('pt_table').select('*').eq('map_id', carteSource.id)

  const idsTablesSource = (tablesSource || []).map((t) => t.id)
  const { data: placementsSource } = idsTablesSource.length > 0
    ? await supabase.from('pt_placement').select('*').in('table_id', idsTablesSource)
    : { data: [] }

  const mappingModeles = {}
  for (const m of modelesSource || []) {
    const { data: nouveauModele, error } = await supabase
      .from('pt_modele_table')
      .insert({
        map_id: nouvelleCarte.id,
        largeur: m.largeur,
        longueur: m.longueur,
        quantite_disponible: m.quantite_disponible
      })
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    mappingModeles[m.id] = nouveauModele.id
  }

  const mappingTables = {}
  for (const t of tablesSource || []) {
    const { data: nouvelleTable, error } = await supabase
      .from('pt_table')
      .insert({
        map_id: nouvelleCarte.id,
        modele_id: t.modele_id ? (mappingModeles[t.modele_id] || null) : null,
        largeur: t.largeur,
        longueur: t.longueur,
        x: t.x,
        y: t.y,
        rotation: t.rotation,
        statut: t.statut
      })
      .select()
      .single()
    if (error) { setErreur(error.message); return }
    mappingTables[t.id] = nouvelleTable.id
  }

  for (const p of placementsSource || []) {
    const nouveauTableId = mappingTables[p.table_id]
    if (!nouveauTableId) continue
    const { error } = await supabase
      .from('pt_placement')
      .insert({ table_id: nouveauTableId, participant_id: p.participant_id })
    if (error) { setErreur(error.message); return }
  }

  await chargerCartes()
  setCarteId(nouvelleCarte.id)
}


async function poserTableDepuisModele(modele) {
  if (modele.quantite_disponible <= 0) return
  setErreur(null)

  const { data: nouvelleTable, error: erreurTable } = await supabase
    .from('pt_table')
    .insert({
      map_id: carte.id,
      modele_id: modele.id,
      largeur: modele.largeur,
      longueur: modele.longueur,
      x: 0,
      y: 0,
      rotation: 0,
      statut: 'vide'
    })
    .select()
    .single()

  if (erreurTable) { setErreur(erreurTable.message); return }

  const { data: modeleMaj, error: erreurModele } = await supabase
    .from('pt_modele_table')
    .update({ quantite_disponible: modele.quantite_disponible - 1 })
    .eq('id', modele.id)
    .select()
    .single()

  if (erreurModele) { setErreur(erreurModele.message); return }

  setTables((prev) => [...prev, nouvelleTable])
  setModeles((prev) => prev.map((m) => (m.id === modeleMaj.id ? modeleMaj : m)))
}

async function supprimerTable(id) {
  setErreur(null)
  const table = tables.find((t) => t.id === id)

  const { error } = await supabase.from('pt_table').delete().eq('id', id)
  if (error) { setErreur(error.message); return }
  setTables((prev) => prev.filter((t) => t.id !== id))
  if (tableSelectionneeId === id) setTableSelectionneeId(null)

  if (table?.modele_id) {
    const modele = modeles.find((m) => m.id === table.modele_id)
    if (modele) {
      const { data, error: erreurRestock } = await supabase
        .from('pt_modele_table')
        .update({ quantite_disponible: modele.quantite_disponible + 1 })
        .eq('id', modele.id)
        .select()
        .single()
      if (!erreurRestock) {
        setModeles((prev) => prev.map((m) => (m.id === data.id ? data : m)))
      }
    }
  }
}

async function pivoterTable(table) {
  setErreur(null)
  const nouvelleRotation = (table.rotation + 90) % 360
  const dimApres = dimensionsEffectives({ ...table, rotation: nouvelleRotation })

  // Reclamp la position si la nouvelle empreinte dépasse les bords de la carte
  const nouveauX = Math.max(0, Math.min(table.x, carte.largeur_map - dimApres.largeur))
  const nouveauY = Math.max(0, Math.min(table.y, carte.longueur_map - dimApres.longueur))

  const { data, error } = await supabase
    .from('pt_table')
    .update({ rotation: nouvelleRotation, x: nouveauX, y: nouveauY })
    .eq('id', table.id)
    .select()
    .single()

  if (error) { setErreur(error.message); return }
  setTables((prev) => prev.map((t) => (t.id === data.id ? data : t)))
}

  useEffect(() => {
  function gererClicExterieur(e) {
    if (!e.target.closest('.popover-table') && !e.target.closest('.table-draggable')) {
      setTableSelectionneeId(null)
    }
  }
  document.addEventListener('mousedown', gererClicExterieur)
  return () => document.removeEventListener('mousedown', gererClicExterieur)
}, [])

const largeurPx = carte ? carte.largeur_map * TAILLE_CASE * zoom : 0
const hauteurPx = carte ? carte.longueur_map * TAILLE_CASE * zoom : 0

  return (
     <div className="p-4 max-w-7xl mx-auto flex gap-4">

            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-display font-bold mb-4">Plan de table</h1>
              <h1 className="text-lg font-display font-bold ">Conferences</h1>

              {erreur && (
                <div className="bg-red-100 text-red-700 text-sm px-3 py-2 rounded mb-4">
                  Erreur : {erreur}
                  
                </div>
              )}

              {/* Sélection / création d'événement */}
              <div className="flex flex-wrap gap-2 items-center mb-4">
                <select
                  value={evenementId || ''}
                  onChange={(e) => changerEvenement(e.target.value || null)}
                  className="border rounded px-2 py-1 text-sm"
                >
                  <option value="">— Choisir un événement —</option>
                  {evenements.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.nom}</option>
                  ))}
                </select>

                <input
                  type="text"
                  value={nouvelEvenement}
                  onChange={(e) => setNouvelEvenement(e.target.value)}
                  placeholder="Nom du nouvel événement"
                  className="border rounded px-2 py-1 text-sm"
                />
                <div className='w-full'/>
                <button
                  onClick={creerEvenement}
                  className="bg-primary text-white text-sm px-3 py-1 rounded"
                >
                  Créer
                </button>
              </div>

              {evenementId && (
                <>
                  <h1 className="text-lg font-display font-bold "> Versions</h1>
                  {/* Sélection de carte */}
                  <div className="flex flex-wrap gap-2 items-center mb-4">
                    <select
                      value={carteId || ''}
                      onChange={(e) => changerCarte(e.target.value || null)}
                      className="border rounded px-2 py-1 text-sm"
                    >
                      <option value="">— Choisir une carte —</option>
                      {cartes.map((c) => (
                        <option key={c.id} value={c.id}>{c.nom}</option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={nomCarteInput}
                      onChange={(e) => setNomCarteInput(e.target.value)}
                      placeholder="Nom (ex: Jour 1)"
                      className="border rounded px-2 py-1 text-sm w-32"
                    />
                    
                    
                      <h1 className="text-lg font-display font-bold w-full"> Dimensions de la salle </h1>
                    
                   <div className="flex items-center">
                      <input
                        type="number"
                        value={largeurInput}
                        onChange={(e) => setLargeurInput(e.target.value)}
                        className="border rounded-l px-2 py-1 w-20 text-sm"
                      />
                      <span className="border border-l-0 rounded-r px-2 py-1 text-sm bg-gray-100">
                        m
                      </span>
                    </div>
                    <div className="flex items-center">
                      <input
                        type="number"
                        min="1"
                        value={longueurInput}
                        onChange={(e) => setLongueurInput(e.target.value)}
                        className="border rounded-l px-2 py-1 w-20 text-sm"
                        title="Longueur (cases)"
                      />
                      <span className="border border-l-0 rounded-r px-2 py-1 text-sm bg-gray-100">
                        m
                      </span>
                      </div>
                    
                      <div className="w-full" />
                      <h1 className="text-lg font-display font-bold w-full"> Redimensionner la taille de la salle actuel ou créer une nouvelle version </h1>
                    <button
                      onClick={creerCarte}
                      className="bg-primary text-white text-sm px-3 py-1 rounded"
                    >
                      Nouvelle carte
                    </button>
                     

                    {carte && (
                      <button
                        onClick={majTailleCarte}
                        className="border text-sm px-3 py-1 rounded"
                      >
                        Redimensionner "{carte.nom}"
                      </button>
                    )}

                     <div className="w-full" />
                      <h1 className="text-lg font-display font-bold w-full"> Duplique la carte </h1>
                    <button
                      onClick={() => carte && dupliquerCarte(carte, nomCarteInput)}
                      disabled={!carte}
                      className="border text-sm px-3 py-1 rounded disabled:opacity-40"
                    >
                      Dupliquer "{carte?.nom || '...'}"
                    </button>

                    
                      <div className="w-full" />
                      <h1 className='text-lg font-display font-bold w-full'>Photo plan</h1>

                    <button
                        onClick={exporterImage}
                        disabled={!carte || exportEnCours}
                        className="border text-sm px-3 py-1 rounded disabled:opacity-40"
                      >
                        {exportEnCours ? 'Export...' : '📷 Exporter en image'}
                      </button>
                      <div className="w-full" />
                      <h1 className="text-lg font-display font-bold w-full"> Menu table </h1>
                      


                    {carte && (
                        <div className="flex flex-wrap gap-2 items-center mb-4">
                            <label className="text-base">
                            largeur
                            <input
                                type="number"
                                min="1"
                                value={largeurTableInput}
                                onChange={(e) => setLargeurTableInput(e.target.value)}
                                className="border rounded px-2 py-1 ml-2 w-16 text-sm"
                            />
                            </label>
                            <label className="text-base">
                            longueur
                            <input
                                type="number"
                                min="1"
                                value={longueurTableInput}
                                onChange={(e) => setLongueurTableInput(e.target.value)}
                                className="border rounded px-2 py-1 ml-2 w-16 text-sm"
                            />
                            </label>
                            <div className="w-full" />
                            <button
                            onClick={ajouterTable}
                            className="bg-primary text-white text-sm px-3 py-1 rounded"
                            >
                            Ajouter une table
                            </button>

                            <button
                              onClick={() => setMenuModelesOuvert(true)}
                              className="border text-sm px-3 py-1 rounded"
                            >
                              Modèles de table
                            </button>

                           
                        </div>
                        )}

                    {carte && (
                      <div className="flex items-center gap-2 ml-auto">
                        <button onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))} className="border rounded px-2 text-sm">-</button>
                        <span className="text-sm">{Math.round(zoom * 100)}%</span>
                        <button onClick={() => setZoom((z) => Math.min(3, z + 0.25))} className="border rounded px-2 text-sm">+</button>
                      </div>
                    )}
                  </div>

                  {evenementId && (
                    <div className="flex flex-wrap gap-2 items-center mb-4 border-t pt-3">
                      <input
                        type="text"
                        value={prenomInput}
                        onChange={(e) => setPrenomInput(e.target.value)}
                        placeholder="Prénom"
                        className="border rounded px-2 py-1 text-sm w-28"
                      />
                      <input
                        type="text"
                        value={nomInput}
                        onChange={(e) => setNomInput(e.target.value)}
                        placeholder="Nom"
                        className="border rounded px-2 py-1 text-sm w-28"
                      />
                      <input
                        type="text"
                        value={professionInput}
                        onChange={(e) => setProfessionInput(e.target.value)}
                        placeholder="Profession"
                        className="border rounded px-2 py-1 text-sm w-28"
                      />
                      <button
                        onClick={creerParticipant}
                        className="bg-primary text-white text-sm px-3 py-1 rounded"
                      >
                        Ajouter un participant
                      </button>
                      <button
                        onClick={() => setMenuParticipantsOuvert(true)}
                        className="border text-sm px-3 py-1 rounded"
                      >
                        Gérer les participants
                      </button>
                      <span className="text-xs text-nav-text opacity-60">
                        {participants.length} participant{participants.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  )}

                  {menuModelesOuvert && (
                        <div
                          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
                          onClick={() => setMenuModelesOuvert(false)}
                        >
                          <div
                            className="bg-white rounded shadow-lg w-full max-w-md max-h-[80vh] overflow-y-auto p-4"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex justify-between items-center mb-4">
                              <h2 className="font-display font-bold text-base">Modèles de table</h2>
                              <button
                                onClick={() => setMenuModelesOuvert(false)}
                                className="text-sm opacity-60 hover:opacity-100"
                              >
                                ✕ Fermer
                              </button>
                            </div>

                            <div className="flex flex-col gap-2 mb-4">
                              {modeles.length === 0 && (
                                <p className="text-sm text-nav-text opacity-60">Aucun modèle pour cette carte.</p>
                              )}
                              {modeles.map((m) => (
                                <div key={m.id} className="flex justify-between items-center border rounded px-3 py-2">
                                  <span className="text-sm">
                                    {m.largeur} × {m.longueur} — {m.quantite_disponible} disponible{m.quantite_disponible > 1 ? 's' : ''}
                                  </span>
                                  <button
                                    onClick={() => poserTableDepuisModele(m)}
                                    disabled={m.quantite_disponible <= 0}
                                    className="text-xs px-3 py-1 rounded bg-primary text-white disabled:opacity-30 disabled:cursor-not-allowed"
                                  >
                                    + Poser sur le plan
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="border-t pt-3">
                              <p className="text-xs font-semibold mb-2">Nouveau modèle</p>
                              <div className="flex gap-2 items-center flex-wrap">
                                <input
                                  type="number" min="1" value={modeleLargeurInput}
                                  onChange={(e) => setModeleLargeurInput(e.target.value)}
                                  placeholder="Largeur" className="border rounded px-2 py-1 text-sm w-20"
                                />
                                <input
                                  type="number" min="1" value={modeleLongueurInput}
                                  onChange={(e) => setModeleLongueurInput(e.target.value)}
                                  placeholder="Longueur" className="border rounded px-2 py-1 text-sm w-20"
                                />
                                <input
                                  type="number" min="1" value={modeleQuantiteInput}
                                  onChange={(e) => setModeleQuantiteInput(e.target.value)}
                                  placeholder="Quantité" className="border rounded px-2 py-1 text-sm w-20"
                                />
                                <button onClick={creerModele} className="bg-primary text-white text-sm px-3 py-1 rounded">
                                  Créer
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                  {/* Grille SVG */}
                  {carte && (
                    <div className="border border-secondary-light rounded overflow-auto" style={{ maxHeight: '70vh' }}>
                       <DndContext sensors={sensors} onDragEnd={(e) => gererFinDrag(e, TAILLE_CASE * zoom)}>
                          <div className="flex gap-3">
                            <div className={`shrink-0 border border-secondary-light rounded p-2 transition-all overflow-visible ${sidebarOuvert ? 'w-48' : 'w-8'}`}>
                              <button
                                onClick={() => setSidebarOuvert((v) => !v)}
                                className="text-xs mb-2 w-full text-left"
                              >
                                {sidebarOuvert ? '◀ Participants' : '▶'}
                              </button>
                              {sidebarOuvert && (
                                <div className="flex flex-col gap-1 overflow-y-auto" style={{ maxHeight: '65vh' }}>
                                  {participants.map((p) => (
                                    <PersonaDraggable key={p.id} participant={p} />
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="border border-secondary-light rounded overflow-auto flex-1" style={{ maxHeight: '70vh' }}>
                              <div ref={refPlan} style={{ position: 'relative', width: largeurPx, height: hauteurPx }}>
                                <svg width={largeurPx} height={hauteurPx} style={{ position: 'absolute', top: 0, left: 0 }}>
                                  <GrilleSVG
                                    largeurCases={carte.largeur_map}
                                    longueurCases={carte.longueur_map}
                                    tailleCase={TAILLE_CASE * zoom}
                                  />
                                </svg>

                                {tables.map((table) => {
                                  const placementsTable = placements.filter((p) => p.table_id === table.id)
                                  return (
                                    <TableDraggable
                                      key={table.id}
                                      table={table}
                                      tailleCasePx={TAILLE_CASE * zoom}
                                      selectionnee={tableSelectionneeId === table.id}
                                      onSelect={setTableSelectionneeId}
                                      onChangerStatut={changerStatut}
                                      onSupprimer={supprimerTable}
                                      onPivoter={pivoterTable}
                                      couleur={couleurTable(table, placementsTable.length)}
                                      placementsTable={placementsTable}
                                      participants={participants}
                                      onAssigner={assignerParticipant}
                                      onRetirer={retirerPlacement}
                                    />
                                  )
                                })}
                              </div>
                            </div>
                          </div>
                        </DndContext>
                    </div>
                  )}
                </>
              )}
              {menuParticipantsOuvert && (
                  <div
                    className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
                    onClick={() => setMenuParticipantsOuvert(false)}
                  >
                    <div
                      className="bg-white rounded shadow-lg w-full max-w-lg max-h-[80vh] overflow-y-auto p-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex justify-between items-center mb-4">
                        <h2 className="font-display font-bold text-base">Participants ({participants.length})</h2>
                        <button
                          onClick={() => setMenuParticipantsOuvert(false)}
                          className="text-sm opacity-60 hover:opacity-100"
                        >
                          ✕ Fermer
                        </button>
                      </div>

                      {participants.length === 0 && (
                        <p className="text-sm text-nav-text opacity-60">Aucun participant pour cet événement.</p>
                      )}

                      <div className="flex flex-col gap-2">
                        {participants.map((p) => (
                          <div key={p.id} className="border rounded p-2">
                            {participantEnEdition === p.id ? (
                              <div className="flex flex-col gap-2">
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={editPrenom}
                                    onChange={(e) => setEditPrenom(e.target.value)}
                                    placeholder="Prénom"
                                    className="border rounded px-2 py-1 text-sm flex-1"
                                  />
                                  <input
                                    type="text"
                                    value={editNom}
                                    onChange={(e) => setEditNom(e.target.value)}
                                    placeholder="Nom"
                                    className="border rounded px-2 py-1 text-sm flex-1"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={editProfession}
                                  onChange={(e) => setEditProfession(e.target.value)}
                                  placeholder="Profession"
                                  className="border rounded px-2 py-1 text-sm"
                                />
                                <div className="flex gap-2 justify-end">
                                  <button
                                    onClick={annulerEdition}
                                    className="text-xs px-3 py-1 rounded border"
                                  >
                                    Annuler
                                  </button>
                                  <button
                                    onClick={() => sauvegarderParticipant(p.id)}
                                    className="text-xs px-3 py-1 rounded bg-primary text-white"
                                  >
                                    Enregistrer
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex justify-between items-center">
                                <div className="text-sm">
                                  <span className="font-medium">{p.prenom} {p.nom}</span>
                                  {p.profession && <span className="opacity-60"> — {p.profession}</span>}
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => ouvrirEdition(p)}
                                    className="text-xs px-2 py-1 rounded border hover:bg-gray-50"
                                  >
                                    Modifier
                                  </button>
                                  <button
                                    onClick={() => supprimerParticipant(p.id)}
                                    className="text-xs px-2 py-1 rounded border border-red-400 text-red-600 hover:bg-red-50"
                                  >
                                    Supprimer
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
            </div>
         
        </div>
      )
    
}

function GrilleSVG({ largeurCases, longueurCases, tailleCase }) {
  const lignes = []

  for (let x = 0; x <= largeurCases; x++) {
    lignes.push(
      <line
        key={`v-${x}`}
        x1={x * tailleCase}
        y1={0}
        x2={x * tailleCase}
        y2={longueurCases * tailleCase}
        stroke="#d1d5db"
        strokeWidth={1}
      />
    )
  }

  for (let y = 0; y <= longueurCases; y++) {
    lignes.push(
      <line
        key={`h-${y}`}
        x1={0}
        y1={y * tailleCase}
        x2={largeurCases * tailleCase}
        y2={y * tailleCase}
        stroke="#d1d5db"
        strokeWidth={1}
      />
    )
  }

  return <>{lignes}</>
}




function PersonaDraggable({ participant }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `persona-${participant.id}`,
    data: { type: 'persona', participantId: participant.id }
  })

  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.4 : 1,
    touchAction: 'none',
    cursor: 'grab'
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="flex items-center gap-2 border rounded px-2 py-1 text-xs bg-white select-none"
    >
      <div className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-[10px] font-bold shrink-0">
        {participant.prenom[0]}{participant.nom[0]}
      </div>
      <span className="truncate">{participant.prenom} {participant.nom}</span>
    </div>
  )
}

function TableDraggable({
      table, tailleCasePx, selectionnee, onSelect, couleur, onPivoter, onSupprimer,
      onChangerStatut,
      placementsTable, participants, onAssigner, onRetirer
    }) {
      const { attributes, listeners, setNodeRef: setDragRef, transform } = useDraggable({
        id: table.id,
        data: { type: 'table' }
      })
      const { setNodeRef: setDropRef, isOver } = useDroppable({
        id: `drop-${table.id}`,
        data: { type: 'table-drop', tableId: table.id }
      })
      const setRefs = (node) => { setDragRef(node); setDropRef(node) }

      const [recherche, setRecherche] = useState('')
      const dim = dimensionsEffectives(table)

      const style = {
        position: 'absolute',
        left: table.x * tailleCasePx,
        top: table.y * tailleCasePx,
        width: dim.largeur * tailleCasePx,
        height: dim.longueur * tailleCasePx,
        backgroundColor: couleur,
        border: isOver ? '3px dashed #2563eb' : (selectionnee ? '3px solid #000' : '1px solid #374151'),
        boxSizing: 'border-box',
        cursor: 'grab',
        touchAction: 'none',
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '10px',
        color: '#111',
        padding: '2px',
        textAlign: 'center',
        userSelect: 'none',
        overflow: 'visible'
      }

      const idsDejaAssignes = placementsTable.map((p) => p.participant_id)
      const participantsDisponibles = participants.filter(
        (p) => !idsDejaAssignes.includes(p.id) &&
          `${p.prenom} ${p.nom}`.toLowerCase().includes(recherche.toLowerCase())
      )

      return (
        <div
          ref={setRefs}
          style={style}
          className="table-draggable"
          onClick={() => onSelect(table.id)}
          {...listeners}
          {...attributes}
        >
      {/* reste du contenu inchangé : affichage participants + popover */}
      {placementsTable.length === 0 ? (
        <span>{dim.largeur}×{dim.longueur}</span>
      ) : (
        placementsTable.map((p) => (
          <div key={p.id} style={{ lineHeight: 1.2 }}>
            {p.pt_participant.prenom}
            {p.pt_participant.profession && (
              <div style={{ fontSize: '12px', opacity: 0.8 }}>{p.pt_participant.profession}</div>
            )}
          </div>
        ))
      )}

      {selectionnee && (
        <div
          className="popover-table"
          style={{
            position: 'absolute', top: '100%', left: 0, marginTop: '4px', width: '220px',
            background: 'white', border: '1px solid #d1d5db', borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)', padding: '10px', zIndex: 20, cursor: 'default'
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold">Table</span>
            <button onClick={() => onSelect(null)} className="text-xs opacity-60 hover:opacity-100">✕</button>
          </div>

          <div className="text-xs space-y-1 mb-3">
            <p>{dim.largeur} × {dim.longueur} — Rotation : {table.rotation}°</p>
          </div>

          <button
            onClick={() => onPivoter(table)}
            className="border rounded px-2 py-1 text-xs hover:bg-gray-50 w-full mb-2"
          >
            ⟳ Pivoter (90°)
          </button>

          <div className="flex gap-1 mb-2">
          <button
            onClick={() => onChangerStatut(table, table.statut === 'reflexion' ? 'vide' : 'reflexion')}
            className={`flex-1 text-xs rounded px-2 py-1 border ${
              table.statut === 'reflexion' ? 'bg-orange-500 text-white border-orange-500' : 'hover:bg-gray-50'
            }`}
          >
            🟠 Réflexion
          </button>
          <button
            onClick={() => onChangerStatut(table, table.statut === 'warning' ? 'vide' : 'warning')}
            className={`flex-1 text-xs rounded px-2 py-1 border ${
              table.statut === 'warning' ? 'bg-yellow-500 text-white border-yellow-500' : 'hover:bg-gray-50'
            }`}
          >
            🟡 Volonté/zone
          </button>
        </div>

          <div className="text-xs font-semibold mb-1">Participants ({placementsTable.length})</div>
          {placementsTable.map((p) => (
            <div key={p.id} className="flex justify-between items-center text-xs mb-1">
              <span>{p.pt_participant.prenom} {p.pt_participant.nom} {p.pt_participant.profession} </span>
              <button onClick={() => onRetirer(p.id)} className="text-red-600 opacity-70 hover:opacity-100">✕</button>
            </div>
          ))}

          <input
            type="text"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un participant..."
            className="border rounded px-2 py-1 text-xs w-full mt-2 mb-1"
          />
          <div style={{ maxHeight: '100px', overflowY: 'auto' }}>
            {participantsDisponibles.slice(0, 5).map((p) => (
              <button
                key={p.id}
                onClick={() => onAssigner(table.id, p.id)}
                className="block w-full text-left text-xs px-1 py-1 hover:bg-gray-50 rounded"
              >
                + {p.prenom} {p.nom}
              </button>
            ))}
          </div>

          <button
            onClick={() => { onSupprimer(table.id); onSelect(null) }}
            className="border border-red-400 text-red-600 rounded px-2 py-1 text-xs w-full mt-3"
          >
            Supprimer la table
          </button>
        </div>
      )}
    </div>
  )
}