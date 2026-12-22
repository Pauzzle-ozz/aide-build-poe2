// Joyaux (src/core/joyaux.mjs, src/core/calc/joyaux.mjs) : Châsses, règles, rayon, uniques qui changent l'arbre, lecture
// d'un joyau copié, échanges avec Path of Building et avec le jeu, outils de l'assistant.
// Les chiffres eux-mêmes sont comparés à Path of Building par calcul-reference.test.mjs (builds joyaux-1 à joyaux-8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { createBuild, nomEmplacement } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { planJeu } from '../src/core/echanges.mjs';
import { affixesAjoutables, creerObjet, decrireObjet, limitesAffixes } from '../src/core/items-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { itemToPobText } from '../src/core/items-text.mjs';
import { chassesJoyaux, genreChasse, genreJoyau, passifsDansRayon, rayonJoyau, refusJoyau, slotJoyau } from '../src/core/joyaux.mjs';
import { calculerFiche, LIGNE_PAR_ID, origines } from '../src/core/calc/fiche.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import { ouvrirOutils } from './outils-mcp.mjs';

const data = loadData();
const { graph, objets: o } = data;
const { calcul } = chargerReference(data);
const fiche = (b) => calculerFiche(b, data, calcul);
const base = (en) => o.basesListe.find((b) => b.classe === 'Jewel' && b.nom.en === en);
const parNom = (en) => Object.values(graph.nodes).find((n) => n.nameEn === en);
const joyau = (en, mods = [], plus = {}) => creerObjet(o, { baseId: base(en).id, rarity: 'RARE', nom: 'Essai', niveauObjet: 80, mods, ...plus });
const unique = (id, plus = {}) => creerObjet(o, { uniqueId: id, ...plus });
/** Build d'une classe, avec les n Châsses de l'arbre les plus proches attribuées. */
function avecChasses(classe, n, { niveau = 90, ascendance = null, filtre = () => true } = {}) {
  const b = createBuild({ name: 'Essai', class: classe, ascendancy: ascendance, level: niveau });
  const ids = [];
  for (let i = 0; i < n; i++) {
    const d = graph.distances(b);
    const c = Object.values(graph.nodes).filter((x) => genreChasse(x) === 'arbre' && d.has(x.id) && !ids.includes(x.id) && filtre(x)).sort((x, y) => d.get(x.id) - d.get(y.id))[0];
    graph.allocate(b, c.id);
    ids.push(c.id);
  }
  return { b, ids };
}
const poser = (b, slot, item) => { b.items[slot] = item; return chassesJoyaux(b, data).find((c) => c.slot === slot); };

test('Châsses de l’arbre : 60 ordinaires, celles des Voix, le Phylactère ; genres de joyaux', () => {
  const genres = Object.values(graph.nodes).map(genreChasse).filter(Boolean);
  const n = (g) => genres.filter((x) => x === g).length;
  assert.deepEqual([n('arbre'), n('phylactere')], [60, 1]);
  assert.ok(n('senestre') >= 5);
  assert.deepEqual(['Ruby', 'Time-Lost Ruby', 'Timeless Jewel'].map((x) => genreJoyau(base(x))), ['basique', 'rayon', 'intemporel']);
});

test('un joyau rare a 2 préfixes et 2 suffixes au plus, et ses propriétés sont celles du jeu', () => {
  let it = joyau('Emerald');
  assert.deepEqual(limitesAffixes(o, it), { prefixes: 2, suffixes: 2 });
  for (let i = 0; i < 6; i++) {
    const m = affixesAjoutables(o, it)[0];
    if (m) it = creerObjet(o, { ...it, mods: [...it.mods, { id: m.id }] });
  }
  assert.equal(it.mods.length, 4);
  const temps = decrireObjet(o, joyau('Time-Lost Ruby'), 'fr');
  assert.ok(temps.proprietes.some((p) => /^Rayon\s?: Petit$/.test(p.texte)), temps.proprietes.map((p) => p.texte).join());
});

