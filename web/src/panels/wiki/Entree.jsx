// Une ligne du wiki (liste d'une rubrique, résultats de recherche) : un vrai lien, qui s'ouvre aussi dans un autre onglet.
import { memo } from 'react';
import PassiveIcon from '../../components/PassiveIcon.jsx';
import { GemIcon } from '../SkillsPanel.jsx';
import { img } from '../../api.js';
import { adresseDe } from '../../adresse.js';
import { useLang } from '../../lang.jsx';
import { itemLevel } from '@core/wiki-filtres.mjs';
import { defenceLabel } from '../../library-sections.js';
import { SORTE_AFFIXE, paliersTexte } from '../../wiki-affixes.js';
import { sousAmelioration } from '../../wiki-recettes.js';

const TYPE_FR = { notable: 'Talent éminent', keystone: 'Talent charnière', normal: 'Talent mineur', jewel: 'Châsse de joyau' };

/** Lien vers un endroit du wiki. ouvrir(rubrique, id) : appelé au clic simple. */
export function LienWiki({ rubrique, id = null, ouvrir, children, ...reste }) {
  return (
    <a
      {...reste}
      href={adresseDe('library', null, { rubrique, id })}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // autre onglet, autre fenêtre : au navigateur
        e.preventDefault();
        ouvrir(rubrique, id);
      }}
    >
      {children}
    </a>
  );
}

function Image({ rubrique, it, data, build }) {
  if (rubrique === 'passifs' || it.genre === 'talent') return <PassiveIcon node={it} graph={data.graph} build={build} sprites={data.sprites} taille={38} />;
  if (rubrique === 'gemmes') return <GemIcon gem={it} support={it.kind === 'support' || it.kind === 'lineage'} />;
  if (it.portrait) return <img className="thumb portrait-liste" src={`/assets/${it.portrait}`} alt="" loading="lazy" />;
  return it.iconUrl ? <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" /> : null;
}

const SOUS = {
  passifs: (it) => it.stats.slice(0, 2).join(', ') || TYPE_FR[it.type],
  // plusieurs gemmes ont le même nom : celle qui se grave, et celle qu'un objet ou une ascendance octroie
  gemmes: (it) => [{ objet: 'Octroyée par un objet', ascendance: 'Octroyée par une ascendance' }[it.obtention], ...it.tags.slice(0, 4)].filter(Boolean).join(', '),
  uniques: (it) => `${it.base}, niveau ${itemLevel(it)}`,
  bases: (it) => `${defenceLabel(it.pob?.subType) || it.classFr}, niveau ${itemLevel(it)}`,
  affixes: (it) => `${SORTE_AFFIXE[it.origine](it.genre)}${it.paliers > 1 ? `, ${paliersTexte(it.paliers)}` : ''} : ${it.objets.join(', ')}`,
  ascendances: (it) => it.sous || it.description,
  artisanat: (it) => (it.genre === 'monnaie' ? it.description || it.stats[0] || '' : [...new Set(it.stats)].slice(0, 2).join(', ') || it.description),
  augmentations: (it) => [...new Set(it.stats)].slice(0, 2).join(', '),
  delire: (it) => it.stats.join(', '),
  ameliorations: (it, o, lang) => sousAmelioration(it, o, lang),
  zones: (it) => it.sous,
  mecaniques: (it) => it.description || it.stats.join(', '),
  glossaire: (it) => it.description,
};

/** Rubriques dont la ligne montre déjà des effets : pendant une recherche, celui qui répond prend leur place. */
const EFFETS = ['passifs', 'artisanat', 'augmentations', 'glossaire'];

/** note : une précision à droite du nom (« au niveau 41 ») ; points : distance depuis le départ de la classe (passifs) ; trouve : l'effet qui répond à la recherche. */
export default memo(function Entree({ rubrique, it, data, build, points, note, trouve, on, ouvrir }) {
  const { lang } = useLang();
  const sous = it.garanties ? null : (EFFETS.includes(rubrique) && trouve) || SOUS[rubrique](it, data.objets, lang);
  return (
    <LienWiki rubrique={rubrique} id={it.id} ouvrir={ouvrir} className={`lib-entry ${on ? 'on' : ''} ${rubrique === 'passifs' ? `t-${it.type}` : ''}`} aria-current={on || undefined}>
      <Image rubrique={rubrique} it={it} data={data} build={build} />
      <span className="lib-entry-texte">
        <span className={`title ${rubrique === 'gemmes' ? `gem-${it.color}` : rubrique === 'uniques' || it.genre === 'forge' ? 'nom-unique' : rubrique === 'affixes' ? 'nom-affixe' : ''}`}>
          {it.name}
          {note && <span className="entree-note">{note}</span>}
          {it.copies > 1 && <span className="muted small"> ×{it.copies}</span>}
        </span>
        {it.garanties ? (
          it.garanties.map((g) => <span key={g.sur} className="sub entier"><b>{g.sur}</b> {g.effets.join(' ou ')}</span>)
        ) : (
          <span className={`sub ${it.genre === 'talent' ? 'entier' : ''}`}>{sous}</span>
        )}
        {trouve && sous != null && !sous.includes(trouve) && trouve !== it.gain && <span className="sub trouve">{trouve}</span>}
        {it.gain && <span className="sub entier gain">{it.gain}</span>}
        {it.recette && (
          <span className="entree-recette" aria-label={`Recette : ${it.recette.map((e) => e.court).join(', ')}`}>
            {it.recette.map((e, i) => <span key={i}><img src={img(e.icone)} alt="" loading="lazy" />{e.court}</span>)}
          </span>
        )}
      </span>
      {points != null && !it.ascendancy && <span className="pts">{points} pt{points > 1 ? 's' : ''}</span>}
    </LienWiki>
  );
});
