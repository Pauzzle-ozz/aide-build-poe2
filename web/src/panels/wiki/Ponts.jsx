// D'une fiche du wiki au build ouvert : où irait cet objet, cette gemme ou ce Talent, ce qu'il remplacerait, et un bouton qui le fait puis
// montre le résultat à sa place. Règles : src/core/ponts.mjs. L'équipement importé du jeu ne se modifie pas : on l'essaie sur une copie.
import { useMemo } from 'react';
import { pourAptitude, pourAscendance, pourAugmentation, pourInstillation, pourObjet, pourSoutien } from '@core/ponts.mjs';
import { useDialog } from '../../components/Dialog.jsx';
import Icone from '../../components/Icone.jsx';
import { nomObjet, useLang } from '../../lang.jsx';
import { estEssai } from '@core/essai-id.mjs';
import { isSandbox } from '../../sandbox.js';
import { nomCase } from '../equipement/commun.js';
import { useOctroyees } from '../SkillsPanel.jsx';

/** Ce que les ponts font sur le build : modifier, puis aller voir. ctx : { build, doOps, voirObjet, voirAptitude, essayer } */
function useVers({ doOps, voirObjet, voirAptitude, essayer }) {
  return {
    /** Équiper, enchâsser une Rune, instiller ; sur l'équipement du jeu, dans une copie. */
    objet: async (l) => {
      if (l.verrouille) return essayer({ ops: [l.op], slot: l.slot });
      const r = await doOps(l.op);
      if (r) voirObjet(r.results.find((x) => x?.slot)?.slot || l.slot);
    },
    aptitude: async (op) => {
      const r = await doOps(op);
      const s = r?.results.find((x) => x?.skill)?.skill;
      if (s) voirAptitude(s.id);
    },
  };
}

/** Une ligne : où, ce que ça change, et le bouton. */
const Ligne = ({ ou, dit, bouton, agir, essai }) => (
  <li>
    <span className="pont-ou"><b>{ou}</b>{dit && <span className="muted">{dit}</span>}</span>
    {agir && <button className="btn small" aria-label={`${bouton} : ${ou}`} onClick={agir}>{essai && <Icone nom="fiole" taille={16} />} {bouton}</button>}
  </li>
);

/** essai : { ops, vers }, ce que fait « L'essayer d'abord » : dans l'essai du build, qui ne change pas ; verrou : l'équipement vient du jeu, chaque ligne s'essaie déjà. */
function Section({ build, essayer, children, vide, verrou, essai }) {
  const libre = isSandbox(build) || estEssai(build);
  return (
    <section className="obtention ponts">
      <h3>{!libre ? 'Sur votre build' : isSandbox(build) ? 'Dans le bac à sable' : 'Dans votre essai'}</h3>
      {vide ? <p>{vide}</p> : <ul>{children}</ul>}
      {verrou && <p className="muted">Votre équipement vient du jeu et ne se modifie pas ici : « Essayer » ouvre une copie de votre build, où tout se modifie.</p>}
      {essai && !libre && !verrou && <button className="btn small ghost" title="Dans une copie de votre build, qui ne change pas" onClick={() => essayer(essai)}><Icone nom="fiole" taille={16} /> L'essayer d'abord</button>}
    </section>
  );
}
/** Le premier changement possible, à essayer sur une copie du build. */
const essaiDe = (lignes, vers = 'items') => {
  const l = lignes.find((x) => x.op);
  return l && { ops: [l.op], slot: l.slot, vers };
};

