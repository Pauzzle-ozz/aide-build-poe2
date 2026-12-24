// Recette d'un objet (src/core/artisanat.mjs) : ce qu'il faut et dans quel ordre, sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { recette, sourcesGaranties, versionOrbe } from '../src/core/artisanat.mjs';
import { affixesPossibles } from '../src/core/items-logic.mjs';
import { affixesAjoutables, limitesAffixes } from '../src/core/items-model.mjs';
import { ajouterAffixe } from '../src/core/items-editeur.mjs';

const o = loadData().objets;
const base = (classe, f = () => true) => o.basesListe.find((b) => b.classe === classe && !b.cachee && !b.etiquettes.includes('demigods') && f(b));
const mods = (...ids) => ids.map((id) => ({ id }));
const spec = (b, rarity, ...ids) => ({ baseId: b.id, rarity, mods: mods(...ids) });
const cles = (r) => r.etapes.map((e) => e.cle);
const etape = (r, cle) => r.etapes.find((e) => e.cle === cle);
const outils = (e) => e.utilise.map((x) => x.id);

test('les données : chaque objet a un nom et un texte français, et ce qu\'il garantit existe', () => {
  assert.ok(o.artisanatListe.length > 200);
  for (const a of o.artisanatListe) {
    assert.ok(a.nom.fr && a.texte.fr && a.icone, a.id);
    assert.ok(!/[[\]|]/.test(a.nom.fr + a.texte.fr), `lien du jeu resté dans ${a.id}`);
    for (const g of a.garantit || []) for (const m of g.mods) assert.ok(o.mods.has(m), `${a.id} : ${m}`);
  }
  // Présages retirés de la ligue en cours
  for (const id of ['OmenOnAlchemyMaximumPrefixes', 'OmenOnRegalPrefix', 'OmenOnRegalSuffix']) assert.ok(!o.artisanat.has(id), id);
});

test('version d\'un orbe : la plus forte qui laisse tomber le Palier voulu', () => {
  const v = (nom, n) => versionOrbe(o, nom, n).id;
  assert.equal(v('UpgradeToMagic', 43), 'CurrencyUpgradeToMagic');
  assert.equal(v('UpgradeToMagic', 44), 'CurrencyUpgradeToMagic2');
  assert.equal(v('UpgradeToMagic', 70), 'CurrencyUpgradeToMagic3');
  assert.equal(v('AddModToRare', 34), 'CurrencyAddModToRare');
  assert.equal(v('AddModToRare', 35), 'CurrencyAddModToRare2');
  assert.equal(v('AddModToRare', 82), 'CurrencyAddModToRare3');
});

test('objet Magique : transmutation puis augmentation, rien de plus', () => {
  const r = recette(o, spec(base('Ring'), 'MAGIC', 'IncreasedLife2', 'FireResist1'));
  assert.deepEqual(cles(r).slice(0, 3), ['base', 'transmutation', 'augmentation']);
  assert.ok(!cles(r).some((c) => ['royal', 'essence', 'exalte'].includes(c)));
  assert.deepEqual(r.rattrapage, []);
});

test('objet Rare : l\'affixe qu\'une Essence garantit, puis un Orbe exalté par affixe restant', () => {
  const b = base('Body Armour', (x) => x.etiquettes.includes('str_armour'));
  const r = recette(o, spec(b, 'RARE', 'IncreasedLife7', 'FireResist6', 'ColdResist6', 'LightningResist6'));
  const e = etape(r, 'essence');
  assert.ok(e && e.garanti);
  assert.ok(sourcesGaranties(o, b, e.vise[0]).some((s) => s.objet.id === outils(e)[0]));
  assert.ok(!cles(r).includes('royal'), 'l\'Essence prend la place de l\'Orbe royal');
  // quatre affixes : transmutation, augmentation, Essence, un Orbe exalté
  assert.equal(cles(r).filter((c) => c === 'exalte').length, 1);
  assert.equal(r.depart.rarete, 'Normal');
  assert.equal(r.depart.niveau, Math.max(...['IncreasedLife7', 'FireResist6', 'ColdResist6', 'LightningResist6'].map((id) => o.mods.get(id).niveau)));
});

