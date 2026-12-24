// Sur la fiche d'une gemme : tout ce qu'on peut enchâsser dedans (soutiens et aptitudes), et où elle s'enchâsse elle-même.
import { useMemo, useState } from 'react';
import { useLang } from '../../lang.jsx';
import { nomGemme } from '@core/calc/fiche.mjs';
import { img } from '../../api.js';
import { norm } from '@core/text.mjs';
import { isSupportGem, MAX_SUPPORTS, relationsGemme } from '@core/gems-logic.mjs';

function Liste({ titre, note, gemmes, voir, ouverte }) {
  const { lang } = useLang();
  const [q, setQ] = useState('');
  const n = norm(q);
  const vues = n ? gemmes.filter((g) => norm([g.name, g.nameEn, ...(g.tags || []), g.description || ''].join(' ')).includes(n)) : gemmes;
  return (
    <details className="compatibles" open={ouverte}>
      <summary>{titre} <span className="muted">{gemmes.length}</span></summary>
      {note && <p className="muted">{note}</p>}
      {gemmes.length > 12 && <input className="input" type="search" aria-label={`Rechercher : ${titre}`} placeholder="Rechercher : un nom, un effet…" value={q} onChange={(e) => setQ(e.target.value)} />}
      <ul>
        {vues.map((g) => (
          <li key={g.id}><button onClick={() => voir('gemmes', g.id)}>{g.iconUrl && <img src={img(g.iconUrl)} alt="" loading="lazy" />}<span>{nomGemme(g, lang)}</span></button></li>
        ))}
      </ul>
      {!vues.length && <p className="muted">Aucune ne correspond. Essayez un autre mot.</p>}
    </details>
  );
}

export default function Compatibles({ data, gemme, voir }) {
  const { lang } = useLang();
  const r = useMemo(() => relationsGemme(gemme, data.gems), [gemme, data.gems]);
  if (isSupportGem(gemme)) return <Liste titre="Aptitudes qu'elle peut soutenir" gemmes={r.soutenues} voir={voir} />;
  const maitre = gemme.ordreDe && data.gemsById.get(gemme.ordreDe);
  return (
    <>
      {gemme.enchasse && <Liste titre="Aptitudes à enchâsser dedans" note={`Cette Gemme Méta porte d'autres aptitudes. Aptitudes et soutiens s'y partagent ${MAX_SUPPORTS} emplacements.`} gemmes={r.aptitudes} voir={voir} ouverte />}
      {maitre ? <p className="muted">Cet ordre n'a pas d'emplacement : il prend les soutiens de « {nomGemme(maitre, lang)} ».</p>
        : gemme.cannotBeSupported ? <p className="muted">Le jeu n'accepte aucun soutien sur cette aptitude.</p>
          : <Liste titre="Soutiens qu'elle accepte" note={gemme.enchasse ? "Ceux qui agissent sur cette gemme elle-même. Les aptitudes qu'elle porte ont aussi les leurs : voyez leur fiche." : null} gemmes={r.soutiens} voir={voir} />}
      {r.porteuses.length > 0 && <Liste titre="Gemmes Méta qui peuvent la porter" gemmes={r.porteuses} voir={voir} />}
    </>
  );
}
