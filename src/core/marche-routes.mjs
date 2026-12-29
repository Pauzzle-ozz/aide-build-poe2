// Routes du marché, partagées entre le serveur local et la version en ligne (où elles tournent dans le navigateur).
// `lire({ type, ligue })` va chercher une réponse de poe.ninja : directement (src/server/marche.mjs) ou par la fonction /marche du site.
// Une réponse porte l'heure où poe.ninja l'a faite (`du`) : on la relit dès qu'il en a une nouvelle, toutes les dix minutes.
import { etapesDe, trouverEtape, vueEtape } from './etapes.mjs';
import { nomEmplacement } from './build-model.mjs';
import { aChercher, adresseMarche, autresMonnaies, coursDivin, heureDesPrix, ligueParDefaut, listeLigues, montant, prixEquipement, prixUnique, tableBourse, tablePrix, tendanceEnClair, trouverLigue, TYPE_COURS, TYPES_BOURSE, TYPES_PRIX } from './marche.mjs';
import { articlesDuMarche, articlesNommes } from './marche-articles.mjs';
import { trouverBase, trouverUnique } from './items-model.mjs';

const MINUTE = 60_000;
export const INDISPONIBLE = 'Les prix ne répondent pas pour le moment. Réessayez dans quelques minutes.';

/** Âge d'une valeur gardée : celui des prix eux-mêmes, s'ils le disent ; au moins deux minutes avant de les redemander. */
const lueLe = (v, duree) => (v?.lu ? Math.min(Date.now(), Math.max(Date.parse(v.lu), Date.now() - duree + 2 * MINUTE)) : Date.now());
/** Garde ce qui a été lu ; si la source ne répond plus, l'ancien sert encore. */
function memoire(duree, lire) {
  const m = new Map();
  return async (cle) => {
    const la = m.get(cle);
    if (la && (la.enCours || Date.now() - la.le < duree)) return la.valeur;
    const x = { enCours: true, le: Date.now() };
    x.valeur = lire(cle).then((v) => ((x.enCours = false), (x.le = lueLe(v, duree)), v), (e) => {
      if (!la) m.delete(cle);
      else m.set(cle, { ...la, le: Date.now() - duree + MINUTE }); // on réessaiera dans une minute
      if (la) return la.valeur;
      throw e;
    });
    m.set(cle, x);
    return x.valeur;
  };
}

