// Écrit un build de l'outil comme Path of Exile l'enverrait (GET /character/poe2/<nom>), pour essayer la conversion sans
// compte ni réseau. Champs : https://www.pathofexile.com/developer/docs/reference ; le champ `mods` (identifiants et
// valeurs tirées), non documenté, est celui que montrent les tests de Path of Building.
import { creerObjet, valeursMax, variantesDe, ligneVisible } from '../src/core/items-model.mjs';
import { noeudDuSlot, parentDuSlot } from '../src/core/joyaux.mjs';

const INVENTAIRES = {
  'Weapon 1': 'Weapon', 'Weapon 2': 'Offhand', 'Weapon 1 Swap': 'Weapon2', 'Weapon 2 Swap': 'Offhand2', 'Weapon 1 Set 3': 'Weapon3', 'Weapon 2 Set 3': 'Offhand3',
  Helmet: 'Helm', 'Body Armour': 'BodyArmour', Gloves: 'Gloves', Boots: 'Boots', Belt: 'Belt', Amulet: 'Amulet', 'Ring 1': 'Ring', 'Ring 2': 'Ring2', 'Ring 3': 'Ring3',
  'Arm 1': 'IncursionArmRight', 'Arm 2': 'IncursionArmLeft', 'Leg 1': 'IncursionLegRight', 'Leg 2': 'IncursionLegLeft', "Prospero's Coin 1": 'AssassinCoin1', "Prospero's Coin 2": 'AssassinCoin2',
};
const RARETES = { NORMAL: 'Normal', MAGIC: 'Magic', RARE: 'Rare', UNIQUE: 'Unique' };
const TIRE = /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/;

/** Un objet reçu du jeu a toujours des valeurs tirées : le haut de la plage là où le build n'en a pas choisi. */
export function objetTire(o, item) {
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  const tirer = (liste) => (liste || []).map((l) => (l.valeurs || !o.mods.get(l.id)?.stats?.some(([, a, b]) => a !== b) ? l : { ...l, valeurs: valeursMax(o.mods.get(l.id)) }));
  const propres = (liste, deja) => {
    const versions = u && variantesDe(u, item.variante);
    return (u ? liste || [] : []).filter((l) => l.mod && !l.aptitude && ligneVisible(l, versions) && l.stats?.some(([, a, b]) => a !== b) && !deja.some((d) => d.id === l.mod)).map((l) => ({ id: l.mod, valeurs: valeursMax(l) }));
  };
  const deja = [...(item.implicites || []), ...(item.mods || [])];
  return creerObjet(o, { ...item, implicites: [...tirer(item.implicites), ...propres(u?.implicites, deja)], mods: [...tirer(item.mods), ...propres(u?.mods, deja)] });
}

