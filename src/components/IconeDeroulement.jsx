// Illustration animée des boutons plier/déplier : un livre qui s'ouvre sur une rose.
// Planche public/image/Boutons/Deroulement/deroulement.png : 4 images de 64 px, du livre fermé au livre ouvert.
// L'animation est une transition CSS par paliers (voir .icone-deroulement dans index.css),
// elle se joue donc dans les deux sens, même si on clique pendant qu'elle tourne.
// `survol` : pour un sous-menu ouvert au survol (parent en `group`), l'icône s'ouvre avec lui.
export default function IconeDeroulement({ ouvert = false, taille = 28, survol = false, className = '' }) {
  return (<span aria-hidden="true" data-ouvert={ouvert}
      className={`icone-deroulement ${survol ? 'icone-deroulement-survol' : ''} ${className}`}
      style={{ '--taille': `${taille}px` }}
    />
  )
}
