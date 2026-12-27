// La discussion avec son IA (src/core/discussion.mjs) : les messages gardés avec le build, ce que l'IA reçoit, et la règle « jamais le build principal ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { echanges, ENVOI_MAX, fichierDiscussion, LIEN_MAX, messageComplet, messageCourt } from '../src/core/discussion.mjs';
import { ouvrirOutils } from './outils-mcp.mjs';

const banc = await ouvrirOutils();
const { api, store } = banc;
const LIEU = 'https://exemple.test';
const nouveau = async (nom = 'Mon Titan') => (await api('POST', '/api/builds', { name: nom, class: 'Warrior', ascendancy: 'Titan', level: 60 })).id;
const dire = (id, corps) => api('POST', `/api/builds/${id}/discussion`, typeof corps === 'string' ? { texte: corps } : corps);
const contexte = (id, q = '') => api('GET', `/api/builds/${id}/discussion/contexte${q}`);

test('une discussion par build : ses annexes et son labo ont la même, un autre build la sienne', async () => {
  const id = await nouveau();
  const autre = await nouveau('Autre');
  await dire(id, '  Bonjour\r\nToi  ');
  const annexe = (await api('POST', `/api/builds/${id}/annexe`)).id;
  await dire(annexe, 'Et ici ?');
  await api('POST', `/api/builds/${id}/essai`);
  await dire(`essai-${id}`, 'Dans le labo');
  await api('POST', `/api/builds/${annexe}/essai`);
  const { cle, messages } = await dire(`essai-${annexe}`, 'Encore');
  assert.equal(cle, id);
  assert.deepEqual(messages.map((m) => [m.texte, m.version.nom]), [['Bonjour\nToi', 'Principal'], ['Et ici ?', 'Annexe i'], ['Dans le labo', 'Labo'], ['Encore', "Labo de l'annexe i"]]);
  assert.deepEqual((await api('GET', `/api/builds/${autre}/discussion`)).messages, []);
  assert.equal((await dire('bac-a-sable', 'Libre')).messages[0].version.nom, 'Bac à sable');
  // le build ne change pas : ni brouillon, ni date
  assert.equal(store.hasDraft(id), false);
  assert.ok(store.list().every((b) => !b.id.includes('discussion')));
});

test('réponse de l\'IA : signée, avec son annexe, une seule fois ; refus des messages vides ou trop longs', async () => {
  const id = await nouveau();
  await dire(id, 'Question');
  const annexe = (await api('POST', `/api/builds/${id}/annexe`)).id;
  const ailleurs = await nouveau('Ailleurs');
  const reponse = { de: 'ia', ia: 'Claude', texte: 'Oui', annexe: 'Mon Titan (Annexe i)', numero: 'n1' };
  store.setActive(annexe);
  await dire(id, { ...reponse, annexe });
  const { messages } = await dire(id, { ...reponse, annexe });
  assert.equal(messages.length, 2);
  assert.deepEqual([messages[1].ia, messages[1].annexe, messages[1].version], ['Claude', annexe, undefined]);
  assert.equal((await dire(id, { ...reponse, numero: 'n2', annexe: ailleurs })).messages[2].annexe, undefined, 'un autre build n\'est pas une annexe de celui-ci');
  await assert.rejects(dire(id, '   '), /vide/);
  await assert.rejects(dire(id, 'a'.repeat(4001)), /trop long/);
});

test('échanges : le plus récent d\'abord ; retirer un message retire ses réponses', async () => {
  const id = await nouveau();
  await dire(id, 'Un');
  await dire(id, { de: 'ia', texte: 'Réponse à un' });
  const { messages } = await dire(id, 'Deux');
  assert.deepEqual(echanges(messages).map((e) => [e.question?.texte, e.reponses.map((r) => r.texte)]), [['Deux', []], ['Un', ['Réponse à un']]]);
  assert.deepEqual(echanges([{ de: 'ia', texte: 'Seule' }]).map((e) => [e.question, e.reponses.length]), [[null, 1]]);
  const reste = await api('DELETE', `/api/builds/${id}/discussion?message=${messages[0].id}`);
  assert.deepEqual(reste.messages.map((m) => m.texte), ['Deux']);
  assert.deepEqual((await api('DELETE', `/api/builds/${id}/discussion`)).messages, []);
  assert.equal(store.disk.has(fichierDiscussion(id)), false);
});

