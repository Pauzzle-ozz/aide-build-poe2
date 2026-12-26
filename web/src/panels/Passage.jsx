// Ce qu'il faut changer pour passer d'un état du build à un autre : les passifs, les gemmes, les objets. Sert aux pages « Vos étapes » (d'une
// étape à la suivante) et « Comparer » (d'un build à son essai, d'une version à une autre).
//   e = { id, p: le passage (etapes.mjs), vue: le build une fois changé, vueAvant: celui de départ, niveau, commencee,
//         pris, points: passifs pris et points disponibles }
import { nomEmplacement } from '@core/build-model.mjs';
import PassiveIcon from '../components/PassiveIcon.jsx';
import { GemTooltip, ItemTooltip, PassiveTooltip } from '../components/Tooltips.jsx';
import { nomObjet, useLang } from '../lang.jsx';
import { useIsMobile } from '../mobile.js';
import { TON } from './equipement/commun.js';
import { GemIcon } from './SkillsPanel.jsx';

export const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
const estMajeur = (n) => ['notable', 'keystone', 'jewel'].includes(n.type);

/** La carte de ce qu'on pointe : un Talent, une gemme ou un objet, tels qu'ils y sont. */
export function Carte({ hc, data }) {
  if (!hc.card) return null;
  const { node, gem, level, item, vue } = hc.card.payload;
  const place = { key: hc.card.key, x: hc.card.x, y: hc.card.y, card: hc.cardProps };
  const { key, ...reste } = place;
  if (node) return <PassiveTooltip key={key} node={node} graph={data.graph} build={vue} objets={data.objets} allocated {...reste} />;
  if (gem) return <GemTooltip key={key} gem={gem} level={level} {...reste} />;
  return <ItemTooltip key={key} item={item} buildItem {...reste} />;
}

/** Une chose à prendre ou à changer : son image et son nom ; la pointer ouvre sa carte, un clic y mène. */
function Chose({ cle, carte, hc, image, children, titre, aller }) {
  const mobile = useIsMobile();
  return (
    <button
      className="etape-chose"
      title={mobile ? undefined : titre}
      onMouseEnter={(ev) => hc.show(cle, carte, ev.clientX, ev.clientY, { el: ev.currentTarget })}
      onMouseMove={(ev) => hc.follow(cle, ev.clientX, ev.clientY)}
      onMouseLeave={hc.hide}
      onClick={() => (mobile ? hc.open(cle, carte) : aller())}
    >
      {image}<span>{children}</span>
    </button>
  );
}

/** Les passifs à prendre et à rendre. */
export function Passifs({ e, data, hc, voirArbre }) {
  const { graph } = data;
  const groupe = (titre, ids, vue, verbe) => {
    if (!ids.length) return null;
    const noeuds = ids.map((id) => graph.node(id));
    const majeurs = noeuds.filter((n) => estMajeur(n) || n.isQuestReward || (graph.ascendancyOf(n, vue) && n.type !== 'normal'));
    const reste = ids.length - majeurs.length;
    return (
      <section>
        <h3>{titre} <button className="lien" onClick={() => voirArbre(e, ids)}>Voir sur l'arbre</button></h3>
        <div className="etape-choses">
          {majeurs.map((n) => (
            <Chose key={n.id} cle={`${e.id} ${verbe} ${n.id}`} carte={{ node: n, vue }} hc={hc} titre="Voir sur l'arbre" aller={() => voirArbre(e, [n.id])} image={<PassiveIcon node={n} graph={graph} build={vue} sprites={data.sprites} taille={30} />}>
              {graph.nodeLabel(n, vue)}
            </Chose>
          ))}
          {majeurs.length > 0 && reste > 0 && <span className="muted">et {pluriel(reste, 'autre passif', 'autres passifs')}</span>}
        </div>
      </section>
    );
  };
  return (
    <>
      {groupe(`Passifs à prendre : ${e.p.prendre.length}`, e.p.prendre, e.vue, 'prendre')}
      {groupe('Ascendance', e.p.ascendance, e.vue, 'ascendance')}
      {groupe('Récompenses de quête à prendre', e.p.quete, e.vue, 'quete')}
      {groupe(`Passifs à rendre : ${e.p.rendre.length}`, e.p.rendre, e.vueAvant || e.vue, 'rendre')}
      {(e.pris > 0 || e.commencee) && <p className={`etape-points ${e.pris > e.points ? 'trop' : 'muted'}`}>{e.pris} passifs pris sur {e.points} au niveau {e.niveau}.</p>}
    </>
  );
}

/** Les gemmes à ajouter, à monter, à enlever. */
export function Gemmes({ e, data, hc, voirFiche }) {
  const g = e.p.gemmes;
  const ligne = (mot, liste) => {
    const vues = liste.map((x) => ({ ...x, gem: data.gemsById.get(x.gemId) })).filter((x) => x.gem);
    if (!vues.length) return null;
    return (
      <div className="etape-ligne">
        <span className="etape-verbe">{mot}</span>
        <div className="etape-choses">
          {vues.map((x, i) => (
            <Chose key={`${x.gemId} ${i}`} cle={`${e.id} ${mot} ${x.gemId}`} carte={{ gem: x.gem, level: x.a || x.level }} hc={hc} titre="Sa fiche dans le wiki" aller={() => voirFiche('gemmes', x.gemId)} image={<GemIcon gem={x.gem} support={x.soutien} />}>
              {x.gem.name}{(x.a || x.level) && <span className="muted"> niveau {x.de ? `${x.de} à ${x.a}` : x.level}</span>}
            </Chose>
          ))}
        </div>
      </div>
    );
  };
  const uniques = (ids) => [...new Set(ids)].map((gemId) => ({ gemId, soutien: true }));
  if (!g.plus.length && !g.moins.length && !g.montent.length && !g.soutiens.plus.length && !g.soutiens.moins.length) return null;
  return (
    <section>
      <h3>Gemmes</h3>
      {ligne('Ajouter', g.plus)}
      {ligne('Monter', g.montent)}
      {ligne('Soutiens à mettre', uniques(g.soutiens.plus))}
      {ligne('Soutiens à enlever', uniques(g.soutiens.moins))}
      {ligne('Enlever', g.moins.map((gemId) => ({ gemId })))}
    </section>
  );
}

/** Les objets qui changent, case par case. */
export function Objets({ e, data, hc, voirObjet }) {
  const { lang } = useLang();
  if (!e.p.objets.length) return null;
  return (
    <section>
      <h3>Équipement</h3>
      <ul className="etape-objets">
        {e.p.objets.map(({ slot, avant, apres }) => (
          <li key={slot}>
            <span className="etape-verbe">{nomEmplacement(slot, { graph: data.graph, build: e.vue, lang })}</span>
            {apres ? (
              <Chose cle={`${e.id} ${slot}`} carte={{ item: apres }} hc={hc} titre="Voir dans l'équipement" aller={() => voirObjet(e, slot)}><span className={`rarete-${TON[apres.rarity] || 'normal'}`}>{nomObjet(apres, lang)}</span></Chose>
            ) : <span>à enlever</span>}
            {avant && <span className="muted">{apres ? `remplace ${nomObjet(avant, lang)}` : nomObjet(avant, lang)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
