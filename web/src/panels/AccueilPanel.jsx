// L'accueil : la première page de chaque visite, et celle où l'on arrive après s'être connecté. Reprendre son build (ou en créer un), son
// compte, et les autres endroits de l'outil. L'arbre passif en grand est celui du build : ses Talents y sont allumés.
import { useEffect, useState } from 'react';
import { estEvolutif, trouverEtape } from '@core/etapes.mjs';
import { cleFamille, familles } from '@core/versions.mjs';
import Icone from '../components/Icone.jsx';
import MiniArbre from '../components/MiniArbre.jsx';
import { annexesDe, Portrait } from '../components/Bandeau.jsx';
import { get, WEB } from '../api.js';
import { estConnecte, RECHERCHE } from '../adresse.js';
import { resumeCompte } from '../compte.js';
import { isSandbox } from '../sandbox.js';
import { nomEnTete, versionsDe } from '../versions.js';

const AUTRES = 3;

/** Le build à reprendre : celui qui est ouvert ; si c'est le bac à sable, le dernier modifié. null : aucun build, ou il arrive. */
function useAReprendre(build, builds) {
  const bac = isSandbox(build);
  const dernier = bac ? familles(builds)[0]?.tete : null;
  const [lu, setLu] = useState(null);
  useEffect(() => {
    if (!dernier) return;
    let ici = true;
    get(`/api/builds/${encodeURIComponent(dernier.id)}`).then((b) => ici && setLu(b), () => {});
    return () => {
      ici = false;
    };
  }, [dernier?.id, dernier?.updatedAt]);
  return bac ? (lu && lu.id === dernier?.id ? lu : null) : build;
}

export default function AccueilPanel({ data, build, builds, aller, allerWiki, allerMarche, allerEspace, switchBuild, nouveauBuild, compte }) {
  const { graph } = data;
  const sien = useAReprendre(build, builds);
  const connecte = estConnecte(compte);
  const classeDe = (b) => (b.ascendancy && graph.ascById[b.ascendancy]?.name) || graph.classById[b.class]?.name;
  const ouvrir = async (id) => {
    if (id !== build.id) await switchBuild(id);
    aller('tree');
  };
  const lui = sien && versionsDe(sien, builds).lui;
  const autres = familles(builds).filter((f) => !lui || f.cle !== cleFamille(lui)).slice(0, AUTRES);
  const porte = (icone, nom, texte, ouvrirLa) => (
    <button className="accueil-porte" onClick={ouvrirLa}>
      <Icone nom={icone} taille={26} />
      <span><b>{nom}</b><span>{texte}</span></span>
    </button>
  );
  return (
    <section className="page accueil" aria-label="Accueil">
      <div className="page-corps">
        <div className="accueil-haut">
          <div className="accueil-texte">
            <h1>{connecte ? `Bonjour ${compte.pseudo}` : builds.length ? 'Reprenez votre build' : 'Votre build, de l\'Acte 1 à la fin de jeu'}</h1>
            {!builds.length ? (
              <>
                <p className="accueil-intro">Aide Build PoE2 sert à choisir vos passifs, vos gemmes et votre équipement pour Path of Exile&nbsp;2, et montre les dégâts qu'ils donnent. Tout est en français, avec les mots du jeu.</p>
                <div className="accueil-actions">
                  <button className="btn principal" onClick={() => nouveauBuild(true)}>Créer un build</button>
                  <button className="btn" onClick={() => aller('import')}>Importer mon personnage</button>
                </div>
              </>
            ) : (
              <>
                {sien && (
                  <div className="accueil-reprendre">
                    <h2>{nomEnTete(sien, builds)}</h2>
                    <p>
                      {classeDe(sien)}, niveau {sien.level}{estEvolutif(sien) && `, étape « ${trouverEtape(sien).nom} »`}
                      {sien.pending && <span className="tag pending">non validé</span>}
                    </p>
                  </div>
                )}
                <div className="accueil-actions">
                  {sien && <button className="btn principal" onClick={() => ouvrir(sien.id)}>Continuer</button>}
                  <button className="btn" onClick={() => aller('builds')}>Mes builds</button>
                  <button className="btn" onClick={() => nouveauBuild(true)}>Nouveau build</button>
                </div>
                {autres.length > 0 && (
                  <ul className="accueil-autres" aria-label="Vos autres builds">
                    {autres.map(({ cle, versions, tete: b }) => (
                      <li key={cle}>
                        <button onClick={() => ouvrir(b.id)}>
                          <Portrait cls={graph.classById[b.class]} taille={40} />
                          <span><b>{b.name}</b><span className="muted">{classeDe(b)}, {b.etapes ? 'évolutif' : `niveau ${b.level}`}{annexesDe(versions)}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
          <button className="accueil-arbre" aria-label={sien ? "Ouvrir l'arbre passif de ce build" : "Voir l'arbre passif dans le bac à sable"} onClick={() => (sien ? ouvrir(sien.id) : allerEspace('bac', 'tree'))}>
            <MiniArbre tree={data.tree} graph={graph} build={sien || build} taille={600} />
          </button>
        </div>
        {compte && (
          <div className="accueil-compte">
            {connecte ? (
              <>
                <p>{resumeCompte(compte)}.</p>
                <button className="btn" onClick={() => aller('compte')}>Votre compte</button>
              </>
            ) : (
              <>
                <p>
                  {compte.expire ? "Vous n'êtes plus connecté sur cet appareil. " : 'Avec un profil, vos builds vous suivent sur votre ordinateur et votre téléphone. '}
                  {WEB && !compte.expire && <span className="muted">Sans profil, ils restent dans ce navigateur.</span>}
                </p>
                <button className="btn" onClick={() => aller('connexion')}>Se connecter</button>
                {!compte.expire && <button className="btn" onClick={() => aller('profil')}>Créer un profil</button>}
              </>
            )}
          </div>
        )}
        <div className="accueil-portes">
          {porte('book', 'Wiki', 'Passifs, gemmes, objets et zones du jeu, et comment les obtenir.', () => allerWiki())}
          {porte(RECHERCHE.icone, RECHERCHE.nom, 'Vous ne savez pas quoi chercher ? Quelques questions y mènent.', () => allerWiki(RECHERCHE.mot))}
          {porte('balance', 'Marché', 'Le prix de chaque objet en ce moment, en Orbes divins, du chaos et exaltés.', () => allerMarche())}
          {porte('seau', 'Bac à sable', 'Un personnage libre pour tout essayer. Vos builds ne changent pas.', () => allerEspace('bac'))}
          {builds.length > 0 ? porte('importer', 'Importer mon personnage', 'Reprendre ici le personnage que vous jouez.', () => aller('import')) : porte('help', 'Aide', "Comment se servir de l'outil, dans l'ordre où on en a besoin.", () => aller('help'))}
        </div>
      </div>
    </section>
  );
}
