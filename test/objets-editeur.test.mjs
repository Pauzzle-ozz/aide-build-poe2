// Éditeur d'objets (src/core/items-editeur.mjs) : limites d'affixes, Paliers permis par le niveau de l'objet, changement
// de rareté et de base, et ce qu'on propose dans une case vide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { affixesAjoutables, creerObjet, decrireObjet, limitesAffixes, paliersBase, placesAffixes, qualiteMaxObjet } from '../src/core/items-model.mjs';
import { aChercher, affixesEnTrop, ajouterAffixe, armesDesAptitudes, basesConseillees, changerBase, changerPalier, changerRarete, choixAffixes, deuxMains, famillesAffixes, niveauManquant, nouvelObjet, prerequisManquants, raretesDeBase, resistancesManquantes, specDe } from '../src/core/items-editeur.mjs';

const data = loadData();
const o = data.objets;
// par nom anglais : les noms français peuvent être affinés
const base = (en) => o.basesListe.find((b) => b.nom.en === en && !b.cachee);
const TIARE = base('Kamasan Tiara');
const mod = (id) => o.mods.get(id);
const remplir = (spec, genre, n) => {
  for (let i = 0; i < n; i++) spec = ajouterAffixe(spec, affixesAjoutables(o, spec, { genre })[0]);
  return spec;
};

test('nouvel objet : rare au niveau du personnage, implicites de la base ; un Flacon est magique', () => {
  const s = nouvelObjet(TIARE, { niveau: 82 });
  assert.equal(s.rarity, 'RARE');
  assert.equal(s.niveauObjet, 82);
  assert.equal(nouvelObjet(TIARE, { niveau: 10 }).niveauObjet, 75, 'jamais sous le niveau de la base');
  const flacon = o.basesListe.find((b) => b.classe === 'LifeFlask' && !b.cachee);
  assert.deepEqual(raretesDeBase(flacon), ['NORMAL', 'MAGIC']);
  assert.equal(nouvelObjet(flacon).rarity, 'MAGIC');
  assert.ok(creerObjet(o, s).name);
});

test('préfixes et suffixes permis : rareté, puis bases qui les changent', () => {
  assert.deepEqual(limitesAffixes(o, nouvelObjet(TIARE)), { prefixes: 3, suffixes: 3 });
  const crepuscule = nouvelObjet(base('Dusk Ring'));
  assert.deepEqual(limitesAffixes(o, crepuscule), { prefixes: 4, suffixes: 2 });
  assert.deepEqual(limitesAffixes(o, { ...crepuscule, rarity: 'MAGIC' }), { prefixes: 2, suffixes: 0 });
  assert.deepEqual(limitesAffixes(o, { ...crepuscule, rarity: 'NORMAL' }), { prefixes: 0, suffixes: 0 });
  assert.deepEqual(limitesAffixes(o, nouvelObjet(base('Tenebrous Ring'))), { prefixes: 1, suffixes: 5 });
  // la place en plus sert vraiment
  const plein = remplir(crepuscule, 'prefixe', 4);
  assert.equal(placesAffixes(o, plein).prefixes, 4);
  assert.equal(affixesAjoutables(o, plein, { genre: 'prefixe' }).length, 0);
});

test('qualité maximale : 20 %, plus celle de la base', () => {
  assert.equal(qualiteMaxObjet(o, nouvelObjet(TIARE)), 20);
  const arc = o.basesListe.find((b) => b.classe === 'Bow' && !b.cachee && (b.implicites || []).some((i) => mod(i)?.stats?.some(([id]) => id === 'local_maximum_quality_+')));
  assert.equal(qualiteMaxObjet(o, nouvelObjet(arc)), 40);
  assert.equal(qualiteMaxObjet(o, nouvelObjet(base('Ruby Ring'))), 0);
});

test('affixes proposés : un par famille, au plus haut Palier permis par le niveau de l’objet', () => {
  const vie = (niveauObjet) => choixAffixes(o, { ...nouvelObjet(TIARE), niveauObjet }, 'prefixe').flatMap((t) => t.affixes).find((a) => a.mod.groupe === 'IncreasedLife');
  assert.equal(vie(100).palier, 1);
  const bas = vie(30);
  assert.ok(bas.palier > 1 && bas.mod.niveau <= 30);
  assert.equal(bas.nombre, vie(100).nombre, 'le nombre de Paliers ne dépend pas du niveau');
  const themes = choixAffixes(o, nouvelObjet(TIARE, { niveau: 90 }), 'suffixe', { utiles: ['ColdResistance', 'FireResistance'] });
  assert.equal(themes[0].theme, 'utiles');
  assert.deepEqual(themes[0].affixes.map((a) => a.mod.groupe), ['ColdResistance', 'FireResistance'], 'dans l’ordre demandé');
  const groupes = themes.flatMap((t) => t.affixes.map((a) => a.mod.groupe));
  assert.equal(new Set(groupes).size, groupes.length, 'chaque famille une seule fois');
  // une famille déjà sur l'objet n'est plus proposée
  const avec = ajouterAffixe(nouvelObjet(TIARE, { niveau: 90 }), themes[0].affixes[0].mod);
  assert.ok(!choixAffixes(o, avec, 'suffixe').some((t) => t.affixes.some((a) => a.mod.groupe === 'ColdResistance')));
});

