// « D'où ça vient » : ce qui agit sur une valeur, de la plus grosse part à la plus petite. Cliquer sur une source mène au
// passif dans l'arbre, à l'objet dans l'équipement ou à la gemme dans les aptitudes.
export default function GroupeSources({ groupe, build, montrer, voirObjet, voirAptitude }) {
  const chemin = (s) => {
    if (s.ids) return ["Voir dans l'arbre", () => montrer(s.ids, s.ids.length > 1 ? { zoom: 0.06 } : undefined)];
    if (s.slot) return ["Voir l'objet", () => voirObjet(s.slot)];
    const aptitude = s.gemme && build.skills.find((x) => x.gems.some((g) => g.gemId === s.gemme));
    return aptitude ? ['Voir la gemme', () => voirAptitude(aptitude.id)] : [];
  };
  return (
    <div className="provenance-groupe">
      <h3><span>{groupe.titre}</span> <b>{groupe.total}</b></h3>
      <ul>
        {groupe.sources.map((s) => {
          const [titre, voir] = chemin(s);
          const contenu = (
            <>
              <span className="provenance-nom">
                {s.nom}
                {s.nb > 1 && <span className="muted"> ×{s.nb}</span>}
                {s.precision && <span className="muted"> {s.precision}</span>}
              </span>
              <span className="provenance-part">{s.texte}</span>
            </>
          );
          return <li key={s.cle}>{voir ? <button onClick={voir} title={titre}>{contenu}</button> : <div>{contenu}</div>}</li>;
        })}
      </ul>
    </div>
  );
}
