// Aptitudes et soutiens du moteur de calcul (data/calc/aptitudes.json), tirés de Path of Building par aptitudes.lua.
import { lancerPob } from './pob-natif.mjs';

const net = (x) => (typeof x === 'number' ? Number(x.toPrecision(12)) : x);
const trier = (x) => {
  if (Array.isArray(x)) return x.map(trier);
  if (!x || typeof x !== 'object') return net(x);
  return Object.fromEntries(Object.keys(x).sort().map((k) => [k, trier(x[k])]));
};

export function construireAptitudes() {
  return trier(lancerPob('aptitudes.lua', {}));
}
