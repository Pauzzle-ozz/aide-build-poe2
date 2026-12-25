// Place des infobulles au survol (web/src/carte-place.js) : derrière la souris, dans l'écran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { garder, placer, suivre } from '../web/src/carte-place.js';

const ecran = { w: 1600, h: 900 };
const carte = { w: 400, h: 300 };
/** La souris parcourt ces points ; rend son dernier point et le sens suivi. */
function parcours(...points) {
  let route = null;
  for (const [x, y] of points) route = suivre(route, x, y);
  const [x, y] = points.at(-1);
  return { x, y, route, place: placer({ x, y, ...carte, ecran, route }) };
}
const couvre = ({ left, top }, x, y) => x >= left && x <= left + carte.w && y >= top && y <= top + carte.h;

test('la carte reste derrière la souris, quel que soit le sens', () => {
  const sens = { droite: [1, 0], gauche: [-1, 0], bas: [0, 1], haut: [0, -1], diagonale: [1, 1], retour: [-1, -1] };
  for (const [nom, [dx, dy]] of Object.entries(sens)) {
    const { x, y, place } = parcours([800 - 100 * dx, 450 - 100 * dy], [800 - 50 * dx, 450 - 50 * dy], [800, 450]);
    for (let pas = 0; pas <= 400; pas += 5) assert.ok(!couvre(place, x + dx * pas, y + dy * pas), `${nom} : la carte couvre le chemin à ${pas} pixels`);
  }
});

test('une main qui tremble ne fait pas changer la carte de côté, un vrai demi-tour si', () => {
  const droite = parcours([600, 450], [800, 450]);
  assert.ok(droite.place.left + carte.w < 800);
  assert.ok(parcours([600, 450], [800, 450], [780, 455], [795, 448]).place.left + carte.w < 795);
  assert.ok(parcours([600, 450], [800, 450], [740, 450]).place.left > 740);
});

test('la carte ne sort jamais de l\'écran et ne couvre pas la souris quand il y a la place d\'un côté', () => {
  for (const x of [0, 5, 200, 800, 1400, 1599]) {
    for (const y of [0, 5, 450, 895, 899]) {
      for (const route of [null, parcours([0, 0], [900, 900]).route, parcours([900, 900], [0, 0]).route]) {
        const p = placer({ x, y, ...carte, ecran, route });
        assert.ok(p.left >= 8 && p.left + carte.w <= ecran.w - 8 && p.top >= 8 && p.top + carte.h <= ecran.h - 8, `${x},${y}`);
        assert.ok(!couvre(p, x, y), `${x},${y} : couverte`);
      }
    }
  }
});

test('carte de colonne : collée au bord, à la hauteur de la souris', () => {
  assert.deepEqual(placer({ x: 500, y: 400, ...carte, ecran, dock: 'right' }), { left: 510, top: 372 });
  assert.deepEqual(placer({ x: 1200, y: 400, ...carte, ecran, dock: 'left' }), { left: 790, top: 372 });
});

test('carte épinglée : elle ne bouge que pour rester dans l\'écran', () => {
  assert.deepEqual(garder({ left: 300, top: 200 }, carte.w, carte.h, ecran), { left: 300, top: 200 });
  const p = garder({ left: 300, top: ecran.h - 100 }, carte.w, carte.h, ecran);
  assert.deepEqual([p.left, p.top + carte.h], [300, ecran.h - 8]);
});