/** @param identifiants false : seulement les champs documentés (le texte des modificateurs) */
export function reponsePoe(build, data, { identifiants = true, ligue = 'Standard' } = {}) {
  const { graph, objets: o } = data;
  const asc = build.ascendancy && graph.ascById[build.ascendancy];
  const joyauxDe = (slot) => Object.entries(build.items).filter(([s]) => parentDuSlot(s)?.slot === slot).sort(([a], [b]) => a.localeCompare(b));

  let nbObjets = 0;
  const objet = (item, place, slot) => {
    const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
    const base = o.bases.get(item.baseId);
    const joyaux = slot ? joyauxDe(slot) : [];
    const nbJoyaux = Math.max(0, ...joyaux.map(([s]) => Number(/(\d+)$/.exec(s)[1])));
    const nbRunes = Math.max(item.chasses || 0, item.runes?.length || 0);
    const mods = {};
    const ajouter = (groupe, l) => {
      const stats = (u && [...(u.implicites || []), ...(u.mods || [])].find((x) => x.mod === l.id && x.stats?.length)?.stats) || o.mods.get(l.id)?.stats || [];
      const v = l.valeurs || stats.map(([, a]) => a);
      (mods[groupe] ||= []).push({ id: l.id, stats: Object.fromEntries(stats.map(([id], i) => [id, v[i]])) });
    };
    for (const l of item.implicites || []) ajouter('implicit', l);
    for (const l of item.mods || []) ajouter((u?.implicites || []).some((x) => x.mod === l.id) ? 'implicit' : o.mods.get(l.id)?.genre === 'corruption' ? 'enchant' : l.fracture ? 'fractured' : l.profane ? 'desecrated' : 'explicit', l);
    const corruptions = (item.mods || []).filter((l) => o.mods.get(l.id)?.genre === 'corruption');
    // l'effet de corruption est un « enchant » dans la réponse, pas un modificateur explicite
    const seul = corruptions.length ? creerObjet(o, { rarity: 'RARE', baseId: item.baseId, implicites: [], mods: corruptions }).explicits : [];
    const octroie = item.implicits.filter((l) => /^Grants Skill: /.test(l));
    return {
      id: `objet-${++nbObjets}`,
      realm: 'poe2',
      verified: false,
      name: item.rarity === 'UNIQUE' ? u.nom.en : item.rarity === 'RARE' ? item.nom || 'Beast Spiral' : '',
      typeLine: item.rarity === 'MAGIC' ? item.nameEn : base.nom.en,
      baseType: base.nom.en,
      rarity: RARETES[item.rarity],
      frameType: Object.keys(RARETES).indexOf(item.rarity),
      identified: true,
      ilvl: item.niveauObjet || 0,
      ...(item.corrompu ? { corrupted: true } : {}),
      ...(item.reflete ? { duplicated: true } : {}),
      properties: [{ name: base.nom.en, values: [], displayMode: 0 }, ...(item.qualite ? [{ name: '[Quality]', values: [[`+${item.qualite}%`, 1]], displayMode: 0, type: 6 }] : []), ...(item.propertiesEn || []).map((t) => t.split(': ')).filter(([n]) => /^(Armour|Evasion Rating|Energy Shield|Runic Ward)$/.test(n)).map(([n, v]) => ({ name: `[${n.split(' ')[0]}|${n}]`, values: [[v, 0]], displayMode: 0 }))],
      ...(nbRunes || nbJoyaux
        ? {
            sockets: [...Array.from({ length: nbRunes }, () => ({ group: 0, type: 'rune' })), ...Array.from({ length: nbJoyaux }, () => ({ group: 0, type: 'jewel' }))],
            socketedItems: [
              ...(item.runes || []).map((id, i) => ({ name: '', typeLine: o.augmentations.get(id).nom.en, baseType: o.augmentations.get(id).nom.en, frameType: 5, ilvl: 0, socket: i })),
              ...joyaux.map(([s, j]) => ({ ...objet(objetTire(o, j), { inventoryId: 'PassiveJewels' }), socket: nbRunes + Number(/(\d+)$/.exec(s)[1]) - 1 })),
            ],
          }
        : {}),
      ...(item.socketed?.length ? { runeMods: item.socketed } : {}),
      ...(octroie.length ? { grantedSkills: octroie.map((l) => ({ name: 'Grants Skill', values: [[l.replace(/^Grants Skill: /, '').replace(TIRE, '12'), 25]] })) } : {}),
      ...(item.implicits.length > octroie.length ? { implicitMods: item.implicits.filter((l) => !octroie.includes(l)).map((description) => ({ description: baliser(description) })) } : {}),
      ...(item.explicits.length ? { explicitMods: item.explicits.filter((l) => !seul.includes(l)).map((description) => ({ description: baliser(description) })) } : {}),
      ...(seul.length ? { enchantMods: seul } : {}),
      ...(identifiants ? { mods } : {}),
      ...place,
    };
  };

  const placer = (slot, item) => {
    const noeud = noeudDuSlot(slot);
    if (noeud) return { inventoryId: 'PassiveJewels', x: graph.tree.jewelSlots.indexOf(noeud), y: 0 };
    const flacon = /^(Flask|Charm) (\d)$/.exec(slot);
    if (flacon) return { inventoryId: 'Flask', x: Number(flacon[2]) + (flacon[1] === 'Charm' ? 1 : -1), y: 0 };
    return INVENTAIRES[slot] ? { inventoryId: INVENTAIRES[slot], x: 0, y: 0 } : null;
  };
  const equipement = [];
  const joyaux = [];
  for (const [slot, brut] of Object.entries(build.items)) {
    const place = placer(slot);
    if (place) (noeudDuSlot(slot) ? joyaux : equipement).push(objet(objetTire(o, brut), place, slot));
  }

  const gemme = (g) => {
    const d = data.gemsById.get(g.gemId);
    const soutien = d.kind === 'support' || d.kind === 'lineage';
    return {
      ...(soutien ? { support: true } : {}),
      name: '', typeLine: d.nameEn, baseType: d.nameEn, frameType: 4, ilvl: 0,
      properties: [
        { name: '[Spell], [Fire]', values: [], displayMode: 0 },
        // une aptitude dont l'équipement augmente le niveau : total, puis détail
        ...(soutien ? [{ name: 'Level', values: [[String(g.level), 0]] }] : [{ name: 'Level', values: [[String(g.level + 2), 1]] }, { name: '{0}', values: [[`${g.level} Levels from Gem`, 0]] }]),
        ...(g.quality ? [{ name: '[Quality]', values: [[`+${g.quality}%`, 1]] }] : []),
      ],
    };
  };
  const enEnsemble = new Map([1, 2, 3].flatMap((n) => build.tree[`weaponSet${n}`].map((id) => [id, n])));
  return {
    character: {
      id: '0'.repeat(64),
      name: build.name,
      realm: 'poe2',
      class: asc ? asc.internalId : graph.classById[build.class].nameEn,
      league: ligue,
      level: build.level,
      experience: 0,
      equipment: equipement,
      jewels: joyaux,
      skills: build.skills.map((s) => ({ ...gemme(s.gems[0]), socketedItems: s.gems.slice(1).map((g, i) => ({ ...gemme(g), socket: i })) })),
      passives: {
        hashes: build.tree.nodes.filter((id) => !enEnsemble.has(id)),
        specialisations: Object.fromEntries([1, 2, 3].map((n) => [`set${n}`, build.tree[`weaponSet${n}`]]).filter(([, l]) => l.length)),
        skill_overrides: {
          ...Object.fromEntries(Object.entries(build.tree.attributes).map(([id, a]) => [id, { name: graph.node(Number(id)).options.find((x) => x.attr === a).nameEn }])),
          ...Object.fromEntries(Object.entries(build.tree.variants).map(([id, e]) => [id, { name: graph.node(Number(id)).variants.find((x) => x.effectId === e).nameEn }])),
        },
        jewel_data: {},
        quest_stats: ['+30 to [Spirit|Spirit]'],
      },
      metadata: { version: '1.0.1' },
    },
  };
}

/** Le marquage de Path of Exile autour des mots du glossaire : « +39% to [Resistances|Cold Resistance] ». */
export const baliser = (ligne) => (TIRE.test(ligne) ? ligne : ligne.replace(/\b(Fire|Cold|Lightning|Chaos) Resistance\b/, '[Resistances|$1 Resistance]').replace(/\bArmour\b/, '[Armour]'));