/** Un Unique ou une base : l'identifiant de l'un ou de l'autre. */
export function PontObjet({ unique, base, ...ctx }) {
  const { data, build, voirObjet } = ctx;
  const { lang } = useLang();
  const vers = useVers(ctx);
  const lignes = useMemo(() => pourObjet(data, build, { unique, base }), [data, build, unique, base]);
  if (!lignes.length) return null;
  if (!lignes[0].slot) return <Section {...ctx} vide={lignes[0].chasses ? "Aucune de vos Châsses de Joyau n'est libre pour ce joyau. Retirez-en un, ou prenez une autre Châsse dans l'arbre." : "Votre arbre n'a pas encore de Châsse de Joyau : prenez-en une pour le porter."} />;
  const faire = unique ? 'Équiper' : 'Fabriquer';
  return (
    <Section {...ctx} verrou={lignes.some((l) => l.verrouille && !l.porte)} essai={essaiDe(lignes.filter((l) => !l.porte))}>
      {lignes.map((l) => (
        <Ligne
          key={l.slot} ou={nomCase(data, build, l.slot)} essai={!l.porte && l.verrouille}
          dit={l.porte ? 'Vous le portez déjà' : l.remplace ? `À la place de « ${nomObjet(l.remplace, lang)} »` : 'Rien pour le moment'}
          bouton={l.porte ? 'Voir' : l.verrouille ? 'Essayer' : faire} agir={() => (l.porte ? voirObjet(l.slot) : vers.objet(l))}
        />
      ))}
    </Section>
  );
}

const fois = (n) => (n > 1 ? `déjà ${n} fois dedans` : 'déjà dedans');
/** Une Rune, un Noyau d'âme, une Idole… sur les objets portés. */
export function PontAugmentation({ aug, ...ctx }) {
  const { data, build, voirObjet } = ctx;
  const { lang } = useLang();
  const vers = useVers(ctx);
  const lignes = useMemo(() => pourAugmentation(data, build, aug), [data, build, aug.id]);
  if (!lignes.length) return <Section {...ctx} vide="Aucun des objets que vous portez ne la prend." />;
  return (
    <Section {...ctx} verrou={lignes.some((l) => l.op && l.verrouille)} essai={essaiDe(lignes)}>
      {lignes.map((l) => (
        <Ligne
          key={l.slot} ou={nomObjet(l.item, lang)} essai={!!l.op && l.verrouille}
          dit={[nomCase(data, build, l.slot), l.nombre > 0 && fois(l.nombre), l.limite && !l.nombre ? 'sa limite est atteinte' : !l.op && !l.limite && 'ses Châsses sont pleines', l.op && !l.vides && 'avec une Châsse de plus'].filter(Boolean).join(', ')}
          bouton={!l.op ? 'Voir' : l.verrouille ? 'Essayer' : 'Enchâsser'} agir={() => (l.op ? vers.objet(l) : voirObjet(l.slot))}
        />
      ))}
    </Section>
  );
}

/** Un Talent éminent instillé sur l'amulette portée. */
export function PontInstillation({ talent, ...ctx }) {
  const { data, build, voirObjet } = ctx;
  const { lang } = useLang();
  const vers = useVers(ctx);
  const lignes = useMemo(() => pourInstillation(data, build, talent), [data, build, talent]);
  const nom = (id) => { const t = data.objets.instillables.get(id); return t?.nom[lang] || t?.nom.fr; };
  if (!lignes.length) return <Section {...ctx} vide={build.items?.Amulet ? "Votre amulette ne peut pas recevoir ce Talent : un objet Corrompu ne s'instille plus." : "Vous n'avez pas d'amulette : équipez-en une pour l'instiller."} />;
  const pris = build.tree.nodes.includes(talent);
  return (
    <Section {...ctx} verrou={lignes.some((l) => l.op && l.verrouille)} essai={essaiDe(lignes)}>
      {lignes.map((l) => (
        <Ligne
          key={l.slot} ou={nomObjet(l.item, lang)} essai={!!l.op && l.verrouille}
          dit={l.porte ? "Elle l'attribue déjà" : [pris && 'Votre arbre l\'attribue déjà : il ne compterait pas deux fois', l.remplace && `À la place de « ${nom(l.remplace)} »`].filter(Boolean).join('. ') || nomCase(data, build, l.slot)}
          bouton={l.porte ? 'Voir' : l.verrouille ? 'Essayer' : 'Instiller'} agir={() => (l.porte ? voirObjet(l.slot) : vers.objet(l))}
        />
      ))}
    </Section>
  );
}