test('familles : du Palier 1 au dernier, comme les Paliers du jeu', () => {
  const pal = paliersBase(o, TIARE);
  for (const [cle, mods] of famillesAffixes(o, TIARE)) mods.forEach((m, i) => assert.equal(pal.get(m.id).palier, i + 1, cle));
});

test('changer de Palier garde la place dans la plage', () => {
  const [un, deux] = famillesAffixes(o, TIARE).get('prefixe|IncreasedLife');
  const [[, min1, max1]] = un.stats;
  const [[, min2, max2]] = deux.stats;
  assert.deepEqual(changerPalier(o, { id: un.id, valeurs: [max1] }, deux), { id: deux.id, valeurs: [max2] });
  assert.deepEqual(changerPalier(o, { id: un.id, valeurs: [min1], fracture: true }, deux), { id: deux.id, valeurs: [min2], fracture: true });
  assert.deepEqual(changerPalier(o, { id: un.id }, deux).valeurs, [max2], 'sans valeur choisie : le haut de la plage');
});

test('niveau de l’objet trop bas pour ses affixes', () => {
  const s = ajouterAffixe(nouvelObjet(TIARE, { niveau: 82 }), famillesAffixes(o, TIARE).get('prefixe|IncreasedLife')[0]);
  assert.equal(niveauManquant(o, s), null);
  const requis = mod(s.mods[0].id).niveau;
  assert.equal(niveauManquant(o, { ...s, niveauObjet: requis }), null);
  assert.equal(niveauManquant(o, { ...s, niveauObjet: requis - 1 }), requis);
  assert.equal(niveauManquant(o, { ...s, niveauObjet: undefined }), null, 'niveau inconnu : rien à dire');
});

test('changer de rareté : les affixes en trop s’en vont, et le nom avec', () => {
  const s = { ...remplir(remplir(nouvelObjet(TIARE, { niveau: 82 }), 'prefixe', 2), 'suffixe', 2), nom: 'Couronne du soir' };
  const m = changerRarete(o, s, 'MAGIC');
  assert.deepEqual(m.mods.map((l) => l.id), [s.mods[0].id, s.mods[2].id]);
  assert.equal(m.nom, undefined);
  assert.equal(changerRarete(o, s, 'NORMAL').mods.length, 0);
  assert.equal(s.mods.length, 4, 'la description de départ n’est pas modifiée');
  assert.deepEqual(affixesEnTrop(o, { ...s, rarity: 'MAGIC' }), { prefixes: 1, suffixes: 1 });
});

test('changer de base : les affixes communs restent, les autres sont annoncés', () => {
  const es = famillesAffixes(o, TIARE).get('prefixe|LocalEnergyShieldPercent')[0];
  const vie = famillesAffixes(o, TIARE).get('prefixe|IncreasedLife')[2];
  let s = { ...ajouterAffixe(ajouterAffixe(nouvelObjet(TIARE, { niveau: 82 }), es), vie), qualite: 20 };
  const { spec, retires } = changerBase(o, s, base('Imperial Greathelm') || o.basesListe.find((b) => b.classe === 'Helmet' && !b.cachee && b.defenses?.armure && !b.defenses.bouclierEnergie && b.niveau >= 75));
  assert.deepEqual(retires, [es.id]);
  assert.deepEqual(spec.mods, [{ id: vie.id, valeurs: s.mods[1].valeurs }]);
  assert.equal(spec.qualite, 20);
  assert.ok(creerObjet(o, spec).name);
  // une bague n'a pas de qualité, et ses propres implicites
  const bague = changerBase(o, { ...s, mods: [] }, base('Ruby Ring')).spec;
  assert.equal(bague.qualite, undefined);
  assert.deepEqual(bague.implicites.map((l) => l.id), base('Ruby Ring').implicites);
});

test('objet équipé → description → objet : rien ne se perd', () => {
  const s = { ...remplir(remplir(nouvelObjet(TIARE, { niveau: 82 }), 'prefixe', 3), 'suffixe', 3), nom: 'Essai', qualite: 12 };
  const item = creerObjet(o, s);
  assert.deepEqual(creerObjet(o, specDe(item)), item);
});

