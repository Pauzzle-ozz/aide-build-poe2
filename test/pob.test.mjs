// Import / export Path of Building PoE2 0.27 (format 1.0) : src/core/pob.mjs avec les vraies données 1.0.
// L'exemple d'import est écrit à la main d'après ce qu'écrit PoB 0.27 (PassiveSpec / SkillsTab / ItemsTab:Save).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { pobXmlToBuild, buildToPobXml, encodePobCode, decodePobCode } from '../src/server/pob.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { createBuild, normalizeBuild } from '../src/core/build-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { creerObjet } from '../src/core/items-model.mjs';
import { itemToPobText } from '../src/core/items-text.mjs';

const data = loadData();
const g = data.graph;
const parNom = (en) => Object.values(g.tree.nodes).find((x) => x.nameEn === en);
const gemme = (en) => data.gems.find((x) => x.nameEn === en && !x.id.includes('Unique'));

function buildDuelliste() {
  const b = normalizeBuild(createBuild({ name: 'Essai PoB', class: 'Duelist', ascendancy: 'Master at Arms', level: 60 }));
  applyOp(data, b, { op: 'allocate', nodes: ['Manifold Master'] }); // ouvre l'Ensemble d'armes n°3
  applyOp(data, b, { op: 'allocate', nodes: ['Lessons in War'], variant: 2 });
  applyOp(data, b, { op: 'allocate', nodes: ['Weapon Mastery: Malice'], weaponSet: 3 });
  applyOp(data, b, { op: 'setAllAttributes', attribute: 'Force' });
  applyOp(data, b, { op: 'addSkill', gems: ['Perforation', { gemId: gemme('Brink I').id }], label: 'Attaque' });
  applyOp(data, b, { op: 'equip', slot: 'Ceinture', unique: 'La Grinceinture' });
  b.notes = 'Notes « en français »';
  return b;
}

test('export au format PoB 0.27 : classe, ascendance, ensembles d\'armes, variantes, gemmes', () => {
  const b = buildDuelliste();
  const xml = buildToPobXml(b, data);
  const cls = g.classById.Duelist;
  const asc = g.ascById['Master at Arms'];
  assert.match(xml, new RegExp(`classId="${cls.integerId}" ascendClassId="${asc.index}" classInternalId="${cls.integerId}" ascendancyInternalId="${asc.internalId}"`));
  assert.match(xml, new RegExp(`<WeaponSet3 nodes="${parNom('Weapon Mastery: Malice').id}"/>`));
  const lecons = parNom('Lessons in War');
  assert.match(xml, new RegExp(`<VariantOverride nodeId="${lecons.id}" effectId="${lecons.variants[1].effectId}"/>`));
  // gemId = objet du jeu (BaseItemTypes, ce que PoB cherche en premier), variantId = GemEffects
  const brink = gemme('Brink I');
  assert.ok(brink.itemId?.startsWith('Metadata/Items/Gem/'), 'Acharnement I : objet du jeu différent de notre identifiant');
  assert.match(xml, new RegExp(`gemId="${brink.itemId}" variantId="${brink.id.replace('Metadata/Items/Gems/SkillGem', '')}"`));
  assert.match(xml, /<Items activeItemSet="1" weaponSet="1">/);
  assert.match(xml, /<ItemSet id="1" title="Default" weaponSet="1">/);
  assert.match(xml, /<Slot name="Belt" itemId="1"\/>/);
});

test('aller-retour export → code → import : le build revient à l\'identique', () => {
  const b = buildDuelliste();
  const code = encodePobCode(buildToPobXml(b, data));
  assert.match(code, /^[\w-]+=*$/, 'code PoB (base64 « url »)');
  const { build: r, warnings } = pobXmlToBuild(decodePobCode(code), data);
  assert.deepEqual(warnings, []);
  assert.equal(r.name, 'Essai PoB');
  assert.deepEqual([r.class, r.ascendancy, r.level], ['Duelist', 'Master at Arms', 60]);
  for (const k of ['nodes', 'weaponSet1', 'weaponSet2', 'weaponSet3', 'variants', 'attributes']) assert.deepEqual(r.tree[k], b.tree[k], k);
  assert.deepEqual(r.skills.map((s) => [s.label, s.gems.map((x) => x.gemId)]), b.skills.map((s) => [s.label, s.gems.map((x) => x.gemId)]));
  assert.deepEqual(Object.keys(r.items), ['Belt']);
  assert.equal(r.items.Belt.unique ?? r.items.Belt.name, b.items.Belt.unique ?? b.items.Belt.name);
  assert.equal(r.notes, b.notes);
});