/** Un soutien, sous chacune des aptitudes du build qui le prennent. */
export function PontSoutien({ gemme, ...ctx }) {
  const { data, build, voirAptitude } = ctx;
  const vers = useVers(ctx);
  const { complet } = useOctroyees(build, data);
  const lignes = useMemo(() => pourSoutien(data, build, gemme, complet), [data, build, gemme, complet]);
  if (!lignes.length) return <Section {...ctx} vide={complet.skills.length ? 'Aucune de vos aptitudes ne prend ce soutien.' : "Il n'y a pas encore d'aptitude à soutenir : ajoutez-en une d'abord."} />;
  return (
    <Section {...ctx} essai={essaiDe(lignes, 'skills')}>
      {lignes.map((l) => (
        <Ligne
          key={l.id} ou={l.gem.name}
          dit={l.porte ? "Elle l'a déjà" : l.ailleurs ? 'Déjà sur une autre aptitude : un soutien de Lignage ne se met pas deux fois' : l.remplace ? `À la place de « ${l.remplace.name} », de la même Catégorie` : l.plein && 'Ses cinq places sont prises'}
          bouton={l.op ? 'Enchâsser' : 'Voir'} agir={() => (l.op ? vers.aptitude(l.op) : voirAptitude(l.id))}
        />
      ))}
    </Section>
  );
}

/** Une aptitude : l'ajouter au build, ou l'enchâsser dans une de ses Gemmes Méta. */
export function PontAptitude({ gemme, ...ctx }) {
  const { data, build, voirAptitude } = ctx;
  const vers = useVers(ctx);
  const { complet } = useOctroyees(build, data);
  const { siennes, porteuses, op } = useMemo(() => pourAptitude(data, build, gemme, complet), [data, build, gemme, complet]);
  // un objet ou un Talent la donne : elle rejoint la page Gemmes toute seule, on ne l'ajoute pas à la main
  const donnee = { objet: "Un objet la donne : équipez-le, et elle apparaît dans la page Gemmes.", ascendance: "Un Talent la donne : prenez-le dans l'arbre, et elle apparaît dans la page Gemmes." }[gemme.obtention];
  const ajoutable = !siennes.length && !donnee;
  if (donnee && !siennes.length) return <Section {...ctx} vide={donnee} />;
  return (
    <Section {...ctx} essai={ajoutable && { ops: [op], vers: 'skills' }}>
      {ajoutable ? <Ligne ou="Votre page Gemmes" dit="Elle n'y est pas encore" bouton="Ajouter" agir={() => vers.aptitude(op)} />
        : siennes.map((id) => <Ligne key={id} ou="Votre page Gemmes" dit="Elle y est déjà" bouton="Voir" agir={() => voirAptitude(id)} />)}
      {porteuses.map((l) => <Ligne key={l.id} ou={`Dans « ${l.gem.name} »`} dit={l.porte ? 'Elle y est déjà' : l.plein && 'Ses cinq places sont prises'} bouton={l.op ? 'Enchâsser' : 'Voir'} agir={() => (l.op ? vers.aptitude(l.op) : voirAptitude(l.id))} />)}
    </Section>
  );
}

/** Une ascendance de la classe du build, ou d'une autre : la prendre, ou créer un build avec elle. */
export function PontAscendance({ id, ...ctx }) {
  const { data, build, doOps, nouveauBuild } = ctx;
  const dialog = useDialog();
  const { graph } = data;
  const p = useMemo(() => pourAscendance(data, build, id), [data, build, id]);
  const a = graph.ascById[id];
  const choisir = async () => {
    if (p.perdus && !(await dialog.confirm(`Choisir ${a.name} retire de votre arbre ${p.perdus > 1 ? `les ${p.perdus} Talents` : 'le Talent'} de votre ascendance actuelle (${graph.ascById[build.ascendancy]?.name}).`, { title: "Changer d'ascendance", okLabel: "Changer d'ascendance" }))) return;
    doOps(p.op);
  };
  return (
    <Section {...ctx}>
      {p.sienne ? <Ligne ou="Son ascendance" dit="C'est déjà celle-ci" />
        : p.classe ? <Ligne ou="Son ascendance" dit={build.ascendancy ? `À la place de ${graph.ascById[build.ascendancy].name}` : 'Pas encore choisie'} bouton="Choisir" agir={choisir} />
          : <Ligne ou="Un nouveau build" dit={`${isSandbox(build) ? 'Le bac à sable' : 'Votre build'} est de la classe ${graph.classById[build.class].name}, qui n'a pas cette ascendance`} bouton="Créer" agir={() => nouveauBuild({ cls: a.classId, ascendancy: id })} />}
    </Section>
  );
}
