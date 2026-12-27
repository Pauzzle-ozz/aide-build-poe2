// Routes du marché, partagées entre le serveur local et la version en ligne (où elles tournent dans le navigateur).
// `lire({ type, ligue })` va chercher une réponse de poe.ninja : directement (src/server/marche.mjs) ou par la fonction /marche du site.
import { etapesDe, trouverEtape, vueEtape } from './etapes.mjs';
import { nomEmplacement } from './build-model.mjs';
import { aChercher, adresseMarche, autresMonnaies, coursDivin, ligueParDefaut, listeLigues, montant, prixEquipement, prixUnique, tablePrix, trouverLigue, TYPE_COURS, TYPES_PRIX } from './marche.mjs';
import { trouverUnique } from './items-model.mjs';

const MINUTE = 60_000;
export const INDISPONIBLE = 'Les prix ne répondent pas pour le moment. Réessayez dans quelques minutes.';

/** Garde ce qui a été lu ; si la source ne répond plus, l'ancien sert encore. */
function memoire(duree, lire) {
  const m = new Map();
  return async (cle) => {
    const la = m.get(cle);
    if (la && (la.enCours || Date.now() - la.le < duree)) return la.valeur;
    const x = { enCours: true, le: Date.now() };
    x.valeur = lire(cle).then((v) => ((x.enCours = false), v), (e) => {
      if (!la) m.delete(cle);
      else m.set(cle, { ...la, le: Date.now() - duree + MINUTE }); // on réessaiera dans une minute
      if (la) return la.valeur;
      throw e;
    });
    m.set(cle, x);
    return x.valeur;
  };
}

export function marcheRoutes({ store, data, lire, lireIds }) {
  const ligues = memoire(60 * MINUTE, async () => {
    const l = await lire({ type: 'ligues' });
    return listeLigues(Array.isArray(l) ? l.map((x) => x?.id).filter((x) => typeof x === 'string') : null);
  });
  const lesLigues = () => ligues('').catch(() => listeLigues(null));
  const table = memoire(10 * MINUTE, async (ligue) => {
    const r = await Promise.allSettled([TYPE_COURS, ...TYPES_PRIX].map((type) => lire({ type, ligue })));
    const ok = r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    if (r.slice(1).every((x) => x.status === 'rejected')) throw new Error(INDISPONIBLE);
    return { ligue, lu: new Date().toISOString(), complet: ok.length === r.length, ...tablePrix(ok) };
  });

  /** Ce qu'une IA lit : le prix en clair, dans les monnaies usuelles, et ce qu'il faut chercher sur le marché officiel. */
  const decrire = (t, l, ids, item) => {
    const p = item.rarity === 'UNIQUE' ? prixUnique(t, item.nameEn, item.baseEn) : null;
    const { nom, affixes } = aChercher(item, ids);
    return {
      ...(p ? { prix: montant(p.divins, t.cours), autresMonnaies: autresMonnaies(p.divins, t.cours).filter((m) => m.usuelle).map((m) => m.texte), annonces: p.annonces, ...(p.peuSur ? { attention: "Très peu d'annonces : prix peu sûr." } : {}) }
        : { prix: item.rarity === 'UNIQUE' ? 'pas de prix connu dans cette ligue' : 'pas de prix automatique : il dépend des affixes' }),
      ...(l.officiel ? { aChercher: nom, ...(affixes.length ? { affixesAChercher: affixes.map((a) => `${a.texte}${a.min ? ` (au moins ${a.min})` : ''}`) } : {}) } : {}),
    };
  };

  return [
    ['get', '/api/marche/ligues', async () => { const l = await lesLigues(); return { ligues: l, defaut: ligueParDefaut(l) }; }],
    ['get', '/api/marche/prix', async (req) => table(trouverLigue(await lesLigues(), req.query?.ligue).id)],
    // un Unique par son nom, ou l'équipement d'un build : pour l'IA
    ['get', '/api/marche/lire', async (req) => {
      const { ligue, unique, build, etape } = req.query || {};
      const l = trouverLigue(await lesLigues(), ligue);
      const [t, ids] = await Promise.all([table(l.id), lireIds()]);
      const tete = {
        ligue: l.nom,
        ...(l.groupe === 'finie' ? { ligueFinie: 'Dernier prix connu : cette ligue est terminée.' } : {}),
        ...(Object.keys(t.lignes).length ? {} : { sansPrix: "Aucun prix publié pour les Uniques de cette ligue." }),
        source: `Estimations de poe.ninja, lues le ${new Date(t.lu).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`,
        ...(coursDivin(t.cours) ? { unOrbeDivin: coursDivin(t.cours) } : {}),
        ...(adresseMarche(l) ? { marcheOfficiel: adresseMarche(l) } : {}),
      };
      if (unique) {
        const u = trouverUnique(data.objets, unique);
        if (!u) throw new Error(`Unique inconnu : « ${unique} ». Cherchez son nom avec rechercher_objets.`);
        return { ...tete, objet: u.nom.fr, ...decrire(t, l, ids, { rarity: 'UNIQUE', nameEn: u.nom.en, baseEn: data.objets.bases.get(u.base)?.nom.en }) };
      }
      const b = store.resolve(build || null);
      const e = etape && etapesDe(b).length ? trouverEtape(b, etape) : null;
      const vue = e ? vueEtape(b, e.id) : b;
      const { objets, divins, sansPrix } = prixEquipement(t, vue.items);
      return {
        ...tete,
        build: b.name,
        ...(b.etapes ? { etape: (e || trouverEtape(b)).nom } : {}),
        totalDesUniques: objets.length ? `${montant(divins, t.cours)}${sansPrix ? ` (${sansPrix} sans prix connu)` : ''}` : 'aucun Unique équipé',
        objets: Object.entries(vue.items).filter(([, item]) => item).map(([slot, item]) => ({ emplacement: nomEmplacement(slot, { graph: data.graph, build: vue }), objet: item.name, rarete: item.rarity, ...decrire(t, l, ids, item) })),
      };
    }],
  ];
}
