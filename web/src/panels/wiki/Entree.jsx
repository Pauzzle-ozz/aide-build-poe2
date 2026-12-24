// Une ligne du wiki (liste d'une rubrique, résultats de recherche) : un vrai lien, qui s'ouvre aussi dans un autre onglet.
import { memo } from 'react';
import PassiveIcon from '../../components/PassiveIcon.jsx';
import { GemIcon } from '../SkillsPanel.jsx';
import { img } from '../../api.js';
import { adresseDe } from '../../adresse.js';
import { defenceLabel, itemLevel } from '../../library-sections.js';

const TYPE_FR = { notable: 'Notable', keystone: 'Clé de voûte', normal: 'Petit passif', jewel: 'Châsse de joyau' };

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
  if (rubrique === 'passifs') return <PassiveIcon node={it} graph={data.graph} build={build} sprites={data.sprites} taille={38} />;
  if (rubrique === 'gemmes') return <GemIcon gem={it} support={it.kind === 'support' || it.kind === 'lineage'} />;
  return it.iconUrl ? <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" /> : null;
}

const SOUS = {
  passifs: (it) => it.stats.slice(0, 2).join(', ') || TYPE_FR[it.type],
  // plusieurs gemmes ont le même nom : celle qui se grave, et celle qu'un objet ou une ascendance octroie
  gemmes: (it) => [{ objet: 'Octroyée par un objet', ascendance: 'Octroyée par une ascendance' }[it.obtention], ...it.tags.slice(0, 4)].filter(Boolean).join(', '),
  uniques: (it) => `${it.base}, niveau ${itemLevel(it)}`,
  bases: (it) => `${defenceLabel(it.pob?.subType) || it.classFr}, niveau ${itemLevel(it)}`,
  artisanat: (it) => [...new Set(it.stats)].slice(0, 2).join(', ') || it.description,
  augmentations: (it) => [...new Set(it.stats)].slice(0, 2).join(', '),
  glossaire: (it) => it.description,
};

/** points : distance depuis le départ de la classe (passifs). */
export default memo(function Entree({ rubrique, it, data, build, points, on, ouvrir }) {
  return (
    <LienWiki rubrique={rubrique} id={it.id} ouvrir={ouvrir} className={`lib-entry ${on ? 'on' : ''} ${rubrique === 'passifs' ? `t-${it.type}` : ''}`} aria-current={on || undefined}>
      <Image rubrique={rubrique} it={it} data={data} build={build} />
      <span className="lib-entry-texte">
        <span className={`title ${rubrique === 'gemmes' ? `gem-${it.color}` : rubrique === 'uniques' ? 'nom-unique' : ''}`}>
          {it.name}
          {it.copies > 1 && <span className="muted small"> ×{it.copies}</span>}
        </span>
        <span className="sub">{SOUS[rubrique](it)}</span>
      </span>
      {points != null && !it.ascendancy && <span className="pts">{points} pt{points > 1 ? 's' : ''}</span>}
    </LienWiki>
  );
});