/** Un export de PoB 0.27, écrit à la main (Moine, Acolyte de Chayula). */
function exemplePob() {
  const moine = g.classById.Monk;
  const chayula = g.ascById['Acolyte of Chayula'];
  const b = normalizeBuild(createBuild({ class: 'Monk', ascendancy: 'Acolyte of Chayula', level: 40 }));
  // un notable proche, et un autre dans l'Ensemble d'armes n°2
  const proche = (mode) => [...g.distances(b, mode)].filter(([id]) => g.node(id).type === 'notable' && !g.ascendancyOf(g.node(id), b)).sort((x, y) => x[1] - y[1])[0][0];
  applyOp(data, b, { op: 'allocate', nodes: [proche(0)] });
  applyOp(data, b, { op: 'allocate', nodes: [proche(2)], weaponSet: 2 });
  const depart = g.startNodes(b);
  const choc = gemme('Herald of Ice');
  const dissiper = data.gems.find((x) => x.itemId === 'Metadata/Items/Gem/SupportGemDissipate');
  const treeNode = parNom('Lessons in War') || Object.values(g.tree.nodes).find((n) => n.type === 'notable');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build ascendClassName="Acolyte of Chayula" characterLevelAutoMode="false" className="Monk" level="40" mainSocketGroup="1" targetVersion="0_1" viewMode="TREE"/>
  <Tree activeSpec="1">
    <Spec ascendClassId="${chayula.index}" ascendancyInternalId="${chayula.internalId}" classId="${moine.integerId}" classInternalId="${moine.integerId}" masteryEffects="" nodes="${[...depart, ...b.tree.nodes, ...b.tree.weaponSet2, 999999].join(',')}" secondaryAscendClassId="nil" title="Moine importé" treeVersion="${g.tree.version}">
      <WeaponSet2 nodes="${b.tree.weaponSet2.join(',')}"/>
      <Sockets>
        <Socket nodeId="344" itemId="7"/>
        <Socket nodeId="2491" itemId="0"/>
      </Sockets>
      <Overrides/>
    </Spec>
  </Tree>
  <Skills activeSkillSet="1" defaultGemLevel="normalMaximum" defaultGemQuality="0" showLegacyGems="false">
    <SkillSet id="1">
      <Skill enabled="true" includeInFullDPS="nil" label="" mainActiveSkill="1" mainActiveSkillCalcs="1" set1="true" set2="true" set3="true" source="Tree:${treeNode.id}">
        <Gem corruptLevel="nil" count="1" enabled="true" gemId="${choc.id}" level="10" nameSpec="Herald of Ice" quality="0" skillId="${choc.skillId}" variantId="${choc.id.replace('Metadata/Items/Gems/SkillGem', '')}"/>
        <Gem corruptLevel="nil" count="1" enabled="true" gemId="${dissiper.itemId}" level="1" nameSpec="Harmonic Remnants I" quality="0" skillId="${dissiper.skillId}"/>
      </Skill>
      <Skill enabled="true" label="Inconnue" mainActiveSkill="1">
        <Gem enabled="true" gemId="Metadata/Items/Gem/SkillGemQuiNExistePas" level="1" nameSpec="Nothing" skillId="NothingPlayer"/>
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1" showStatDifferences="true" weaponSet="1">
    <Item id="1">Rarity: UNIQUE
Headhunter
Heavy Belt
Implicits: 0
Unique ID: 0123
Item Level: 80</Item>
    <Item id="5">Rarity: MAGIC
Sustained Gargantuan Mana Flask of the Wide
Item Level: 41</Item>
    <Item id="7">Rarity: RARE
Ghoul Spark
Time-Lost Diamond
Item Level: 80</Item>
    <Item id="9">Rarity: RARE
Brute Grip
Leather Belt
Item Level: 50</Item>
    <ItemSet id="1" title="Default" weaponSet="1">
      <Slot itemId="0" itemPbURL="" name="Weapon 1"/>
      <Slot itemId="9" itemPbURL="" name="Weapon 1 Swap"/>
      <Slot itemId="1" itemPbURL="" name="Belt"/>
      <Slot itemId="5" itemPbURL="" name="Flask 2"/>
      <Slot itemId="7" itemPbURL="" name="Helmet Jewel Socket 1"/>
      <RuneSlot runeName="None" slotName="Helmet Rune #1"/>
      <RuneSlot runeName="Iron Rune" slotName="Gloves Rune #1"/>
    </ItemSet>
  </Items>
  <Notes>^xE05030Couleur^7 retirée</Notes>
</PathOfBuilding2>`;
  return { xml, b, treeNode, choc, dissiper };
}

test('import d\'un export PoB 0.27 : arbre, gemmes (identifiants du jeu), emplacements non gérés signalés', () => {
  const { xml, b, treeNode, choc, dissiper } = exemplePob();
  const { build: r, warnings } = pobXmlToBuild(xml, data);
  assert.deepEqual([r.name, r.class, r.ascendancy, r.level], ['Moine importé', 'Monk', 'Acolyte of Chayula', 40]);
  assert.deepEqual(r.tree.nodes, b.tree.nodes);
  assert.deepEqual(r.tree.weaponSet2, b.tree.weaponSet2);
  // gemmes : variantId, puis gemId de PoB (objet du jeu « Metadata/Items/Gem/… »), libellé de la source
  assert.equal(r.skills.length, 1);
  assert.deepEqual(r.skills[0].gems.map((x) => x.gemId), [choc.id, dissiper.id]);
  assert.equal(r.skills[0].label, `Conférée par « ${treeNode.name} »`);
  assert.ok(r.items.Belt, 'ceinture importée');
  assert.ok(r.items['Weapon 1 Swap'], 'arme de l\'Ensemble d\'armes n°2');
  assert.equal(r.notes, 'Couleur retirée');
  const tout = warnings.join('\n');
  assert.match(tout, /1 nœud\(s\) de l'arbre non reconnus/);
  // joyau gardé dans sa Châsse, avec la raison pour laquelle il ne compte pas
  assert.ok(Object.keys(r.items).some((s) => /^Jewel \d+$/.test(s)), 'joyau de l\'arbre importé');
  assert.match(tout, /Châsse de Joyau près de «\s.+\s» : .*pas attribuée dans l'arbre/);
  assert.match(tout, /Gemme inconnue ignorée : Nothing/);
  assert.match(tout, /Châsse de Joyau \(Casque\) : .*Aucun objet équipé n'offre plus cette Châsse/);
  assert.match(tout, /Rune\(s\) tatouée\(s\) ignorée\(s\), .*Gloves Rune #1 : Iron Rune/);
  assert.doesNotMatch(tout, /Helmet Rune #1/, 'emplacement de rune vide : rien à signaler');
});

test('classe et ascendance retrouvées par les noms quand les identifiants manquent (anciens exports)', () => {
  const xml = `<PathOfBuilding2><Build className="Monk" ascendClassName="Invoker" level="12"/><Tree activeSpec="1"><Spec nodes=""/></Tree></PathOfBuilding2>`;
  const { build: r } = pobXmlToBuild(xml, data);
  assert.deepEqual([r.class, r.ascendancy, r.level], ['Monk', 'Invoker', 12]);
  assert.throws(() => pobXmlToBuild('<Autre/>', data), /Code PoB invalide/);
});

test('deux bases du même nom : la bonne revient, de Path of Building comme d’une copie en jeu', () => {
  const o = data.objets;
  for (const [id, evasion] of [['FourShieldDex11', 124], ['FourShieldDex3Endgame', 148]]) {
    const baseId = `Metadata/Items/Armours/Shields/${id}`;
    const objet = creerObjet(o, { rarity: 'RARE', baseId, nom: 'Essai', implicites: o.bases.get(baseId).implicites.map((i) => ({ id: i })), mods: [] });
    assert.equal(objet.nameEn, 'Essai');
    assert.equal(lireTexteObjet(o, itemToPobText(objet)).objet.baseId, baseId, 'Path of Building écrit l’identifiant');
    for (const [classe, rarete, nom, defense] of [['Item Class: Bucklers', 'Rarity: Rare', 'Ornate Buckler', 'Evasion Rating'], [`Classe d'objet: ${o.classes.get('Buckler').nom.fr}`, 'Rareté: Rare', 'Bocle orné', "Score d'Évasion"]]) {
      const lu = lireTexteObjet(o, [classe, rarete, 'Essai', nom, '--------', `${defense}: ${evasion}`, '--------', 'Item Level: 80'].join('\n'));
      assert.deepEqual([lu.objet.baseId, lu.avertissements], [baseId, []], `${nom} : ${evasion} d’Évasion`);
    }
  }
});
