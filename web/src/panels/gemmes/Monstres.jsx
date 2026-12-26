// Le monstre d'un Spectre ou d'un Compagnon : sur la page Gemmes, celui que porte la gemme, et la liste de ceux qu'elle peut capturer,
// avec leurs dégâts, l'Esprit qu'ils réservent et où les trouver.
import { useEffect, useMemo, useState } from 'react';
import { useLang } from '../../lang.jsx';
import { useCalcul } from '../../calcul.js';
import { useDegats, useParTranches } from '../../degats.js';
import { pressable } from '../../a11y.js';
import { nombre } from '@core/calc/fiche.mjs';
import { parDefaut, unite } from '@core/calc/fiche-degats.mjs';
import { avecMonstre, CATEGORIES, espritMonstre, gemmeAMonstre, monstreDe, monstresPour } from '@core/monstres.mjs';
import { norm } from '@core/text.mjs';
import { cleBuild } from '@core/etapes.mjs';

const texteEsprit = (m, gemId) => {
  const { valeur, pourcent } = espritMonstre(m, gemId);
  return `réserve ${nombre(valeur, pourcent ? 1 : 0)}${pourcent ? ' % de votre Esprit' : ' Esprit'}`;
};
const dans = (textes, lang) => textes[lang] || textes.fr;

/** Ce que la gemme a capturé, et le chemin pour en changer. ouvrir : montre la liste des monstres. */
export function MonstreCapture({ data, gemme, ouvrir, liberer }) {
  const { lang } = useLang();
  const m = monstreDe(data, gemme);
  if (!m) {
    return (
      <section className="monstre-capture">
        <h3>Monstre capturé</h3>
        <p>En jeu, cette gemme capture un monstre, puis elle l'appelle à vos côtés. Dites lequel pour voir ses dégâts.</p>
        <button className="btn primary" onClick={ouvrir}>Choisir le monstre</button>
      </section>
    );
  }
  return (
    <section className="monstre-capture">
      <h3>Monstre capturé</h3>
      <p><b>{dans(m.nom, lang)}</b> <span className="muted">{dans(CATEGORIES[m.categorie], lang)}, {texteEsprit(m, gemme.gemId)}</span></p>
      {m.lieux?.length > 0 && <p className="muted">Où le trouver : {m.lieux.map((l) => dans(l, lang)).join(', ')}.</p>}
      <div className="aptitude-actions">
        <button className="btn" onClick={ouvrir}>Changer de monstre</button>
        <button className="btn ghost" onClick={liberer}>Retirer le monstre</button>
      </div>
    </section>
  );
}