test('Vie et Résistances : un joyau compte dans une Châsse attribuée, plus du tout quand on retire la Châsse', () => {
  const { b, ids: [id] } = avecChasses('Warrior', 1);
  const vie = () => fiche(b).joueur.stats.Life;
  const sans = vie();
  applyOp(data, b, { op: 'equip', slot: slotJoyau(id), base: 'Rubis', rarity: 'RARE', mods: ['JewelArmour'] });
  const c = chassesJoyaux(b, data).find((x) => x.id === id);
  assert.ok(c.actif);
  assert.match(nomEmplacement(c.slot, { graph, build: b }), /^Châsse de Joyau près de «\s.+\s»$/);
  b.items[c.slot] = unique('Grand_Spectrum');
  assert.ok(vie() > sans, `${vie()} > ${sans}`);
  const sources = origines(fiche(b), LIGNE_PAR_ID.get('Life'), { graph, build: b }).groupes.flatMap((g) => g.sources);
  assert.ok(sources.some((x) => x.nom === 'Nuance du Spectre' && x.slot === c.slot && /près de/.test(x.precision)), 'la fiche dit de quel joyau vient la Vie');
  graph.deallocate(b, id);
  const apres = chassesJoyaux(b, data).find((x) => x.slot === c.slot);
  assert.equal(apres.actif, false);
  assert.match(apres.raison, /pas attribuée/);
  assert.equal(vie(), sans);
  graph.allocate(b, id);
  assert.ok(vie() > sans, 'le joyau revient avec sa Châsse');
});

test('limites : 3 Nuance du Spectre au plus, un seul Joyau intemporel', () => {
  const { b, ids } = avecChasses('Mercenary', 4);
  ids.forEach((id, i) => { b.items[slotJoyau(id)] = unique(['Grand_Spectrum', 'Grand_Spectrum__2', 'Grand_Spectrum__3', 'Grand_Spectrum'][i]); });
  const l = chassesJoyaux(b, data);
  assert.equal(l.filter((c) => c.actif).length, 3);
  assert.match(l.find((c) => !c.actif).raison, /Déjà 3 « Nuance du Spectre »/);
  const historiques = o.uniquesListe.filter((u) => /historic/i.test(String(u.limite)));
  assert.ok(historiques.length >= 2);
  const [h1, h2] = historiques;
  b.items = { [slotJoyau(ids[0])]: unique(h1.id), [slotJoyau(ids[1])]: unique(h2.id) };
  assert.equal(chassesJoyaux(b, data).filter((c) => c.actif).length, 1);
});

test('Phylactère cristallin : un joyau basique non unique, dont l’effet double', () => {
  const b = createBuild({ name: 'Liche', class: 'Witch', ascendancy: 'Lich', level: 90 });
  const id = parNom('Crystalline Phylactery').id;
  graph.allocate(b, id);
  const it = joyau('Sapphire', [{ id: 'JewelEnergyShield', valeurs: [12] }]);
  const c = poser(b, slotJoyau(id), it);
  assert.equal(c.genre, 'phylactere');
  assert.ok(c.actif);
  assert.match(refusJoyau(o, c, unique('Grand_Spectrum')), /Joyau basique non-Unique/);
  assert.match(refusJoyau(o, c, joyau('Time-Lost Ruby')), /Joyau basique/);
  assert.throws(() => applyOp(data, b, { op: 'equip', slot: slotJoyau(id), unique: 'Les Chatoyants' }), /Phylactère/);
});

test('Les Voix ouvrent des Châsses Sénestres, qui se referment avec elles', () => {
  const { b, ids: [id] } = avecChasses('Huntress', 1);
  b.items[slotJoyau(id)] = unique('Voices', { variante: 2 });
  const ouvertes = () => chassesJoyaux(b, data).filter((c) => c.genre === 'senestre' && c.ouverte);
  assert.equal(ouvertes().length, 3);
  const [s] = ouvertes();
  assert.match(refusJoyau(o, s, unique('Grand_Spectrum')), /Sénestre/);
  assert.ok(poser(b, s.slot, joyau('Ruby')).actif);
  delete b.items[slotJoyau(id)];
  assert.equal(chassesJoyaux(b, data).find((c) => c.slot === s.slot).actif, false);
});