test('prérequis : niveau et attributs qui manquent au personnage', () => {
  const d = decrireObjet(o, creerObjet(o, nouvelObjet(TIARE)), 'fr');
  assert.deepEqual(d.attributsRequis, { int: TIARE.attributs.int });
  assert.deepEqual(prerequisManquants(d, { niveau: 80, stats: { Str: 0, Dex: 0, Int: 200 } }), []);
  assert.deepEqual(prerequisManquants(d, { niveau: 60, stats: { Str: 0, Dex: 0, Int: 50 } }), [
    { genre: 'niveau', requis: 75, actuel: 60 },
    { genre: 'int', requis: TIARE.attributs.int, actuel: 50 },
  ]);
  assert.deepEqual(prerequisManquants(d, { niveau: 80 }), [], 'sans calcul, les attributs ne sont pas jugés');
});

const STATS = { Str: 20, Dex: 150, Int: 150, FireResist: -55, FireResistMax: 75, ColdResist: 40, ColdResistMax: 75, LightningResist: 75, LightningResistMax: 75, ChaosResist: 0, ChaosResistMax: 75 };

test('à chercher : Vie, Vitesse de Déplacement sur des bottes, Résistances qui manquent', () => {
  assert.deepEqual(resistancesManquantes(STATS), { FireResistance: 130, ColdResistance: 35, ChaosResistance: 75 });
  assert.deepEqual(aChercher(o, TIARE, { niveau: 90, stats: STATS }).map((x) => x.groupe), ['IncreasedLife', 'FireResistance', 'ColdResistance', 'ChaosResistance']);
  const bottes = o.basesListe.find((b) => b.classe === 'Boots' && !b.cachee);
  assert.ok(aChercher(o, bottes, { niveau: 90, stats: STATS }).some((x) => x.groupe === 'MovementVelocity'));
  assert.ok(!aChercher(o, TIARE, { stats: { ...STATS, ChaosInoculation: true } }).some((x) => x.groupe === 'IncreasedLife'));
  assert.ok(aChercher(o, TIARE, { niveau: 20 }).every((x) => x.mod.niveau <= 20));
});

test('bases conseillées : portables, une par sorte de défense, bijoux qui comblent un manque', () => {
  const casques = basesConseillees(o, 'Helmet', { niveau: 90, stats: STATS, defenses: ['Evasion', 'Energy Shield'] });
  assert.equal(casques.length, 3);
  for (const b of casques) {
    assert.ok(!b.defenses.armure && !b.runeforgee && b.niveauRequis >= 75, b.nom.fr);
    assert.ok(Object.entries(b.attributs).every(([k, v]) => v <= { for: 20, dex: 150, int: 150 }[k]), b.nom.fr);
  }
  for (const niveau of [1, 30]) for (const b of basesConseillees(o, 'Helmet', { niveau })) assert.ok(b.niveauRequis <= niveau && !/Golden/.test(b.nom.en), b.nom.fr);
  const [premiere] = basesConseillees(o, 'Ring 1', { niveau: 60, stats: STATS });
  assert.deepEqual(mod(premiere.implicites[0]).stats[0][0], 'fire_and_cold_damage_resistance_%');
  assert.ok(basesConseillees(o, 'Flask 1', { niveau: 60 }).length === 3);
  assert.ok(basesConseillees(o, 'Weapon 1', { niveau: 60, classes: ['Warstaff'] }).every((b) => b.classe === 'Warstaff'));
});

test('type d’arme : celui que les aptitudes demandent ; arme à deux mains et main secondaire', () => {
  const b = createBuild({ class: 'Monk', level: 60 });
  assert.equal(armesDesAptitudes(o, b, data.gemsById, 'Weapon 1'), null);
  const gemme = (classes) => data.gems.find((g) => g.kind === 'skill' && g.obtention === 'taillable' && String(g.weaponClasses) === classes);
  applyOp(data, b, { op: 'addSkill', gems: [gemme('Warstaff').id] });
  assert.deepEqual(armesDesAptitudes(o, b, data.gemsById, 'Weapon 1'), ['Warstaff']);
  assert.equal(armesDesAptitudes(o, b, data.gemsById, 'Weapon 2'), null);
  const spec = nouvelObjet(basesConseillees(o, 'Weapon 1', { niveau: 60, classes: ['Warstaff'] })[0], { niveau: 60 });
  applyOp(data, b, { op: 'equip', slot: 'Weapon 1', item: spec });
  assert.equal(deuxMains(o, b, 'Weapon 2')?.baseId, spec.baseId);
  assert.equal(deuxMains(o, b, 'Weapon 2 Swap'), null);
  applyOp(data, b, { op: 'equip', slot: 'Weapon 1', item: nouvelObjet(o.basesListe.find((x) => x.classe === 'Bow' && !x.cachee)) });
  assert.equal(deuxMains(o, b, 'Weapon 2'), null, 'un arc laisse sa place au Carquois');
});