test('Essence parfaite : l\'objet est Rare avant, et un seul Modificateur d\'artisanat par objet', () => {
  const b = base('Body Armour');
  const r = recette(o, spec(b, 'RARE', 'EssenceIncreasedLifePercent1', 'FireResist6'));
  const c = cles(r);
  assert.ok(c.indexOf('royal') > 0 && c.indexOf('garanti') === c.indexOf('royal') + 1);
  assert.equal(outils(etape(r, 'garanti'))[0], sourcesGaranties(o, b, 'EssenceIncreasedLifePercent1')[0].objet.id);
  const deux = o.artisanatListe.filter((a) => ['alliage', 'essenceParfaite'].includes(a.genre)).flatMap((a) => a.garantit.filter((g) => g.classes.includes('Body Armour')).flatMap((g) => g.mods)).filter((id) => id !== 'EssenceIncreasedLifePercent1');
  const r2 = recette(o, spec(b, 'RARE', 'EssenceIncreasedLifePercent1', deux[0]));
  assert.equal(r2.etapes.filter((e) => e.cle === 'garanti').length, 1);
  assert.ok(r2.alertes.some((a) => a.mod === deux[0] && /seul Modificateur d'artisanat/.test(a.texte)));
  const magique = recette(o, spec(b, 'MAGIC', 'EssenceIncreasedLifePercent1'));
  assert.ok(magique.alertes.some((a) => /objet Rare/.test(a.texte)));
});

test('Modificateur Profané : l\'os de la bonne classe, avant de remplir les dernières places', () => {
  const r = recette(o, spec(base('Helmet'), 'RARE', 'AbyssModHelmUlamanSuffixCriticalHitDamage', 'FireResist6', 'IncreasedLife7', 'ColdResist6', 'IncreasedMana7'));
  const e = etape(r, 'profane');
  assert.equal(outils(e)[0], 'AbyssalBenchTicketArmourHigh');
  assert.ok(outils(e).includes('OmenOnAbyssAddSuffixes') && !outils(e).includes('OmenOnAbyssAddPrefixes'));
  // les Présages d'Ulaman, d'Amanamu et de Kurgal ne valent que pour une arme ou un accessoire
  assert.ok(!outils(e).some((id) => id.includes('LichType')));
  assert.ok(cles(r).lastIndexOf('exalte') > cles(r).indexOf('profane'));
});

test('joyau : pas de base Normale, quatre affixes au plus', () => {
  const b = base('Jewel');
  let s = { baseId: b.id, rarity: 'RARE', mods: [] };
  for (const genre of ['prefixe', 'prefixe', 'suffixe', 'suffixe']) s = ajouterAffixe(s, affixesAjoutables(o, s, { genre })[0]);
  const r = recette(o, s);
  assert.equal(r.depart.rarete, 'Magique');
  assert.ok(!cles(r).includes('transmutation'));
  assert.ok(!r.etapes.some((e) => outils(e).some((id) => /PerfectEssence/.test(id))), 'la Cristallisation ne vaut que pour les Essences et les Alliages');
});

test('Unique, qualité, Châsses et corruption', () => {
  const u = o.uniquesListe.find((x) => o.bases.get(x.base)?.classe === 'Boots') || o.uniquesListe[0];
  const r = recette(o, { baseId: u.base, rarity: 'UNIQUE', uniqueId: u.id, mods: [] });
  assert.equal(r.etapes[0].cle, 'base');
  assert.ok(!cles(r).some((c) => ['transmutation', 'royal', 'essence', 'exalte'].includes(c)));
  const arc = recette(o, { ...spec(base('Bow'), 'NORMAL'), chasses: 3, corrompu: true });
  assert.deepEqual(cles(arc), ['base', 'qualite', 'chasses', 'corruption']);
  assert.equal(etape(arc, 'chasses').utilise[0].nb, 2);
  assert.ok(arc.alertes.some((a) => /s'arrête à 2 Châsses/.test(a.texte)));
});

test('sur toutes les classes : chaque affixe voulu est visé par une étape, dans les limites de l\'objet', () => {
  let essais = 0;
  for (const classe of new Set(o.basesListe.filter((b) => !b.cachee).map((b) => b.classe))) {
    const b = base(classe);
    if (!b || !affixesPossibles(b, o.modsListe).length) continue;
    for (const rarity of ['MAGIC', 'RARE']) {
      if (!b.raretes?.includes(rarity === 'RARE' ? 'rare' : 'magic')) continue;
      let s = { baseId: b.id, rarity, mods: [] };
      const lim = limitesAffixes(o, s);
      // remplir l'objet, avec un affixe pris chaque fois à un autre endroit de la liste
      for (let k = 0; k < lim.prefixes + lim.suffixes; k++) {
        const l = affixesAjoutables(o, s, {});
        if (l.length) s = ajouterAffixe(s, l[(k * 37 + 11) % l.length]);
      }
      const r = recette(o, s);
      const vises = new Set(r.etapes.flatMap((e) => e.vise));
      for (const m of s.mods) assert.ok(vises.has(m.id), `${classe} ${rarity} : ${m.id} jamais visé`);
      // autant d'affixes obtenus que voulus : une étape d'affixe par affixe
      const gagne = r.etapes.filter((e) => ['transmutation', 'magique', 'augmentation', 'essence', 'garanti', 'exalte'].includes(e.cle) || (e.cle === 'royal' && !cles(r).includes('garanti'))).length;
      assert.equal(gagne, s.mods.length, `${classe} ${rarity} : ${cles(r)}`);
      assert.deepEqual(r.alertes, [], `${classe} ${rarity}`);
      for (const x of r.objets) assert.ok(o.artisanat.has(x.id));
      for (const e of r.etapes) if (e.parmi) assert.ok(Object.values(e.parmi).every((n) => n > 0), `${classe} ${e.cle}`);
      essais++;
    }
  }
  assert.ok(essais > 50, `${essais} objets essayés`);
});
