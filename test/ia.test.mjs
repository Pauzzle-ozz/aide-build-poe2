// L'outil avec n'importe quelle IA (Claude, ChatGPT, Gemini…) : outils annotés, consignes et guide lisibles par celles qui coupent
// les longs textes, schémas simples, messages signés du bon nom.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { nomIA } from '../src/core/ia.mjs';
import { ANNOTATIONS } from '../src/mcp/annotations.mjs';
import { FICHIERS, SKILL_DIR, enParties } from '../src/mcp/guide.mjs';
import { disqueMemoire, ouvrirOutils } from './outils-mcp.mjs';
import { onRequest as bienConnu } from '../functions/.well-known/[[chemin]].js';

const lireGuide = (f) => fs.readFileSync(path.join(ROOT, SKILL_DIR, f), 'utf8');
const disque = disqueMemoire();
const banc = await ouvrirOutils({ lireGuide, disque });
after(() => banc.fermer());
const { tools } = await banc.client.listTools();

test('chaque outil dit s\'il lit, écrit ou efface', () => {
  for (const t of tools) {
    const a = t.annotations;
    assert.ok(a && ANNOTATIONS.has(t.name), `${t.name} : à ranger dans src/mcp/annotations.mjs`);
    for (const cle of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof a[cle], 'boolean', `${t.name} ${cle}`);
    assert.ok(!(a.readOnlyHint && a.destructiveHint), t.name);
  }
  const connus = new Set([...tools.map((t) => t.name), 'ouvrir_interface']); // ce dernier : seulement avec l'outil installé
  for (const nom of ANNOTATIONS.keys()) assert.ok(connus.has(nom), `${nom} n'existe plus`);
});

test('un outil « lecture seule » ne change aucun build', async () => {
  await banc.appeler('creer_build', { nom: 'Témoin', classe: 'Moine', niveau: 20 });
  await banc.appeler('allouer_passifs', { passifs: ['Volonté indomptable'] });
  const photo = () => JSON.stringify(disque.names().sort().map((n) => [n, disque.read(n)]));
  const args = {
    guide_expert: { sujet: 'methode' }, rechercher_passifs: { recherche: 'Vie' }, details_passif: { passif: 'Volonté indomptable' },
    apercu_chemin: { passif: 'Volonté indomptable' }, rechercher_gemmes: { recherche: 'Étincelle' }, details_gemme: { gemme: 'Étincelle' },
    soutiens_compatibles: { gemme: 'Étincelle', limite: 3 }, rechercher_objets: { recherche: 'Grinceinture' }, glossaire: { recherche: 'shock' },
    verifier_texte: { texte: 'Un essai.' }, naviguer_interface: { panneau: 'arbre', centrer_sur: 'Volonté indomptable' }, afficher_message: { texte: 'Bonjour' },
  };
  const avant = photo();
  for (const t of tools.filter((x) => x.annotations.readOnlyHint)) {
    const r = await banc.appeler(t.name, args[t.name] || {});
    assert.equal(r.erreur, false, `${t.name} : ${r.texte.slice(0, 200)}`);
    assert.equal(photo(), avant, `${t.name} a changé un build`);
  }
});

test('un build ne se supprime pas sans confirmation', async () => {
  const { id } = (await banc.appeler('creer_build', { nom: 'À garder', classe: 'Moine' })).json;
  assert.ok((await banc.appeler('supprimer_build', { build: id, confirmer: false })).erreur);
  assert.ok((await banc.appeler('supprimer_build', { build: id })).erreur);
  assert.equal((await banc.appeler('lire_build', { build: id })).erreur, false);
});

test('les 512 premiers caractères des consignes se suffisent (ChatGPT ne garde qu\'eux)', async () => {
  const site = await ouvrirOutils({ lireGuide, enLigne: true });
  const [local, enLigne] = [banc, site].map((b) => b.client.getInstructions());
  await site.fermer();
  for (const [c, mots] of [[local, []], [enLigne, ['onglet']]]) {
    const debut = c.slice(0, 512);
    for (const mot of ['guide_expert', 'français', 'brouillon', ...mots]) assert.ok(debut.includes(mot), mot);
    assert.ok(c.indexOf('\n\n') <= 512, `la première partie est coupée (${c.indexOf('\n\n')})`);
  }
});