test('elle part avec le dernier build de la famille', async () => {
  const id = await nouveau();
  await dire(id, 'Bonjour');
  const annexe = (await api('POST', `/api/builds/${id}/annexe`)).id;
  store.remove(id);
  assert.equal((await api('GET', `/api/builds/${annexe}/discussion`)).messages.length, 1);
  assert.match((await contexte(annexe)).consigne, /dans cette annexe i/);
  store.remove(annexe);
  assert.equal(store.disk.has(fichierDiscussion(id)), false);
});

test('ce que l\'IA a le droit de changer dépend d\'où l\'on écrit : jamais le build principal', async () => {
  const id = await nouveau();
  assert.match((await contexte(id)).consigne, new RegExp(`Ne modifie jamais mon build principal.*creer_annexe, build : ${id}`));
  const annexe = (await api('POST', `/api/builds/${id}/annexe`, { nom: 'Plus de Vie' })).id;
  const c = await contexte(annexe);
  assert.match(c.consigne, new RegExp(`dans cette annexe i : Plus de Vie \\(build : ${annexe}\\), sans valider.*Ne modifie ni mon build principal`));
  assert.match(c.copie, /« Mon Titan \(Annexe i : Plus de Vie\) » et « Mon Titan » sont pareils/);
  await api('POST', `/api/builds/${id}/essai`);
  assert.match((await contexte(`essai-${id}`)).consigne, new RegExp(`creer_annexe, build : essai-${id}`));
  assert.match((await contexte('bac-a-sable')).consigne, /tu peux y changer ce que tu veux/);
  for (let i = 0; i < 4; i++) await api('POST', `/api/builds/${id}/annexe`);
  const plein = await contexte(id);
  assert.match(plein.consigne, /Ne modifie rien.*5 annexes \(Annexe i : Plus de Vie, .*Annexe v\)/);
  assert.equal(plein.copie.match(/sont pareils/g).length, 5, 'chaque annexe est comparée au principal');
  assert.match((await contexte(annexe)).consigne, /dans cette annexe i/, 'une annexe déjà là peut toujours changer');
  // l'IA qui ne donne pas d'id retrouve l'endroit du dernier message
  await dire(annexe, 'Ici');
  assert.equal((await contexte(id, '?derniere=1')).id, annexe);
  assert.equal((await contexte(id)).id, id);
});

test('message prêt à envoyer : tout le build pour le presse-papiers, un résumé assez court pour un lien', async () => {
  const id = await nouveau();
  const c = await contexte(id);
  const texte = 'Est-ce que je devrais prendre un **autre** casque ?';
  const complet = messageComplet({ texte, lieu: LIEU, c });
  for (const morceau of [texte, LIEU, `lire_discussion, build : ${id}`, 'repondre_discussion', 'Ne modifie jamais', '## Équipement', 'Classe : Guerrier']) assert.ok(complet.includes(morceau), morceau);
  const long = messageComplet({ texte, lieu: LIEU, c: { ...c, copie: 'ligne de texte\n'.repeat(3000) } });
  assert.ok(long.length <= ENVOI_MAX + 80 && /copie raccourcie/.test(long));
  const court = messageCourt({ texte, lieu: LIEU, c });
  assert.ok(court.includes(texte) && court.includes(id));
  for (const t of ['é'.repeat(4000), 'élément à côté '.repeat(260), texte]) {
    const m = messageCourt({ texte: t, lieu: LIEU, c });
    assert.ok(encodeURIComponent(m).length <= LIEN_MAX, String(encodeURIComponent(m).length));
    assert.equal(/la suite est dans la discussion/.test(m), t !== texte);
  }
});
