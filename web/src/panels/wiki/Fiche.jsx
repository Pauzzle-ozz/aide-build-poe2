// Fiche d'un article du wiki : son image, ce qu'il fait, comment l'obtenir, et de quoi l'essayer.
import { PassiveTooltip, ItemTooltip, GemTooltip, ArtisanatTooltip } from '../../components/Tooltips.jsx';
import PassiveIcon from '../../components/PassiveIcon.jsx';
import { NonOfficiel } from '../../components/NonOfficiel.jsx';
import Obtention from '../../components/Obtention.jsx';
import { AffixesDeBase, FicheAffixe } from './Affixes.jsx';
import Compatibles from './Compatibles.jsx';
import GemmeNiveaux from './GemmeNiveaux.jsx';
import { AussiDansLeWiki, Definition, FicheActe, FicheAscendance, FicheClasse, FicheMecanique, FicheMonnaie, FicheZone, HorsArbre } from './Monde.jsx';
import { FicheTalent } from './Delire.jsx';
import { AmeliorerUnique, FicheFacon, FicheForge } from './Ameliorer.jsx';
import { AffixesGarantis, BaseDeUnique, Enchasser, LiensDeBase, OuEnchasser } from './LiensObjet.jsx';
import { RecetteInstillation } from '../equipement/Instillation.jsx';
import Icone from '../../components/Icone.jsx';
import { isSandbox } from '../../sandbox.js';
import { nouvelObjet } from '@core/items-editeur.mjs';
import { equipementVerrouille, slotVerrouille } from '@core/equipement.mjs';
import { img } from '../../api.js';
import { gemClassLabel } from '../../gem-classes.js';
import { SLOT_LABEL, ensembleDuSlot, nombreEnsembles, slotShown, unlockedSlots } from '@core/build-model.mjs';
import { estSlotEcuyer } from '@core/ecuyer.mjs';
import { itemLevel } from '@core/wiki-filtres.mjs';
import { aPartirDe } from '@core/obtention.mjs';
import { defenceLabel, garantiesDe } from '../../library-sections.js';
import { chercherWiki, sousTypes, trouverArticle } from '../../wiki.js';
import { useLang } from '../../lang.jsx';

/** article : { it, sec } ; voir(rubrique, id) ouvre une autre fiche ; dist : distances depuis le départ de la classe choisie ;
 * choisirEmotions(ids) : montrer les recettes de ces émotions ; chercherDans(rubrique, q, filtres) : ouvrir une liste déjà filtrée ;
 * depuis : la fiche d'où l'on vient, { rubrique, id } ; classe : le type d'objet choisi dans les filtres. */