/** lireIds : la table des affixes ; lireNoms : le nom français des Uniques sans fiche (les deux viennent de data/marche.json). */
export function marcheRoutes({ store, data, lire, lireIds, lireNoms = () => ({}) }) {
  const ligues = memoire(60 * MINUTE, async () => {
    const l = await lire({ type: 'ligues' });
    return listeLigues(Array.isArray(l) ? l.map((x) => x?.id).filter((x) => typeof x === 'string') : null);
  });
  const lesLigues = () => ligues('').catch(() => listeLigues(null));
  /** Lit plusieurs types à la fois : [{ type, reponse }] de ceux qui ont répondu. */
  const lireTypes = async (types, ligue) => {
    const r = await Promise.allSettled(types.map((type) => lire({ type, ligue })));
    return types.map((type, i) => ({ type, reponse: r[i].value })).filter((x, i) => r[i].status === 'fulfilled');
  };
  const tete = (ligue, ok, types) => ({ ligue, lu: heureDesPrix(ok.map((x) => x.reponse)), complet: ok.length === types.length });
  const table = memoire(10 * MINUTE, async (ligue) => {
    const types = [TYPE_COURS, ...TYPES_PRIX];
    const ok = await lireTypes(types, ligue);
    if (!ok.some((x) => x.type !== TYPE_COURS)) throw new Error(INDISPONIBLE);
    return { ...tete(ligue, ok, types), ...tablePrix(ok.map((x) => x.reponse)) };
  });
  /** Tout le reste : monnaies, Essences, Runes, Fragments… Lu seulement quand on en a besoin. */
  const bourse = memoire(10 * MINUTE, async (ligue) => {
    const ok = await lireTypes(TYPES_BOURSE, ligue);
    if (!ok.length) throw new Error(INDISPONIBLE);
    return { ...tete(ligue, ok, TYPES_BOURSE), ...tableBourse(ok) };
  });

  const enClair = (divins, cours) => ({ prix: montant(divins, cours), autresMonnaies: autresMonnaies(divins, cours).filter((m) => m.usuelle).map((m) => m.texte) });
  const semaineEnClair = (s) => (s ? { tendance: tendanceEnClair(s) } : {});
  /** Ce qu'une IA lit d'un article : son nom complet et son prix, dans les monnaies usuelles. */
  const decrireArticle = (a, cours) => ({
    objet: `${a.nom.fr}${a.precision ? ` (${a.precision.fr})` : ''}`,
    ...(a.divins ? { ...enClair(a.divins, cours), ...semaineEnClair(a.semaine), ...(a.peuSur ? { attention: 'Très peu de ventes : prix peu sûr.' } : {}) } : { prix: 'pas de prix connu dans cette ligue' }),
  });
  /** Ce qu'elle lit d'un objet : le même prix pour un Unique, et ce qu'il faut chercher sur le marché officiel. */
  const decrire = (t, l, ids, item) => {
    const p = item.rarity === 'UNIQUE' ? prixUnique(t, item.nameEn, item.baseEn) : null;
    const { nom, affixes } = aChercher(item, ids);
    return {
      ...(p ? { ...enClair(p.divins, t.cours), ...semaineEnClair(p.semaine), annonces: p.annonces, ...(p.peuSur ? { attention: "Très peu d'annonces : prix peu sûr." } : {}) }
        : { prix: item.rarity === 'UNIQUE' ? 'pas de prix connu dans cette ligue' : 'pas de prix automatique : il dépend des affixes' }),
      ...(l.officiel ? { aChercher: nom, ...(affixes.length ? { affixesAChercher: affixes.map((a) => `${a.texte}${a.min ? ` (au moins ${a.min})` : ''}`) } : {}) } : {}),
    };
  };

  return [
    ['get', '/api/marche/ligues', async () => { const l = await lesLigues(); return { ligues: l, defaut: ligueParDefaut(l) }; }],
    ['get', '/api/marche/prix', async (req) => table(trouverLigue(await lesLigues(), req.query?.ligue).id)],
    ['get', '/api/marche/bourse', async (req) => bourse(trouverLigue(await lesLigues(), req.query?.ligue).id)],
    // un objet par son nom, ou l'équipement d'un build : pour l'IA
    ['get', '/api/marche/lire', async (req) => {
      const { ligue, objet, build, etape } = req.query || {};
      const l = trouverLigue(await lesLigues(), ligue);
      const [t, ids] = await Promise.all([table(l.id), lireIds()]);
      const tete = {
        ligue: l.nom,
        ...(l.groupe === 'finie' ? { ligueFinie: 'Dernier prix connu : cette ligue est terminée.' } : {}),
        ...(Object.keys(t.lignes).length ? {} : { sansPrix: 'Aucun prix publié pour les Uniques de cette ligue.' }),
        source: `Estimations de poe.ninja, lues le ${new Date(t.lu).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`,
        ...(coursDivin(t.cours) ? { unOrbeDivin: coursDivin(t.cours) } : {}),
        ...(adresseMarche(l) ? { marcheOfficiel: adresseMarche(l) } : {}),
      };
      if (objet) {
        const u = trouverUnique(data.objets, objet);
        if (u) return { ...tete, objet: u.nom.fr, ...decrire(t, l, ids, { rarity: 'UNIQUE', nameEn: u.nom.en, baseEn: data.objets.bases.get(u.base)?.nom.en }) };
        const [autres, noms] = await Promise.all([bourse(l.id), lireNoms(), data.chargerMonde?.()]);
        const { exacts, proches } = articlesNommes(articlesDuMarche({ data, table: t, bourse: autres, noms }), objet);
        // la même chose à plusieurs niveaux ou raretés (Gemmes brutes, Tablettes) : tous ses prix
        if (exacts.length) return { ...tete, sansPrix: undefined, ...(exacts.length === 1 ? decrireArticle(exacts[0], t.cours) : { objets: exacts.map((a) => decrireArticle(a, t.cours)) }) };
        const b = trouverBase(data.objets, objet);
        if (b) return { ...tete, objet: b.nom.fr, ...decrire(t, l, ids, { rarity: 'NORMAL', baseEn: b.nom.en }) };
        if (proches.length) return { ...tete, sansPrix: undefined, aucunObjetDeCeNom: `Rien ne s'appelle exactement « ${objet} ». Les plus proches :`, objets: proches.slice(0, 12).map((a) => decrireArticle(a, t.cours)) };
        throw new Error(`Rien ne se vend sous le nom « ${objet} » dans cette ligue. Vérifiez son nom avec rechercher_objets.`);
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