const NB = 40;
/** La liste des monstres possibles. rang : place de l'aptitude dans le build ; choisir(id) */
export function ChoixMonstre({ data, build, rang, choisir }) {
  const { lang } = useLang();
  const calcul = useCalcul();
  const degats = useDegats();
  const [q, setQ] = useState('');
  const [categorie, setCategorie] = useState('');
  const [tri, setTri] = useState('nom');
  const [nb, setNb] = useState(NB);
  useEffect(() => setNb(NB), [q, categorie, tri]);
  const groupe = build.skills[rang];
  const gemme = groupe.gems[0];
  const actuel = gemme.monstre;
  const tous = useMemo(() => monstresPour(data, gemme.gemId), [data, gemme.gemId]);
  const categories = useMemo(() => [...new Set(tous.map((m) => m.categorie))].sort((a, b) => CATEGORIES[a].fr.localeCompare(CATEGORIES[b].fr, 'fr')), [tous]);
  const possibles = useMemo(() => {
    const n = norm(q);
    return tous.filter((m) => (!categorie || m.categorie === categorie) && (!n || norm([m.nom.fr, m.nom.en, ...(m.lieux || []).flatMap((l) => [l.fr, l.en])].join(' ')).includes(n)));
  }, [tous, q, categorie]);

  const options = degats?.options;
  /** Les dégâts de l'attaque la plus forte de ce monstre, avec les soutiens et le personnage du build. */
  const mesurer = (m) => calcul.essai(build, `monstre:${rang}:${m.id}`, options, () => {
    const essai = { ...build, skills: build.skills.map((s, i) => (i === rang ? { ...s, enabled: true, gems: [avecMonstre(data, { ...gemme, enabled: true }, m.id), ...s.gems.slice(1)] } : s)) };
    const siennes = calcul.aptitudes(essai, options).filter((c) => c.groupe === groupe.id && !c.impossible);
    const mesures = new Map(siennes.map((c) => [c.cle, calcul.degats(essai, c.cle, options)]));
    return mesures.get(parDefaut(siennes, mesures)) || null;
  });
  // par dégâts, il faut tous les mesurer ; sinon, seulement ceux qu'on voit
  const rangerPar = (liste) => (tri === 'esprit' ? [...liste].sort((a, b) => a.esprit - b.esprit) : liste);
  const aMesurer = useMemo(() => (calcul && options ? (tri === 'degats' ? possibles : rangerPar(possibles).slice(0, nb)).map((m) => ({ cle: m.id, faire: () => mesurer(m) })) : null), [calcul, options, possibles, tri, nb, build, rang]);
  const { mesures, fini } = useParTranches(aMesurer, `${cleBuild(build)} ${groupe.id}`);
  const vus = tri === 'degats' && mesures.size ? [...possibles].sort((a, b) => (mesures.get(b.id)?.valeur || 0) - (mesures.get(a.id)?.valeur || 0)) : rangerPar(possibles);

  return (
    <div className="gem-picker">
      <input className="input" type="search" aria-label="Rechercher un monstre" placeholder="Rechercher : nom, zone, acte…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="gem-picker-filtres">
        {categories.length > 1 && (
          <select className="input" value={categorie} aria-label="Catégorie de monstre" onChange={(e) => setCategorie(e.target.value)}>
            <option value="">Toutes les Catégories</option>
            {categories.map((c) => <option key={c} value={c}>{dans(CATEGORIES[c], lang)}</option>)}
          </select>
        )}
      </div>
      <div className="gem-picker-tri">
        <span id="tri-monstres">Trier par</span>
        <div className="segments" role="radiogroup" aria-labelledby="tri-monstres">
          {[['nom', 'Nom'], ['degats', 'Dégâts'], ['esprit', 'Esprit']].map(([t, mot]) => <button key={t} role="radio" aria-checked={tri === t} onClick={() => setTri(t)}>{mot}</button>)}
        </div>
      </div>
      <p className="muted gem-picker-note" role="status">
        {tri === 'degats' && !fini ? 'Calcul des dégâts de chaque monstre…' : `${possibles.length} monstre${possibles.length > 1 ? 's' : ''}. Les dégâts sont ceux de son attaque la plus forte, avec vos soutiens.`}
        {gemmeAMonstre(gemme.gemId).genre === 'compagnon' && ' En jeu, la Bête doit être Rare : ses modificateurs de monstre Rare ne sont pas comptés.'}
      </p>
      <div className="result-list">
        {vus.slice(0, nb).map((m) => {
          const d = mesures.get(m.id);
          return (
            <div key={m.id} className={`result monstre-possible ${m.id === actuel ? 'on' : ''}`} {...pressable(() => choisir(m.id), { 'aria-pressed': m.id === actuel })}>
              <div className="grow">
                <div className="gemme-possible-tete">
                  <span className="title">{dans(m.nom, lang)}</span>
                  {d?.valeur > 0 && <span className="monstre-degats" title={`Dégâts ${unite(d)}`}><b>{nombre(d.valeur)}</b>{d.parSeconde ? ' par seconde' : ' par Touche'}</span>}
                  {d !== undefined && !(d?.valeur > 0) && <span className="muted">pas calculé</span>}
                </div>
                <div className="sub">{dans(CATEGORIES[m.categorie], lang)}, {texteEsprit(m, gemme.gemId)}</div>
                {m.lieux?.length > 0 && <div className="sub">{m.lieux.slice(0, 4).map((l) => dans(l, lang)).join(', ')}{m.lieux.length > 4 ? '…' : ''}</div>}
              </div>
            </div>
          );
        })}
        {vus.length > nb && <button className="btn" onClick={() => setNb(nb + 80)}>Montrer la suite ({vus.length - nb})</button>}
        {!vus.length && <p className="empty">Aucun monstre ne correspond. Essayez un autre mot ou retirez le filtre.</p>}
      </div>
    </div>
  );
}
