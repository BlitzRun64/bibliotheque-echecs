// Éléments communs aux onglets de la page Préférences.

// Titre d'un réglage, suivi d'un trait qui va jusqu'au bord du panneau.
export function TitreReglage({ id, children }) {
  return (
    <h3 id={id} className="flex items-center gap-4 text-lg text-text mb-3">
      {children}
      <span aria-hidden="true" className="h-px flex-1 bg-primary/30"></span>
    </h3>
  )
}

// Choix parmi quelques options, côte à côte (boutons radio habillés : flèches du clavier comprises).
export function ChoixSegmente({ nom, idTitre, options, valeur, onChange }) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={idTitre}
      className="grid gap-1 rounded-bouton border border-secondary-light/30 bg-surface-alt p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const choisi = option.id === valeur
        return (
          <label
            key={option.id}
            className={`cursor-pointer rounded-md px-3 py-2.5 text-center text-sm transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-light ${
              choisi
                ? 'bg-primary text-text-inverse font-semibold shadow-bouton'
                : 'text-text-muted hover:bg-primary/10 hover:text-primary'
            }`}
          >
            <input
              type="radio"
              name={nom}
              value={option.id}
              checked={choisi}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.libelle}
          </label>
        )
      })}
    </div>
  )
}
