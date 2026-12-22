// Rapport de migration d'un build 0.5 vers la 1.0 (S9, src/core/migration.mjs) : affiché à la première ouverture
// d'un ancien build, puis consultable depuis « Mes builds ». Les noms de passifs mènent à l'arbre.
import { useEffect, useMemo } from 'react';

const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/** Les passifs à montrer dans l'arbre : ceux qui ont changé et sont encore là, et les endroits à revoir. */
export function passifsDuRapport(m) {
  const a = m?.arbre;
  if (!a) return [];
  return [...new Set([...a.modifies, ...a.passages, ...a.ajoutes, ...a.remplaces].map((x) => x.id).concat(a.retires.flatMap((x) => x.ailleurs || [])))];
}

function Noms({ liste, onNode, rendu = (x) => x.nom, titre, cliquable = () => true }) {
  return (
    <div className="mig-noms">
      {liste.map((x, i) =>
        onNode && cliquable(x) ? (
          <button key={`${x.id}-${i}`} type="button" className="tag mig-nom" title={titre?.(x) || 'Voir dans l\'arbre'} onClick={() => onNode(x.ailleurs?.[0] ?? x.id)}>
            {rendu(x)}
          </button>
        ) : (
          <span key={`${x.id}-${i}`} className="tag mig-nom" title={titre?.(x)}>{rendu(x)}</span>
        ),
      )}
    </div>
  );
}

function Bloc({ titre, aide, children, ton = '' }) {
  return (
    <div className={`mig-bloc ${ton}`}>
      <div className="mig-titre">{titre}</div>
      {aide && <div className="small muted mig-aide">{aide}</div>}
      {children}
    </div>
  );
}

/**
 * build : build migré (avec build.migration) ; onClose : fermeture (le rapport est alors noté comme lu) ;
 * onNode(id) : montrer un passif dans l'arbre ; onShowAll(ids) : surligner tous les passifs concernés.
 */
