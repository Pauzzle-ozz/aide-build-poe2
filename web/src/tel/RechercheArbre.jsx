// Téléphone : la recherche dans l'arbre tient dans un bouton, et s'ouvre sur toute la largeur quand on s'en sert.
import { useEffect, useRef, useState } from 'react';
import Icone from '../components/Icone.jsx';
import { useRetour } from './retour.jsx';

export default function RechercheArbre({ search, setSearch, highlight, setHighlight }) {
  const [ouverte, setOuverte] = useState(false);
  const champ = useRef(null);
  const fermer = () => {
    setSearch('');
    setOuverte(false);
  };
  useRetour(ouverte, fermer);
  useEffect(() => {
    if (ouverte) champ.current?.focus();
  }, [ouverte]);
  const eteindre = highlight && <button className="btn tree-eteindre" onClick={() => setHighlight(null)}>Effacer le surlignage</button>;
  if (!ouverte && !search) {
    return (
      <>
        <button className="btn carre tree-loupe" aria-label="Rechercher dans l'arbre" onClick={() => setOuverte(true)}><Icone nom="loupe" /></button>
        {eteindre}
      </>
    );
  }
  return (
    <>
      <form className="tree-search" role="search" onSubmit={(e) => { e.preventDefault(); champ.current?.blur(); }}>
        <Icone nom="loupe" taille={18} />
        <input ref={champ} className="input" type="search" enterKeyHint="search" aria-label="Rechercher dans l'arbre" placeholder="Critique, vie, Résolution…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="btn ghost carre" aria-label="Fermer la recherche" onClick={fermer}><Icone nom="croix" taille={18} /></button>
      </form>
      {eteindre}
    </>
  );
}