test('Châsses d’un objet : Tabula Rasa en a six, la Détermination de Safrin veut un Rubis', () => {
  const b = createBuild({ name: 'Essai', class: 'Druid', level: 90 });
  b.items['Body Armour'] = unique('Tabula_Rasa');
  b.items['Ring 1'] = unique('Safrins_Resolve');
  const l = chassesJoyaux(b, data);
  assert.equal(l.filter((c) => c.parent === 'Body Armour').length, 6);
  assert.throws(() => applyOp(data, b, { op: 'equip', slot: 'Ring 1 Jewel Socket 1', base: 'Saphir', rarity: 'RARE' }), /de type Rubis/);
  applyOp(data, b, { op: 'equip', slot: 'Ring 1 Jewel Socket 1', base: 'Rubis', rarity: 'RARE' });
  assert.ok(chassesJoyaux(b, data).find((c) => c.slot === 'Ring 1 Jewel Socket 1').actif);
  assert.equal(nomEmplacement('Body Armour Jewel Socket 2', { graph, build: b }), 'Châsse de Joyau (Armure de torse, Châsse 2)');
  applyOp(data, b, { op: 'unequip', slot: 'Ring 1' });
  assert.match(chassesJoyaux(b, data).find((c) => c.slot === 'Ring 1 Jewel Socket 1').raison, /Aucun objet équipé/);
});

test('rayon : petit par défaut, agrandi par un affixe et par les Lignes telluriques baryaniques, en anneau pour la Métamorphose contrôlée', () => {
  const petit = rayonJoyau(o, graph, joyau('Time-Lost Ruby'));
  assert.equal(petit.id, 'Small');
  const grand = o.modsListe.filter((m) => m.stats?.some(([s]) => s === 'local_jewel_display_radius_change') && m.domaine === 11 && m.genre === 'prefixe');
  assert.ok(grand.length);
  for (const m of grand) assert.ok(rayonJoyau(o, graph, joyau('Time-Lost Ruby', [{ id: m.id }])).max > petit.max, m.id);
  assert.ok(Math.abs(rayonJoyau(o, graph, joyau('Time-Lost Ruby'), { plus: 40 }).max / petit.max - 1.4) < 1e-9);
  assert.equal(rayonJoyau(o, graph, joyau('Ruby')), null);
  const anneau = rayonJoyau(o, graph, unique('Controlled_Metamorphosis'));
  assert.ok(anneau.min > 0 && anneau.max > anneau.min);
  const dedans = passifsDansRayon(graph, 11753, petit);
  assert.ok(dedans.size > 5);
  assert.ok([...dedans].every((id) => graph.node(id).type !== 'jewel'));
});

test('joyau perdu dans le temps : seuls les passifs attribués de son rayon sont renforcés', () => {
  const { b, ids: [id] } = avecChasses('Warrior', 1);
  const mod = o.modsListe.find((m) => m.domaine === 11 && m.passifs === 'mineurs' && /increased Armour$/.test(m.texte.en.join()));
  const it = joyau('Time-Lost Ruby', [{ id: mod.id }]);
  assert.match(it.explicitsFr[0], /^Les Talents Mineurs dans le Rayon octroient également /);
  b.items[slotJoyau(id)] = it;
  const inc = () => fiche(b).joueur.mods.somme('INC', null, 'Armour');
  const v = it.mods[0].valeurs?.[0] ?? mod.stats[0][2];
  const dedans = [...passifsDansRayon(graph, id, rayonJoyau(o, graph, it))].map((x) => graph.node(x));
  const attribues = () => dedans.filter((n) => n.type === 'normal' && !n.isAttribute && b.tree.nodes.includes(n.id)).length;
  const sansJoyau = () => { delete b.items[slotJoyau(id)]; const r = inc(); b.items[slotJoyau(id)] = it; return r; };
  assert.equal(inc() - sansJoyau(), attribues() * v);
  const d = graph.distances(b);
  const n = dedans.filter((x) => x.type === 'normal' && !x.isAttribute && !b.tree.nodes.includes(x.id) && d.has(x.id)).sort((x, y) => d.get(x.id) - d.get(y.id))[0];
  graph.allocate(b, n.id);
  assert.ok(attribues() > 0);
  assert.equal(inc() - sansJoyau(), attribues() * v);
});