export default function MigrationReport({ build, onClose, onNode, onShowAll }) {
  const m = build.migration;
  const a = m.arbre;
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);

  const gemmes = useMemo(() => {
    const out = new Map();
    for (const g of m.gemmes || []) {
      const k = [g.etat, g.avant, g.apres].join('|');
      if (!out.has(k)) out.set(k, { ...g, groupes: [] });
      if (g.groupe) out.get(k).groupes.push(g.groupe);
    }
    return [...out.values()];
  }, [m]);

  const importants = a ? a.modifies.filter((x) => x.type !== 'normal') : [];
  const petits = a ? a.modifies.filter((x) => x.type === 'normal') : [];
  const loin = a ? a.nonRelies.filter((x) => x.raison !== 'reserve') : [];
  const reserves = a ? a.nonRelies.filter((x) => x.raison === 'reserve') : [];
  const aReplacer = a ? a.remplaces.length + a.retires.length + loin.length : 0;
  const objets = (m.objets || []).filter((o) => o.etat !== 'converti' || o.lignesInconnues || o.absentesUnique || o.valeursRamenees || o.baseRenommee || o.uniqueRenomme || o.uniquePerdu);
  const ids = passifsDuRapport(m);

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="window modal mig" role="dialog" aria-modal="true" aria-labelledby="mig-titre" onMouseDown={(e) => e.stopPropagation()}>
        <div className="window-title" id="mig-titre">
          Ce build vient de la version {m.depuis}
          <button className="window-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        <div className="window-body">
          <p className="mig-intro">
            « {build.name} » a été créé avec l'outil pour la version {m.depuis} du jeu. Il a été mis à jour pour la version {m.vers} : voici ce
            qui a changé. Rien n'est perdu : ce rapport reste dans « Mes builds ».
          </p>
          {a && (
            <div className="mig-points">
              Points de passif dépensés : <b>{a.passifs.avant}</b> → <b>{a.passifs.apres}</b>
              {aReplacer > 0 && <> · {pluriel(aReplacer, 'passif', 'passifs')} à replacer</>}
            </div>
          )}

          {a && aReplacer > 0 && (
            <Bloc titre="Passifs à replacer" ton="mig-alerte" aide="Ils ne sont plus dans votre arbre : les points sont à dépenser de nouveau.">
              {a.remplaces.length > 0 && (
                <>
                  <div className="small mig-sous">Un autre passif occupe leur place en 1.0</div>
                  <Noms liste={a.remplaces} onNode={onNode} rendu={(x) => <>{x.nom} <span className="muted">→ {x.apres}</span></>} titre={() => "Voir l'endroit dans l'arbre"} />
                </>
              )}
              {a.retires.length > 0 && (
                <>
                  <div className="small mig-sous">N'existent plus en 1.0</div>
                  <Noms
                    liste={a.retires}
                    onNode={onNode}
                    cliquable={(x) => !!x.ailleurs}
                    rendu={(x) => <>{x.nom}{x.ailleurs && <span className="muted"> · existe ailleurs</span>}</>}
                    titre={(x) => (x.ailleurs ? "Voir où il se trouve maintenant dans l'arbre" : 'Ce passif a disparu du jeu')}
                  />
                </>
              )}
              {loin.length > 0 && (
                <>
                  <div className="small mig-sous">Plus reliés au reste de l'arbre (sauf par un long détour)</div>
                  <Noms liste={loin} onNode={onNode} />
                </>
              )}
            </Bloc>
          )}

          {a && importants.length > 0 && (
            <Bloc titre="Effet modifié en 1.0" aide="Toujours dans votre arbre, sous le même nom, mais leur effet a changé.">
              <div className="mig-effets">
                {importants.map((x) => (
                  <div key={x.id} className="mig-effet">
                    <button type="button" className="mig-lien" onClick={() => onNode(x.id)}>{x.nom}</button>
                    {x.avant?.length > 0 && <div className="small mig-avant">Avant : {x.avant.join(' · ')}</div>}
                    <div className="small mig-apres">Maintenant : {x.apres.join(' · ') || '(sans effet propre)'}</div>
                  </div>
                ))}
              </div>
            </Bloc>
          )}
          {a && petits.length > 0 && (
            <details className="mig-details">
              <summary>{pluriel(petits.length, 'petit passif', 'petits passifs')} aux valeurs différentes</summary>
              <Noms liste={petits} onNode={onNode} titre={(x) => `${x.avant ? `Avant : ${x.avant.join(' · ')}\n` : ''}Maintenant : ${x.apres.join(' · ')}`} />
            </details>
          )}
          {a && (a.passages.length > 0 || a.ajoutes.length > 0) && (
            <Bloc titre="Chemins refaits" aide="Pour que les passifs gardés restent reliés au départ.">
              {a.passages.length > 0 && (
                <>
                  <div className="small mig-sous">Gardés comme passage (un autre passif est maintenant à cet endroit)</div>
                  <Noms liste={a.passages} onNode={onNode} rendu={(x) => <>{x.apres} <span className="muted">(était {x.nom})</span></>} />
                </>
              )}
              {a.ajoutes.length > 0 && (
                <>
                  <div className="small mig-sous">Ajoutés pour relier</div>
                  <Noms liste={a.ajoutes} onNode={onNode} />
                </>
              )}
            </Bloc>
          )}
          {reserves.length > 0 && (
            <Bloc titre="Retirés" aide="Réservés à une ascendance, ou débloqués par un passif d'ascendance que ce build n'a pas (l'outil 0.5 laissait les prendre).">
              <Noms liste={reserves} rendu={(x) => <>{x.nom}{x.ascendance && <span className="muted"> ({x.ascendance})</span>}</>} />
            </Bloc>
          )}

          {gemmes.length > 0 && (
            <Bloc titre="Gemmes">
              <ul className="mig-liste">
                {gemmes.map((g, i) => (
                  <li key={i}>
                    {g.etat === 'renommee' && <>« {g.avant} » s'appelle maintenant <b>« {g.apres} »</b></>}
                    {g.etat === 'remplacee' && <>« {g.avant} » a été retirée du jeu : remplacée par <b>« {g.apres} »</b></>}
                    {g.etat === 'supprimee' && <>« {g.avant} » a été retirée du jeu{g.proche && <> (la plus proche : « {g.proche} »)</>} : enlevée du groupe</>}
                    {g.etat === 'plusObtenable' && <>« {g.avant} » ne se taille plus en 1.0 (gardée dans le groupe)</>}
                    {g.groupes.length > 0 && <span className="muted small"> — {g.groupes.join(' ; ')}</span>}
                  </li>
                ))}
              </ul>
            </Bloc>
          )}

          {objets.length > 0 && (
            <Bloc titre="Équipement" aide="Les objets ont été relus comme un objet copié en jeu : ils ont maintenant leurs affixes du jeu 1.0.">
              <ul className="mig-liste">
                {objets.map((o, i) => (
                  <li key={i}>
                    <b>{o.emplacementNom}</b> · {o.apres || o.avant}
                    {o.etat === 'garde' && <div className="small muted">Gardé tel quel : sa base n'existe plus en 1.0.</div>}
                    {o.baseRenommee && <div className="small muted">Base renommée : « {o.baseRenommee[0]} » → « {o.baseRenommee[1]} »</div>}
                    {o.uniqueRenomme && <div className="small muted">Unique renommé : « {o.uniqueRenomme[0]} » → « {o.uniqueRenomme[1]} »</div>}
                    {o.uniquePerdu && <div className="small muted">Unique introuvable en 1.0 : gardé comme objet rare.</div>}
                    {o.valeursRamenees?.map(([x, y], k) => <div key={`r${k}`} className="small muted">Valeur ramenée dans la plage 1.0 : « {x} » → « {y} »</div>)}
                    {o.absentesUnique?.length > 0 && <div className="small muted">N'a plus ces lignes en 1.0 : {o.absentesUnique.map((x) => `« ${x} »`).join(', ')}</div>}
                    {o.lignesInconnues?.length > 0 && <div className="small muted">Non reconnues en 1.0 (gardées en texte, sans effet calculé) : {o.lignesInconnues.map((x) => `« ${x} »`).join(', ')}</div>}
                  </li>
                ))}
              </ul>
            </Bloc>
          )}

          {a?.sansRecompensesQuete && (
            <Bloc titre="Nouveau en 1.0">
              <div className="small">
                Les récompenses de quête de la campagne (Esprit, résistances, Vie…) se prennent sur l'arbre passif, sans dépenser de point : ajoutez
                celles que vous avez obtenues (Bibliothèque → Récompenses de quête).
              </div>
            </Bloc>
          )}
          {m.erreurs?.length > 0 && (
            <Bloc titre="À vérifier" ton="mig-alerte">
              <ul className="mig-liste">{m.erreurs.map((e, i) => <li key={i}>Étape non migrée : {e}</li>)}</ul>
            </Bloc>
          )}

          <div className="dialog-actions mig-actions">
            {ids.length > 0 && onShowAll && (
              <button type="button" className="btn ghost" onClick={() => onShowAll(ids)}>
                Voir les changements dans l'arbre
              </button>
            )}
            <button type="button" className="btn" onClick={onClose} autoFocus>
              J'ai compris
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