export default function Fiche({ rubrique, article, data, build, cls, dist, doOps, aller, essayerEnBac, montrer, voir, choisirEmotions, chercherDans, depuis, classe }) {
  const { graph } = data;
  const { L, lang } = useLang();
  const { it, sec } = article;
  const comment = <Obtention data={data} genre={rubrique} id={it.id} voir={voir} />;
  const bac = isSandbox(build);
  const enBac = (ops, vers) => <button className="btn small" onClick={() => essayerEnBac({ ops, vers, copie: false })}><Icone nom="fiole" taille={16} /> Essayer dans le bac à sable</button>;
  const monde = { it, sec, data, build, voir, montrer, chercherDans };
  if (rubrique === 'glossaire') {
    return (
      <>
        <div className="kw-pop">
          <div className="kw-title">{it.name}</div>
          {it.nameEn && it.nameEn !== it.name && <div className="kw-other">{L.other} : {it.nameEn}</div>}
          <Definition html={it.d} voir={voir} />
          <NonOfficiel maison={it.maison} anglais={it.frManquant} />
          <div className="kw-foot">{it.maison?.includes('definition') ? 'Définition du jeu, traduite par le projet' : 'Définition officielle du jeu'}{it.d.includes('class="kw"') ? '. Cliquez sur un mot souligné pour sa définition.' : ''}</div>
        </div>
        <AussiDansLeWiki data={data} terme={it.id} nom={it.name} trouves={chercherWiki(data, lang, it.name).filter((r) => r.id !== 'glossaire' && r.id !== 'mecaniques')} voir={voir} chercherDans={chercherDans} />
      </>
    );
  }
  if (it.genre === 'acte') return <FicheActe {...monde} />;
  if (it.genre === 'zone') return <FicheZone key={it.id} {...monde} />;
  if (it.genre === 'mecanique') return <FicheMecanique key={it.id} {...monde} />;
  if (it.genre === 'monnaie') return <FicheMonnaie {...monde} />;
  if (it.genre === 'classe') return <FicheClasse {...monde} />;
  if (it.genre === 'ascendance') return <FicheAscendance key={it.id} {...monde} />;
  if (rubrique === 'passifs') {
    const cache = !build.tree.nodes.includes(it.id) && !!graph.raisonCache(build, it.id);
    const canAlloc = !cache && !build.tree.nodes.includes(it.id) && graph.isAllocatable(it, build);
    const d = dist?.get(it.id);
    const instillable = data.objets?.instillables.get(it.id);
    const place = graph.aSaPlace(it, build);
    const versions = graph.versionsDe(data.tree.nodes[it.id]);
    return (
      <>
        <div className="lib-where">{instillable && !it.links?.length ? "Seulement par instillation : il n'est pas relié à l'arbre" : it.ascendancy ? `Ascendance ${graph.ascById[it.ascendancy]?.name} (${graph.classById[graph.ascById[it.ascendancy]?.classId]?.name})` : it.isQuestReward ? `Récompense de quête${it.quest?.name ? ` : ${it.quest.name}` : ''}` : `Arbre commun${d != null ? `, à ${d} point${d > 1 ? 's' : ''} du départ de la classe ${graph.classById[cls]?.name}` : ''}`}{it.copies > 1 ? `, présent ${it.copies} fois` : ''}</div>
        <div className="lib-image"><PassiveIcon node={it} graph={graph} build={build} sprites={data.sprites} taille={112} cadre /></div>
        <PassiveTooltip node={it} graph={graph} build={build} floating={false} />
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          {cache && <button className="btn small" onClick={() => montrer([it.id], { deblocage: true })}>Comment le débloquer</button>}
          {place && <button className="btn small" onClick={() => montrer(it.ids || [it.id], { zoom: it.ids?.length > 1 ? 0.03 : undefined })}>{it.copies > 1 ? `Voir les ${it.copies} dans l'arbre` : "Voir dans l'arbre"}</button>}
          {it.ascendancy && graph.ascById[it.ascendancy] && <button className="btn small" onClick={() => voir('ascendances', it.ascendancy)}>Voir l'ascendance</button>}
          {canAlloc && <button className="btn small" onClick={() => doOps({ op: 'allocate', nodes: [it.id] })}>Allouer (avec chemin)</button>}
        </div>
        {instillable && (
          <section className="obtention">
            <h3>L'instiller sur une amulette</h3>
            <p>Avec ces trois Émotions liquides, dans cet ordre, une amulette l'attribue sans dépenser de point.</p>
            <RecetteInstillation talent={instillable} voir={(id) => voir('artisanat', id)} />
          </section>
        )}
        {versions.length > 0 && (
          <section className="obtention">
            <h3>Il change selon {versions.some((v) => v.ascendance) ? "l'ascendance" : 'la classe'}</h3>
            <ul className="talents versions">
              {versions.map((v) => (
                <li key={v.cle}><button onClick={() => voir('ascendances', v.cle)}><span><b>{v.name}</b> <span className="muted">{v.qui}</span>{v.stats.map((e) => <span key={e} className="talent-effet">{e}</span>)}</span></button></li>
              ))}
            </ul>
          </section>
        )}
        {!place && it.ascendancy && <HorsArbre data={data} build={build} />}
      </>
    );
  }
  if (rubrique === 'affixes') return <FicheAffixe key={it.id} it={it} data={data} voir={voir} chercherDans={chercherDans} depuis={depuis?.rubrique === 'bases' ? trouverArticle(data, lang, 'bases', depuis.id)?.it.id : null} classe={classe} />;
  if (rubrique === 'ameliorations') return it.genre === 'forge' ? <FicheForge it={it} data={data} voir={voir} /> : <FicheFacon it={it} data={data} voir={voir} />;
  if (it.genre === 'talent') return <FicheTalent it={it} data={data} build={build} voir={voir} montrer={montrer} essayerEnBac={essayerEnBac} />;
  if (rubrique === 'artisanat' || rubrique === 'delire') {
    const o = data.objets;
    const instille = [...o.instillables.values()].filter((t) => t.emotions.some((e) => e.id === it.id)).length;
    const donne = garantiesDe(o, it, lang).map((g) => ({ ...g, sur: `${g.sur}${g.hasard ? " (l'un de ceux-ci, au hasard)" : ''}` }));
    const conditions = [
      it.modMin && `Le modificateur ajouté est au moins de niveau ${it.modMin} : ses Paliers les plus faibles ne tombent pas.`,
      it.objetMax && `Seulement sur un objet de niveau ${it.objetMax} ou moins.`,
      it.niveau > 1 && `Tombe ${aPartirDe(data.monde, it.niveau, lang).texte}.`,
    ].filter(Boolean);
    return (
      <>
        <div className="lib-where">{sec?.title || "Objet d'artisanat"}</div>
        {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
        <ArtisanatTooltip objet={it} donne={donne} conditions={conditions} />
        {comment}
        <AffixesGarantis data={data} it={it} voir={voir} />
        {instille > 0 && (
          <section className="obtention">
            <h3>Sur une amulette</h3>
            <p>Avec deux autres Émotions liquides, elle instille un Talent éminent : {instille} recettes la contiennent.</p>
            <button className="btn small" onClick={() => (choisirEmotions ? choisirEmotions([it.id]) : voir('delire', it.id))}>{choisirEmotions ? `Voir ces ${instille} recettes` : 'Voir les recettes de Délire'}</button>
          </section>
        )}
        <p className="small muted" style={{ textAlign: 'center' }}>Pour savoir quand l'utiliser : dans le bac à sable, page Équipement, choisissez un objet et ses affixes, puis « Comment le fabriquer ».</p>
      </>
    );
  }
  if (rubrique === 'augmentations') {
    const o = data.objets;
    const donne = it.effets.map((e) => ({
      sur: o.categoriesAug.get(e.categorie)?.nom[lang] || e.categorie,
      effets: [...(e.texte?.[lang] || []), ...(e.texteLie?.[lang] || []).map((t) => `${L.lie} ${t}`)],
    }));
    const conditions = [
      it.niveau > 1 && `Demande le niveau ${it.niveau}.`,
      it.limite && `Limitée à ${it.limite.nombre || 1}.`,
      it.liee && 'Ne se retire plus une fois enchâssée.',
      it.interdite?.unique && 'Ne va pas dans un objet Unique.',
      it.interdite?.corrompu && 'Ne va pas dans un objet Corrompu.',
    ].filter(Boolean);
    return (
      <>
        <div className="lib-where">{o.typesAug.find((t) => t.id === it.type)?.nom[lang]}</div>
        {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
        <ArtisanatTooltip objet={it} donne={donne} conditions={conditions} />
        <OuEnchasser data={data} it={it} chercherDans={chercherDans} />
        {comment}
      </>
    );
  }
  if (rubrique === 'gemmes') {
    return (
      <>
        <div className="lib-where">{gemClassLabel(it, graph)}{it.tier ? `, Palier ${it.tier}` : ''}</div>
        {it.iconUrl && <div className="lib-image"><img className="gemme" src={img(it.iconUrl)} alt="" /></div>}
        <GemTooltip gem={it} floating={false} />
        {it.grantedBy && graph.ascById[it.grantedBy] && <div className="row wrap suites"><button className="btn small" onClick={() => voir('ascendances', it.grantedBy)}>Voir l'ascendance : {graph.ascById[it.grantedBy].name}</button></div>}
        <GemmeNiveaux gemme={it} build={build} />
        <Compatibles key={it.id} data={data} gemme={it} voir={voir} />
        {comment}
        {it.kind !== 'support' && it.kind !== 'lineage' && (
          <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
            {enBac([{ op: 'addSkill', gems: [it.id] }], 'skills')}
            {!bac && <button className="btn small" onClick={() => { doOps({ op: 'addSkill', gems: [it.id] }); aller('skills'); }}>Ajouter à votre build</button>}
          </div>
        )}
        {(it.kind === 'support' || it.kind === 'lineage') && <p className="small muted" style={{ textAlign: 'center' }}>Elle s'ajoute depuis la page Gemmes, sous l'aptitude à soutenir : seuls les soutiens compatibles avec chaque aptitude y sont proposés.</p>}
      </>
    );
  }
  const unique = rubrique === 'uniques';
  const base = data.objets.bases.get(unique ? data.objets.uniques.get(it.id)?.base : it.id);
  const sub = unique ? sousTypes(data).get(it.baseEn) : it.pob?.subType;
  return (
    <>
      <div className="lib-where">
        {it.classFr}
        {sub ? `, défense : ${defenceLabel(sub)}` : ''}, niveau {itemLevel(it)}
      </div>
      {it.iconUrl && <div className="lib-image"><img src={img(it.iconUrl)} alt="" /></div>}
      <ItemTooltip item={unique ? { ...it, rarity: 'UNIQUE', implicitsFr: it.implicits, explicitsFr: it.explicits } : { ...it, rarity: 'NORMAL' }} floating={false} showEn />
      {unique && (
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          {!bac && enBac([{ op: 'equip', slot: it.itemClass === 'Jewel' ? 'joyau' : it.slots[0], unique: it.id }], 'items')}
          {!equipementVerrouille(build) && it.itemClass === 'Jewel' && <button className="btn small" onClick={async () => (await doOps({ op: 'equip', slot: 'joyau', unique: it.id })) && aller('items')}>Enchâsser dans une Châsse libre</button>}
          {it.slots.filter((slot) => !slotVerrouille(build, slot) && ensembleDuSlot(slot) <= nombreEnsembles(build, graph) && (!estSlotEcuyer(slot) || slotShown(slot, build, unlockedSlots(build, graph)))).map((slot) => (
            <button key={slot} className="btn small" onClick={() => { doOps({ op: 'equip', slot, unique: it.id }); aller('items'); }}>{bac ? 'Équiper' : 'Équiper sur votre build'} : {SLOT_LABEL[slot] || slot}</button>
          ))}
        </div>
      )}
      {!unique && (it.slots?.length > 0 || it.itemClass === 'Jewel') && (
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          <button className="btn small" onClick={() => essayerEnBac({ ops: [{ op: 'equip', slot: it.itemClass === 'Jewel' ? 'joyau' : it.slots[0], item: nouvelObjet(data.objets.bases.get(it.id), { niveau: 100 }) }], copie: false })}><Icone nom="fiole" taille={16} /> Le fabriquer dans le bac à sable</button>
        </div>
      )}
      {unique && <AmeliorerUnique data={data} id={it.id} voir={voir} />}
      {comment}
      {unique ? <BaseDeUnique data={data} unique={it} voir={voir} /> : <LiensDeBase data={data} base={base} voir={voir} />}
      {base && <Enchasser data={data} base={base} unique={unique} chercherDans={chercherDans} />}
      {base && <AffixesDeBase key={it.id} data={data} base={base} voir={voir} seulement={unique ? ['corruption'] : undefined} />}
    </>
  );
}