test('Double personnalité : on part d’une autre classe ; joyau retiré, ces passifs tombent', () => {
  const { b, ids: [id] } = avecChasses('Warrior', 1);
  const u = o.uniquesListe.find((x) => x.mods.some((m) => m.stats?.some(([s]) => /can_allocate_passives_from_/.test(s))));
  assert.ok(u, 'unique présent');
  const variante = u.variantes?.length ? u.variantes.map((_, i) => i + 1).find((v) => { b.items[slotJoyau(id)] = unique(u.id, { variante: v }); return graph.startNodes(b).length > 1; }) : undefined;
  b.items[slotJoyau(id)] = unique(u.id, { variante });
  const departs = graph.startNodes(b);
  assert.ok(departs.length > 1, 'un départ de plus');
  const voisin = graph.node(departs.find((x) => x !== graph.classById.Warrior.startNode)).links.map((x) => graph.node(x.id ?? x)).find((n) => n?.type === 'normal');
  assert.equal(graph.findPath(b, voisin.id).length, 1);
  graph.allocate(b, voisin.id);
  const r = applyOp(data, b, { op: 'unequip', slot: slotJoyau(id) });
  assert.ok(!b.tree.nodes.includes(voisin.id));
  assert.match(r.warnings.join(), /grâce au joyau/);
});

test('Métamorphose contrôlée : un passif du rayon s’attribue sans lien, et n’ouvre pas la voie à ses voisins', () => {
  const { b, ids: [id] } = avecChasses('Ranger', 1);
  b.items[slotJoyau(id)] = unique('Controlled_Metamorphosis');
  const loin = [...passifsDansRayon(graph, id, rayonJoyau(o, graph, b.items[slotJoyau(id)]))].map((x) => graph.node(x)).filter((n) => n.type === 'notable' && !b.tree.nodes.includes(n.id));
  const cible = loin[0];
  delete b.items[slotJoyau(id)];
  assert.ok(graph.findPath(b, cible.id).length > 1);
  b.items[slotJoyau(id)] = unique('Controlled_Metamorphosis');
  assert.deepEqual(graph.findPath(b, cible.id), [cible.id]);
  graph.allocate(b, cible.id);
  assert.ok(graph.connected(b).has(cible.id));
  assert.equal(graph._relies(b, graph.allocatedSet(b), graph.modes(b)).has(cible.id), false);
});

test('joyau copié du jeu : français et anglais, avec ou sans en-têtes d’affixes, relu à l’identique', () => {
  const it = joyau('Time-Lost Emerald', [{ id: 'JewelRadiusCrossbowDamage', valeurs: [2] }, { id: 'JewelRadiusFlaskChargesGained', valeurs: [4] }]);
  for (const lang of ['fr', 'en']) {
    const d = decrireObjet(o, it, lang);
    const lignes = it[lang === 'fr' ? 'explicitsFr' : 'explicits'];
    const entete = lang === 'fr' ? ["Classe d'objet: Joyaux", 'Rareté: Rare', 'Fragment de brume', o.bases.get(it.baseId).nom.fr] : ['Item Class: Jewels', 'Rarity: Rare', 'Mist Shard', o.bases.get(it.baseId).nom.en];
    const texte = [...entete, '--------', ...d.proprietes.map((p) => p.texte), '--------', `${lang === 'fr' ? "Niveau de l'objet" : 'Item Level'}: 80`, '--------', ...lignes, '--------', o.libelles[lang === 'fr' ? 'French' : 'English']?.textes.emploiJoyau ?? o.libelles[lang].textes.emploiJoyau].join('\n');
    const r = lireTexteObjet(o, texte);
    assert.equal(r.objet.baseId, it.baseId, lang);
    assert.deepEqual(r.objet.mods, it.mods, lang);
    assert.deepEqual(r.objet.implicites, it.implicites, 'implicite muet du rayon remis');
    assert.deepEqual(r.inconnues, [], 'le mode d’emploi en bas du joyau n’est pas un affixe');
  }
  const pob = lireTexteObjet(o, itemToPobText(it));
  assert.deepEqual([pob.objet.mods, pob.inconnues], [it.mods, []]);
  const limite = unique('Grand_Spectrum');
  const T = o.libelles.French.textes;
  const copie = lireTexteObjet(o, ["Classe d'objet: Joyaux", 'Rareté: Unique', o.uniques.get('Grand_Spectrum').nom.fr, o.bases.get(limite.baseId).nom.fr, '--------', `${T.limite}: 3`, '--------', "Niveau de l'objet: 80", '--------', T.emploiJoyau].join('\n'));
  assert.deepEqual([copie.objet.uniqueId, copie.inconnues], ['Grand_Spectrum', []]);
});