test('noms et schémas acceptés partout', () => {
  const REFUSES = ['const', '$ref', 'oneOf', 'allOf', 'not', 'patternProperties', 'propertyNames'];
  const voir = (schema, ou) => {
    for (const [cle, v] of Object.entries(schema || {})) {
      assert.ok(!REFUSES.includes(cle), `${ou} : « ${cle} » n'est pas compris par toutes les IA`);
      if (cle === 'enum') assert.ok(v.every((x) => typeof x === 'string'), `${ou} : liste de choix sans texte`);
      if (cle === 'properties') for (const [nom, p] of Object.entries(v)) voir(p, `${ou}.${nom}`);
      else if (cle === 'items') voir(v, `${ou}[]`);
      else if (cle === 'anyOf') v.forEach((x) => voir(x, ou));
    }
  };
  for (const t of tools) {
    assert.match(t.name, /^[a-z_]{3,50}$/);
    voir(t.inputSchema, t.name);
  }
});

test('le guide se lit entier ou par parties, sans rien perdre', async () => {
  for (const f of FICHIERS) {
    const texte = lireGuide(f);
    const parties = enParties(texte);
    assert.equal(parties.join(''), texte, f);
    for (const p of parties) assert.ok(p.length > 0 && p.length <= 9000, `${f} : ${p.length}`);
  }
  const entier = (await banc.appeler('guide_expert', { sujet: 'methode' })).texte;
  assert.match(entier.slice(0, 200), /« partie » : 1 à (\d)/);
  const n = Number(entier.match(/1 à (\d)/)[1]);
  const lues = [];
  for (let i = 1; i <= n; i++) lues.push((await banc.appeler('guide_expert', { sujet: 'methode', partie: i })).texte.replace(/^\(Partie .*\)\n\n/, ''));
  assert.equal(lues.join(''), entier.replace(/^\(Texte long.*\)\n\n/, ''));
  assert.ok((await banc.appeler('guide_expert', { sujet: 'methode', partie: n + 1 })).erreur);
  assert.doesNotMatch((await banc.appeler('guide_expert', { sujet: 'ascendances' })).texte, /Texte long/);
});

test('les messages sont signés du nom de l\'IA qui parle', async () => {
  for (const [indice, nom] of [
    ['claude-code', 'Claude'], ['Claude-User', 'Claude'], ['openai-mcp/1.0.0', 'ChatGPT'], ['codex-mcp-client', 'ChatGPT'],
    ['gemini-cli-mcp-client', 'Gemini'], ['antigravity-client', 'Gemini'], ['agy/1.2', 'Gemini'], ['node', null], [null, null],
  ]) assert.equal(nomIA(indice), nom, String(indice));
  assert.equal(nomIA(undefined, 'openai-mcp/1.0.0'), 'ChatGPT');
  await banc.appeler('afficher_message', { texte: 'Bonjour' });
  assert.equal(banc.commandes.at(-1).ia, undefined, 'IA inconnue : pas de faux nom');
});

test('le site répond « rien ici » à une IA qui cherche une page de connexion', async () => {
  const r = bienConnu();
  assert.equal(r.status, 404);
  assert.match(r.headers.get('Content-Type'), /json/);
});

test('l\'en-tête du skill convient à toutes les IA', () => {
  const [, entete] = lireGuide('SKILL.md').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n/);
  const { name, description } = Object.fromEntries(entete.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  assert.equal(name, 'expert-build-poe2');
  assert.ok(description.length <= 1024, `${description.length} caractères`);
  assert.doesNotMatch(description, /: |[<>]| #/, 'deux-points, chevrons ou dièse : lus de travers par certaines IA');
});
