// Gemmes 1.0 (data/gems.json et data/gem-levels.json, générés par `npm run donnees -- gemmes` depuis les tables
// du jeu) : comptes, noms et infobulles en français officiel, familles des 10 classes, Catégories, armes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const gems = lire('gems.json');
const levels = lire('gem-levels.json');
const tree = lire('tree.json');
const parNom = (en, obtention) => {
  const g = gems.find((x) => x.nameEn === en && (!obtention || x.obtention === obtention));
  assert.ok(g, en);
  return g;
};
const compte = (f) => gems.filter(f).length;

test('gemmes 1.0 : ids uniques, comptes de l\'Artisanat de gemmes', () => {
  assert.equal(new Set(gems.map((g) => g.id)).size, gems.length, 'ids uniques');
  assert.ok(gems.every((g) => g.id.startsWith('Metadata/Items/Gems/SkillGem')));
  // listes de taille du jeu (recoupées avec poe2db) : 488 soutiens et 291 aptitudes de palier > 0
  assert.equal(compte((g) => g.obtention === 'taillable'), 779);
  assert.equal(compte((g) => g.obtention === 'taillable' && g.kind === 'support'), 488);
  assert.equal(compte((g) => g.kind === 'lineage'), 93);
  // « Gemmes d'Aptitude d'Esprit » : 60 taillables, dont 10 Méta
  assert.equal(compte((g) => g.obtention === 'taillable' && g.spiritGem), 60);
  assert.equal(compte((g) => g.obtention === 'taillable' && g.spiritGem && g.kind === 'meta'), 10);
  for (const g of gems) {
    assert.ok(g.name && g.nameEn && g.tooltip && g.tooltipEn, g.id);
    assert.ok(levels[g.id], `niveaux de ${g.id}`);
  }
});

test('Nova de glace : nom, mots-clés et en-tête officiels, effets du niveau 1 au niveau 20', () => {
  const g = parNom('Ice Nova');
  assert.equal(g.name, 'Nova de glace');
  assert.equal(g.kind, 'skill');
  assert.equal(g.tier, 1);
  assert.deepEqual(g.tooltip.tags.slice(0, 3), ['Sort', "Zone d'effet", 'Froid']);
  const props = Object.fromEntries(g.tooltip.props);
  assert.equal(props.Palier, '1');
  assert.equal(props.Niveau, '(1—20)');
  assert.match(props['Coût'], /^\(\d+—\d+\) de Mana$/);
  assert.equal(g.tooltip.requires[0], 'Prérequis');
  assert.match(g.tooltip.sets[0].lines[0], /^Inflige \(\d+-\d+\) à \(\d+-\d+\) Dégâts de Froid$/);
  assert.equal(g.tooltipEn.props[0][0], 'Tier');
  assert.deepEqual(g.families.map((f) => [f.name, f.classId]), [['Élémentaire', 'Sorceress']]);
  assert.equal(levels[g.id].levels.length >= 20, true);
});

test('soutiens : Catégorie, famille, Prérequis de gemme de soutien (+5)', () => {
  const b = parNom('Brutality I');
  assert.equal(b.name, 'Brutalité I');
  assert.deepEqual(b.supportCategories.map((c) => c.name), ['Brutalité']);
  assert.deepEqual(b.classes, ['common'], 'utilisable par toutes les classes');
  assert.ok(b.families.some((f) => f.name === 'Masse' && f.classId === 'Warrior'));
  assert.equal(b.supportAttribute, 5);
  assert.deepEqual(b.tooltip.requires, ['Prérequis de gemme de soutien', '+5 For']);
  assert.equal(b.maxLevel, 1);
  // deux Brutalité sur une aptitude : même Catégorie
  assert.deepEqual(parNom('Brutality II').gemFamily, b.gemFamily);
});

test('familles des 10 classes (Duelliste : Épée, Ombre : Dague & Piège)', () => {
  const fam = new Map();
  for (const g of gems) for (const f of g.families || []) if (f.classId) fam.set(f.classId, f.name);
  for (const c of tree.classes) assert.ok(fam.has(c.id), `famille de ${c.id}`);
  assert.equal(fam.get('Duelist'), 'Épée');
  assert.equal(fam.get('Shadow'), 'Dague & Piège');
  const p = parNom('Perforate');
  assert.equal(p.name, 'Perforation');
  assert.deepEqual(p.classes, ['Duelist']);
  assert.deepEqual(p.weaponClasses, ['One Hand Sword', 'Two Hand Sword']);
  assert.deepEqual(p.tooltip.weapon, ["Type d'arme requis", 'Épées à une main, Épées à deux mains']);
});

test('Lignage, restriction d\'arme, ascendance, gemmes kalguuriennes', () => {
  const h = parNom("Hyrri's Draw");
  assert.equal(h.kind, 'lineage');
  assert.deepEqual(h.weaponRestrictions, ['Bow']);
  assert.ok(h.flavour, 'texte d\'ambiance');
  const s = parNom('Scapegoat');
  assert.equal(s.obtention, 'ascendance');
  assert.ok(s.grantedBy);
  assert.ok(tree.classes.some((c) => c.ascendancies.some((a) => a.id === s.grantedBy)));
  const k = gems.filter((g) => g.kalguuran);
  assert.ok(k.length >= 30);
  assert.ok(k.every((g) => g.tier === 0 || g.tier == null));
  assert.equal(parNom('Runic Infusion').obtention, 'kalguurienne');
});

test('gemmes de Créatures : types des Créatures séparés de ceux de l\'aptitude', () => {
  const sb = parNom('Skeletal Brute');
  assert.ok(sb.skillTypes.includes('CreatesMinion'));
  assert.ok(sb.minionSkillTypes.includes('Melee'));
  assert.ok(!sb.skillTypes.includes('Melee'));
});