test('une arme copiée garde ses Dégâts élémentaires de base, qui n’ont pas de ligne à eux', () => {
  const r = lireTexteObjet(o, ['Item Class: Quarterstaves', 'Rarity: Rare', 'Sky Wrath', 'Bolting Quarterstaff', '--------', 'Item Level: 80', '--------', '25% increased Attack Speed'].join('\n'));
  assert.deepEqual(r.objet.implicites, [{ id: 'QuarterstaffImplicitBaseLightningDamage3' }]);
});

test('uniques relus depuis Path of Building : bonne base, bonne variante, valeurs des lignes doubles', () => {
  const relu = (it) => lireTexteObjet(o, itemToPobText(it)).objet;
  assert.equal(relu(unique('Grand_Spectrum__3')).uniqueId, 'Grand_Spectrum__3');
  assert.deepEqual([relu(unique('Voices', { variante: 2 })).variante].flat(), [2]);
  const chatoyants = relu(unique('The_Adorned', { variante: 1, mods: [{ id: 'CorruptedMagicJewelModEffectUnique__1', valeurs: [83] }] }));
  assert.deepEqual(chatoyants.mods, [{ id: 'CorruptedMagicJewelModEffectUnique__1', valeurs: [83] }]);
  assert.equal(relu(unique('Tabula_Rasa')).chasses, undefined);
});

test('Path of Building : les joyaux de l’arbre et des objets font l’aller-retour', () => {
  const { b, ids } = avecChasses('Monk', 2);
  b.items['Ring 1'] = unique('Safrins_Resolve');
  b.items['Ring 1 Jewel Socket 1'] = joyau('Ruby', [{ id: 'JewelArmour', valeurs: [14] }]);
  b.items[slotJoyau(ids[0])] = joyau('Sapphire', [{ id: 'JewelEnergyShield', valeurs: [12] }]);
  b.items[slotJoyau(ids[1])] = unique('Grand_Spectrum');
  const xml = buildToPobXml(b, data);
  assert.match(xml, new RegExp(`<Socket nodeId="${ids[0]}" itemId="\\d+"`));
  const { build: r, warnings } = pobXmlToBuild(xml, data);
  assert.deepEqual(Object.keys(r.items).sort(), Object.keys(b.items).sort());
  assert.deepEqual(r.items[slotJoyau(ids[0])].mods, b.items[slotJoyau(ids[0])].mods);
  assert.deepEqual(warnings, []);
});

test('Planificateur du jeu : le joyau est décrit sur sa Châsse', () => {
  const { b, ids: [id] } = avecChasses('Monk', 1);
  b.items[slotJoyau(id)] = unique('Grand_Spectrum');
  const { contenu, avertissements } = planJeu(b, data);
  const p = JSON.parse(contenu).passives.find((x) => x.id === graph.node(id).stringId);
  assert.match(p.additional_text, /Nuance du Spectre/);
  assert.deepEqual(avertissements, []);
});

test('outils de l’assistant : « joyau » trouve la première Châsse libre, le résumé liste les Châsses vides', async () => {
  const { appeler } = await ouvrirOutils();
  const { json: cree } = await appeler('creer_build', { nom: 'Joyaux', classe: 'Guerrier', niveau: 60 });
  const refus = await appeler('equiper_objet', { emplacement: 'joyau', unique: 'Nuance du Spectre' });
  assert.match(refus.texte, /attribuez-en une dans l'arbre/);
  await appeler('allouer_passifs', { passifs: ['15484'] });
  const lu = await appeler('lire_build', { build: cree.id });
  assert.match(lu.texte, /\[Jewel 15484\] Châsse de Joyau près de/);
  const r = await appeler('equiper_objet', { emplacement: 'joyau', unique: 'Nuance du Spectre', base: 'Saphir' });
  assert.equal(r.json?.emplacement, 'Jewel 15484', r.texte);
  assert.equal(r.json.objet.base, 'Saphir');
  const cherche = await appeler('rechercher_objets', { type: 'base', emplacement: 'joyau' });
  assert.ok(cherche.json.length >= 8 && cherche.json.every((x) => x.classe === 'Joyau'), cherche.texte.slice(0, 200));
});
