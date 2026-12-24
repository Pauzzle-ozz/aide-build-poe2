// Sous le mannequin de l'Écuyer : ce qu'il vaut avec ce qu'il porte, et ses aptitudes (elles se choisissent sur la page Gemmes).
import { useCalcul } from '../../calcul.js';
import { useDegats } from '../../degats.js';
import { useEnsemble } from '../../ensemble.js';
import { useLang } from '../../lang.jsx';
import { nombre, nomGemme } from '@core/calc/fiche.mjs';
import { unite } from '@core/calc/fiche-degats.mjs';
import { peutEnchasser } from '@core/gems-logic.mjs';
import { GEMME_ECUYER, SLOTS_ECUYER } from '@core/ecuyer.mjs';
import { porteur } from './commun.js';

export default function EtatEcuyer({ data, build, voirAptitude, aller }) {
  const calcul = useCalcul();
  const d = useDegats();
  const { ensemble } = useEnsemble();
  const { lang } = useLang();
  const { stats: s, niveau } = porteur(calcul, build, SLOTS_ECUYER[0], ensemble);
  const groupe = build.skills.find((x) => x.gems[0]?.gemId === GEMME_ECUYER);
  const gemme = data.gemsById.get(GEMME_ECUYER);
  const siennes = groupe?.gems.slice(1).filter((g) => g.enabled !== false && peutEnchasser(gemme, data.gemsById.get(g.gemId))) || [];
  const forte = d?.deLEcuyer();
  const v = forte && d.de(build, forte.cle);
  const valeurs = s && [['Vie', s.Life], ['Armure', s.Armour], ["Score d'Évasion", s.Evasion], ["Bouclier d'énergie", s.EnergyShield]].filter(([, x]) => x > 0);
  const choisirAptitudes = () => (groupe ? voirAptitude(groupe.id) : aller('skills'));
  return (
    <section className="etat-ecuyer">
      {s && (
        <p className="objet-proprietes">
          <span>Niveau <b>{niveau}</b></span>
          <span>Force <b>{nombre(s.Str)}</b></span>
          <span>Dextérité <b>{nombre(s.Dex)}</b></span>
          <span>Intelligence <b>{nombre(s.Int)}</b></span>
          {valeurs.map(([nom, x]) => <span key={nom}>{nom} <b>{nombre(x)}</b></span>)}
        </p>
      )}
      {siennes.length > 0 ? (
        <>
          <p>
            Ses aptitudes : {siennes.map((g) => nomGemme(data.gemsById.get(g.gemId), lang)).join(', ')}.
            {!build.items[SLOTS_ECUYER[0]] ? ' Il lui faut une arme pour attaquer.' : v?.valeur > 0 && <> « {d.nomDe(forte)} » inflige <b>{nombre(v.valeur)}</b> Dégâts {unite(v)}.</>}
          </p>
          <button className="btn small ghost" onClick={choisirAptitudes}>Changer ses aptitudes</button>
        </>
      ) : (
        <>
          <p>Votre Écuyer n'a pas encore d'aptitude : enchâssez dans sa gemme des Attaques de Mêlée, des Cris de guerre ou des Marques.</p>
          <button className="btn small" onClick={choisirAptitudes}>Choisir ses aptitudes</button>
        </>
      )}
    </section>
  );
}
