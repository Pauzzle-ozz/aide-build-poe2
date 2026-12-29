// Page « Aide » : ce qu'il faut pour se servir de l'outil, dans l'ordre où on en a besoin.
import { useEffect, useState } from 'react';
import Page from '../components/Page.jsx';
import { get, WEB } from '../api.js';
import { PAGES } from '../adresse.js';
import { useIsMobile } from '../mobile.js';

const REPO = 'https://github.com/Pauzzle-ozz/aide-build-poe2';
const Lien = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function HelpPanel({ connected, aller, allerWiki, allerMarche, retour }) {
  const mobile = useIsMobile();
  return (
    <Page titre="Aide" className="etroite aide" libre retour={retour}>
      <div>
        {mobile && (
          <>
            <h2>Se déplacer sur téléphone</h2>
            <ul>
              <li><b>En bas</b>, les endroits de l'outil : l'accueil, votre build, le bac à sable, le wiki et le menu.</li>
              <li><b>En haut</b> d'un build, ses six pages : arbre, objets, gemmes, personnage, dégâts et notes. Touchez son nom pour changer de niveau, de classe ou de build.</li>
              <li>La flèche en haut à gauche dit toujours où elle ramène. Le bouton « retour » de votre téléphone ferme d'abord ce qui est ouvert, puis revient à la page d'avant.</li>
            </ul>
          </>
        )}

        <h2>Commencer</h2>
        <p>Tout part de l'<button className="lien" onClick={() => aller('accueil')}>accueil</button> : vous y reprenez votre build, en créez un, ou allez dans le wiki.</p>
        <ol>
          <li>Dans <button className="lien" onClick={() => aller('builds')}>Mes builds</button>, créez un build : classe, ascendance, puis évolutif ou unique. Ou importez-en un depuis Path of Building.</li>
          <li>Dans <button className="lien" onClick={() => aller('tree')}>Arbre</button>, {mobile ? 'touchez un passif, puis « Allouer »' : 'cliquez sur un passif'} : le chemin jusqu'à lui est pris avec.</li>
          <li>Dans <button className="lien" onClick={() => aller('skills')}>Gemmes</button>, choisissez une aptitude, puis ses soutiens. Dans <button className="lien" onClick={() => aller('items')}>{mobile ? 'Objets' : 'Équipement'}</button>, touchez une case vide : l'outil propose quoi y mettre. Choisissez une base, puis ses affixes et leurs Paliers.</li>
          <li>En haut de l'écran, « Valider » enregistre vos changements.</li>
        </ol>

        <h2>Build évolutif ou build unique</h2>
        <ul>
          <li><b>Build évolutif</b> : un seul build, de l'Acte 1 à la fin de jeu. Il a une étape par acte, chacune avec son niveau, son arbre, ses gemmes et son équipement. {mobile ? 'Sous son nom, les flèches passent' : 'La ligne sous son nom passe'} d'une étape à l'autre, et toutes les pages montrent l'étape ouverte.</li>
          <li><b>Build unique</b> : un personnage à un seul niveau. Il n'évolue pas.</li>
          <li>« Vos étapes »{mobile && " (touchez le nom de l'étape)"} dit ce qui change d'une étape à la suivante : passifs à prendre ou à rendre, gemmes, objets, et les récompenses de quête à ne pas rater d'ici là. Vous pouvez y écrire vos conseils.</li>
          <li><b>Préparer les étapes</b> : remplissez une étape avancée, et l'outil met dans celles d'avant ce que vous aurez déjà à leur niveau. C'est un point de départ : ajustez-le.</li>
          <li>Une étape à commencer reprend celle d'avant, et la suit tant que vous n'y changez rien.</li>
          <li>Pour passer d'un type à l'autre, {mobile ? 'touchez' : 'cliquez sur'} le nom du build : l'outil fait une copie, l'original ne change jamais.</li>
        </ul>

        <h2>Le labo, et les annexes d'un build</h2>
        <ul>
          <li>Chaque build a son <b>labo</b> : une copie où vous changez tout ce que vous voulez, même l'équipement d'un personnage importé du jeu. Le <b>build principal</b>, lui, ne bouge pas.</li>
          <li>{mobile ? 'La fiole, en haut de l\'écran, fait passer' : 'Dans le menu de gauche, sous le nom du build ouvert, le bouton « Principal / Labo » fait passer'} de l'un à l'autre. Dans le labo, l'écran est vert, et l'écart avec le build principal s'affiche {mobile ? 'à côté de la Vie' : 'sous chaque chiffre du haut'}.</li>
          <li><b>{mobile ? 'Écarts' : 'Comparer'}</b> dit ce que le labo change : les dégâts de chaque aptitude, les valeurs du personnage, et les passifs, gemmes et objets à changer pour y arriver.</li>
          <li><b>Annexes</b> : le résultat vous plaît ? « Enregistrer » le garde à côté de votre build, sans rien remplacer. Un build a son <b>Principal</b>, et jusqu'à cinq annexes numérotées <b>i, ii, iii, iv, v</b>, chacune avec son propre labo. {mobile ? 'Leur rangée, sous le nom du build, passe' : 'Leur rangée, sous le nom du build ouvert, passe'} de l'une à l'autre. Pour partir d'une copie sans passer par le labo : « Créer une annexe », {mobile ? 'en touchant' : 'en cliquant sur'} le nom du build.</li>
          <li>Vous pouvez aussi demander à votre IA de chercher des améliorations dans le labo de votre build.</li>
        </ul>

        <h2>Les quatre espaces</h2>
        <ul>
          <li><b>Votre build</b> : votre personnage, importé du jeu ou créé ici. Son arbre, son équipement, ses gemmes, ses valeurs et ses dégâts.</li>
          <li><b>Bac à sable</b> : les mêmes pages, avec un personnage libre, à part de vos builds. Pour tester des changements sur un build que vous avez, prenez plutôt son labo.</li>
          <li><b>Wiki</b> : tous les passifs, les gemmes, les objets, l'artisanat, les zones et les mécaniques du jeu. Pour un objet ou une gemme, il dit comment l'obtenir et où il irait dans votre build.</li>
          <li><b>Marché</b> : combien coûte un objet en ce moment.</li>
        </ul>

        <h2>Le wiki</h2>
        <ul>
          <li>La grande recherche de <button className="lien" onClick={() => allerWiki()}>son accueil</button> cherche partout à la fois : passifs, gemmes, objets, artisanat et mots du jeu, en français ou en anglais, par le nom ou par l'effet. Une faute de frappe est corrigée, et un mot de joueur est traduit : « shock » donne Électrocution.</li>
          <li><button className="lien" onClick={() => allerWiki('recherche-intelligente')}>Recherche intelligente</button> : vous ne savez pas quoi écrire ? Dites ce que vous cherchez (un Unique, un affixe, un passif, une recette…), puis répondez aux questions, une à la fois, jusqu'aux bons articles. « Je ne sais pas » passe à la question suivante, et {mobile ? 'toucher' : 'cliquer sur'} une réponse déjà donnée permet de la changer.</li>
          <li><button className="lien" onClick={() => allerWiki('mon-personnage')}>Mon personnage</button> : choisissez une classe, une ascendance, une arme et un niveau. La page montre ce qui lui va à ce moment du jeu : les récompenses de l'acte à ne pas rater, les gemmes, l'équipement, les Uniques et les Talents. Elle part de votre build, sans jamais le modifier.</li>
          <li>« Sur votre build », sur la fiche d'un objet, d'une gemme, d'une Rune ou d'un Talent à instiller, dit où il irait et ce qu'il remplacerait. Un bouton le met en place et vous montre le résultat ; un autre le met d'abord dans le labo. À l'inverse, « Sa fiche dans le wiki » vous y mène depuis votre équipement, vos gemmes et l'arbre.</li>
          <li>« Améliorer cet objet », sur la fiche d'une base ou d'un Unique : combien de Châsses il peut avoir, sa Qualité, le niveau d'objet à viser, les orbes qui vont dessus et combien de fois, dans quel ordre les utiliser, et pourquoi le jeu en refuse un. La fiche d'un orbe a « Bien l'utiliser ».</li>
          <li>Dans une rubrique, les filtres gardent un type d'objet, un acte, un niveau, un attribut ou une étiquette. Le nombre entre parenthèses dit combien il en restera.</li>
          <li>Dans une rubrique, la recherche ne regarde que là, et vous dit combien il y en a dans les autres.</li>
          <li><button className="lien" onClick={() => allerWiki('zones')}>Zones et Cartes</button> : les zones de chaque acte avec leur niveau et leur Boss, et les récompenses permanentes à ne pas rater. Puis les Cartes et les autres lieux de fin de jeu.</li>
          <li><button className="lien" onClick={() => allerWiki('mecaniques')}>Mécaniques</button> : Brèche, Délire, Rituel et les autres, avec leur règle, leurs objets et leurs lieux.</li>
          <li><button className="lien" onClick={() => allerWiki('ascendances')}>Classes et ascendances</button> : ce que chacune apporte, avec ses Talents et ses gemmes.</li>
          <li>Sur la fiche d'une gemme, réglez son niveau pour voir ses effets, son coût et ce qu'elle demande.</li>
          <li><button className="lien" onClick={() => allerWiki('affixes')}>Affixes</button> : tout ce qu'un objet peut avoir au hasard ou par artisanat, avec ses Paliers. La fiche d'une base montre tous les affixes qu'elle peut avoir.</li>
          <li><button className="lien" onClick={() => allerWiki('delire')}>Recettes de Délire</button> : cliquez sur vos Émotions liquides pour voir tout ce qu'elles donnent, sur une amulette ou un joyau.</li>
          <li><button className="lien" onClick={() => allerWiki('ameliorations')}>Uniques à améliorer</button> : les armures, armes et bijoux qui peuvent évoluer, avec l'endroit, les étapes, et s'il faut équiper l'objet.</li>
          {!mobile && <li>Chaque fiche a sa propre adresse : le bouton « retour » du navigateur marche, et un clic avec Ctrl l'ouvre dans un autre onglet.</li>}
        </ul>

        <h2>Le marché</h2>
        <ul>
          <li>Écrivez le nom d'un objet, en français ou en anglais : <button className="lien" onClick={() => allerMarche()}>le marché</button> donne son prix en Orbes divins, en Orbes du chaos et en Orbes exaltés. La monnaie dans laquelle il se vend d'ordinaire est en doré.</li>
          <li>On y trouve les monnaies, les Essences, les Runes, les gemmes, les Présages, les Fragments, les Tablettes et les Uniques. {mobile ? 'Touchez' : 'Cliquez sur'} un objet pour voir sa semaine et ses autres versions.</li>
          <li>Dans le wiki, la fiche d'un objet donne son prix, et « Voir sur le marché » vous y mène.</li>
          <li>Les prix viennent de poe.ninja, qui les renouvelle toutes les dix minutes ; l'heure affichée est la leur. Choisissez votre ligue en haut de la page. Standard et Hardcore n'ont que très peu de prix ; une ligue terminée garde les derniers connus, ou aucun.</li>
          <li>« +20 % en 7 jours, compté en Orbes divins » : l'objet vaut plus d'Orbes divins qu'il y a une semaine. Si l'Orbe divin a baissé pendant ce temps, l'objet n'a pas forcément monté pour vous.</li>
        </ul>

        <h2>L'arbre</h2>
        <ul>
          {!mobile && <li><b>À la souris</b> : glissez pour vous déplacer, molette pour zoomer. Survoler un passif montre le chemin et son coût, cliquer le prend ou le retire. Un clic droit sur un passif d'attribut déjà pris choisit Force, Dextérité ou Intelligence.</li>}
          <li><b>Au doigt</b> : glissez pour vous déplacer, pincez pour zoomer. Toucher un passif ouvre sa carte, et rien n'est pris tant que vous n'appuyez pas sur « Allouer ».</li>
          <li><b>Joyaux</b> : attribuez une Châsse de Joyau, puis cliquez dessus pour choisir le joyau. Vos Châsses sont aussi listées sous l'équipement. Un cercle montre le rayon d'un joyau qui agit sur les passifs autour de lui.</li>
          <li><b>Passif caché</b> : certains passifs ne se débloquent qu'après d'autres. Cliquez dessus : l'outil donne les étapes exactes pour l'atteindre.</li>
        </ul>

        <h2>L'équipement</h2>
        <ul>
          <li><b>Fabriquer un objet</b> : dans <button className="lien" onClick={() => aller('items')}>Équipement</button>, choisissez les affixes que vous cherchez, puis « Comment le fabriquer ». L'outil donne les objets qu'il vous faut et l'ordre pour les utiliser. Touchez un orbe ou une Essence pour ouvrir sa fiche.</li>
          <li>Le jeu ne dit pas quelles sont les chances de chaque affixe. L'outil dit donc combien d'affixes différents peuvent tomber, sans inventer de pourcentage.</li>
          <li><b>Personnage importé du jeu</b> : son équipement reste tel quel. Pour essayer d'autres objets, ouvrez le labo du build : les vrais ne bougent pas.</li>
          <li>Sous les cases, l'outil montre ce que chaque objet apporte à vos dégâts.</li>
          <li><b>Prix du marché</b> : chaque Unique affiche son prix dans la monnaie où il se vend (Orbes divins, du chaos, exaltés, d'augmentation) et ce que cela fait dans les autres ; la page donne le total de vos Uniques. Ce sont les prix de poe.ninja, relus toutes les dix minutes. Choisissez votre ligue à côté du prix : en cours, Standard, Hardcore ou terminée (dernier prix connu). Personne ne publie le prix des Uniques en Standard et en Hardcore.</li>
          <li><b>Marché officiel</b> : il n'accepte pas de recherche déjà remplie. Le bouton copie le nom anglais de l'objet et ouvre le marché : il reste à le coller dans la barre de recherche. Il faut y être connecté avec votre compte Path of Exile.</li>
          <li><b>Objets Rares</b> : leur prix dépend de leurs affixes, et le jeu interdit de lire ses annonces automatiquement. L'outil vous donne donc sa base et ses affixes en anglais, un par un, à copier dans les filtres du marché officiel.</li>
          <li><b>Écuyer</b> (Chevalier) : il a son propre équipement. Dans Équipement, passez de « Votre personnage » à « Votre Écuyer ». Il lui faut au moins une arme pour que ses dégâts se calculent.</li>
          <li><b>Amulette</b> : « Instiller un Talent éminent » lui fait attribuer un talent de l'arbre sans dépenser de point, et donne les trois Émotions liquides à utiliser.</li>
          <li><b>Artiste martial</b> : les Runes tatouées et les Poings de pierre se règlent aussi dans Équipement, dès que le passif est attribué.</li>
        </ul>

        <h2>Les aptitudes données par un objet</h2>
        <ul>
          <li>Certains objets et passifs donnent une aptitude : c'est le cas des baguettes, des bâtons et des sceptres. Elle apparaît toute seule dans <button className="lien" onClick={() => aller('skills')}>Gemmes</button>, avec le nom de l'objet qui la donne, et disparaît avec lui.</li>
          <li>Vous pouvez lui ajouter des soutiens quand le jeu le permet, ou la désactiver pour voir vos valeurs sans elle.</li>
        </ul>

        <h2>Les valeurs du personnage</h2>
        <ul>
          {mobile ? <li>La Vie reste en haut de l'écran. Touchez le nom du build pour voir les Dégâts, le Mana et les Résistances. Ce qu'un passif ou un objet changerait est écrit dans sa carte.</li> : <li>Dégâts, Vie, Mana et Résistances restent en haut de l'écran. Pointez un passif ou un objet : ce qu'il changerait s'affiche sous le chiffre et dans sa carte.</li>}
          <li>Dans <button className="lien" onClick={() => aller('stats')}>{mobile ? 'Perso' : 'Personnage'}</button>, cliquez sur une valeur pour voir d'où elle vient.</li>
          <li><b>Ensembles d'armes</b> : dès que votre build se sert du deuxième, choisissez {mobile ? 'dans Objets' : "en haut de l'écran"} celui que vous tenez. Toutes les valeurs, sur toutes les pages, sont alors les siennes. Pour garder la même arme partout, cochez « Verrouiller à tous les Ensembles d'armes » dans l'équipement.</li>
          <li>Pas encore comptés : les Joyaux intemporels, les Flacons, les Charmes et les effets temporaires des aptitudes.</li>
        </ul>

        <h2>Les dégâts</h2>
        <ul>
          <li><button className="lien" onClick={() => aller('degats')}>Dégâts</button> calcule chaque aptitude de votre build. {mobile ? "L'aptitude choisie est celle dont l'écart s'affiche dans la carte d'un passif, d'un objet ou d'une gemme." : "L'aptitude choisie est celle dont le chiffre reste en haut de l'écran, et dont l'écart s'affiche quand vous pointez un passif, un objet ou une gemme."}</li>
          <li>Le chiffre est <b>théorique</b> : il suppose un ennemi et une situation de combat. Les deux sont affichés à côté, et vous pouvez les changer. Il sert surtout à comparer deux choix.</li>
          <li>Cliquez sur une étape de « D'où ça vient » pour voir les passifs, les objets et les gemmes qui y participent.</li>
          <li>« Garder comme repère » retient l'état actuel : changez ensuite ce que vous voulez, la page dit ce que vous y gagnez.</li>
          <li>Dans <button className="lien" onClick={() => aller('skills')}>Gemmes</button>, le même calcul s'affiche pour l'aptitude choisie, avec les dégâts que chaque soutien ajoute ou ajouterait.</li>
          <li>Les altérations (Embrasement, Poison, Saignement…) comptent dans le chiffre, et la page dit combien de Touches il faut pour Geler ou Étourdir l'Ennemi. Avec des Totems, le chiffre les compte tous. Pour vos Créatures, il compte leur nombre maximum quand le jeu en fixe un, sinon une seule.</li>
          <li><b>Spectres et Bêtes domptées</b> : dans Gemmes, choisissez le monstre que vous avez capturé. Ses dégâts se calculent alors comme ceux d'une autre Créature.</li>
        </ul>

        <h2>Cartes et mots soulignés</h2>
        <ul>
          <li>Un mot souligné a sa définition officielle : survolez-le ou touchez-le. Un clic sur le mot la garde ouverte.</li>
          {!mobile && <li>Au survol, une carte ne gêne jamais la souris : elle passe au travers. Dans l'arbre, elle se pose au-dessus du talent, comme en jeu. Pour la garder ouverte, faites un <b>clic droit</b> sur le passif, l'objet ou la gemme. Vous pouvez alors cliquer sur ses mots soulignés : leurs définitions s'ouvrent à côté. Un clic en dehors ferme tout, sans rien changer au build.</li>}
          <li>Le bouton FR / EN{mobile ? ' de la page Menu' : ''} affiche les textes du jeu en anglais, pratique pour suivre un guide étranger.</li>
        </ul>

        <h2>Valider, annuler</h2>
        <ul>
          <li>Tout changement reste un brouillon jusqu'à « Valider ». Vous pouvez changer de build ou fermer la page : le brouillon vous attend. « Annuler » revient à la dernière version validée.</li>
          <li>Dans un <b>labo</b> et dans le <b>bac à sable</b>, il n'y a rien à valider : ils ne comptent pas. Dans le bac à sable, « Enregistrer » fait de votre idée un nouveau build.</li>
        </ul>

        <h2>Avec le jeu</h2>
        <ul>
          <li><b>Importer mon personnage</b> (Mes builds) : votre personnage arrive avec son arbre, ses gemmes et son équipement, en passant par le programme gratuit Path of Building. <button className="lien" onClick={() => aller('import')}>Voir comment faire</button></li>
          {!mobile && <li><b>Mettre à jour</b>, en haut d'un build importé : votre personnage a progressé, son build le suit, avec son nom et vos notes. Vous voyez ce qui a changé avant de valider.</li>}
          <li><b>Envoyer dans le jeu</b> : votre build s'affiche dans le Planificateur de Build du jeu, comme un guide. Il ne place aucun point à votre place. Un build évolutif part en un seul fichier avec toutes ses étapes, ou une seule à la fois.</li>
          {!mobile && <li>Un objet copié en jeu (Ctrl + C, souris dessus) se colle dans la page Équipement avec Ctrl + V. Vous pouvez ensuite changer ses affixes et ses runes.</li>}
        </ul>

        {!mobile && (
          <>
            <h2>Raccourcis clavier</h2>
            <dl className="raccourcis">
              {PAGES.filter((p) => p.touche).map((p) => (
                <div key={p.id}><dt><kbd>{p.touche.toUpperCase()}</kbd></dt><dd>{p.label}</dd></div>
              ))}
              <div><dt><kbd>Échap</kbd></dt><dd>Fermer, puis revenir à l'arbre</dd></div>
            </dl>
          </>
        )}

        <h2>Où sont vos builds ?</h2>
        {WEB ? (
          <>
            <p>Dans ce navigateur, sur cet appareil, et dans votre compte si vous en avez un. Personne d'autre ne les voit.</p>
            <ul>
              <li>Pour les avoir aussi sur un autre appareil, <button className="lien" onClick={() => aller('profil')}>créez un profil</button> : un pseudo et un mot de passe, sans adresse mail.</li>
              <li>Sans compte, effacer les données de ce site les efface aussi : gardez une sauvegarde récente, depuis Mes builds.</li>
              <li>Pour en partager un, « Exporter vers PoB » (menu du build, en haut) donne un code à copier.</li>
            </ul>
          </>
        ) : (
          <p>Dans le dossier <code>builds</code> de l'outil, un fichier par build. Avec <button className="lien" onClick={() => aller('compte')}>un compte</button>, vous retrouvez les mêmes sur le site, par exemple depuis votre téléphone.</p>
        )}
        <h3>Ce que le site garde d'un compte</h3>
        <p>Votre pseudo, vos builds enregistrés et une empreinte de votre mot de passe. Le mot de passe lui-même ne quitte pas votre appareil. Un mot de passe oublié ne se retrouve donc pas. Vous pouvez supprimer votre compte quand vous voulez : tout est effacé.</p>

        <h2>Écrire à votre IA</h2>
        <ul>
          <li>Dans <button className="lien" onClick={() => aller('notes')}>Notes</button>, l'onglet <button className="lien" onClick={() => aller('discussion')}>Écrire à l'IA</button> sert à lui poser une question sur votre build, ou à lui demander un changement.</li>
          <li>« Envoyer à Claude » {mobile ? "copie votre message. Ouvrez Claude avec le bouton qui apparaît, collez le message dans une nouvelle conversation, envoyez-le, puis revenez ici" : "ouvre l'application Claude avec votre message déjà écrit : il ne reste qu'à l'envoyer. Il est aussi copié, pour le coller dans Claude sur le web, ou dans une autre IA"}. Rien n'est à payer en plus : c'est votre abonnement qui répond.</li>
          <li>Votre IA reçoit la question avec tout le build : passifs, gemmes, équipement, et ce que ses annexes changent. Sa réponse s'affiche dans le même onglet.</li>
          <li>Si elle modifie quelque chose, c'est dans une annexe. Votre build principal ne bouge pas.</li>
          <li>Il faut d'abord l'avoir branchée, une fois pour toutes : la suite dit comment. La discussion reste sur cet appareil.</li>
          {WEB && <li>Une réponse donnée pendant que le site est fermé ou en veille vous attend sept jours au plus : elle s'affiche quand vous le rouvrez.</li>}
        </ul>

        <h2>Avec une IA : Claude, ChatGPT ou Gemini</h2>
        {WEB ? <IAEnLigne mobile={mobile} /> : <IAInstallee connected={connected} />}

        <h2>Sources</h2>
        <ul>
          <li>Passifs, gemmes, objets, définitions et textes français : les fichiers du jeu, version 1.0. Un texte que le jeu n'a pas encore traduit est signalé « Traduction non officielle ».</li>
          <li>Positions de l'arbre et liste des uniques : <Lien href="https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2">Path of Building Community (PoE2)</Lien>. Icônes : <Lien href="https://poe2db.tw/fr/">poe2db.tw</Lien>.</li>
          <li>Prix du marché : estimations de <Lien href="https://poe.ninja/poe2/economy">poe.ninja</Lien>.</li>
          <li>Pour débuter dans le jeu : <Lien href="https://kami-labs.fr/path-of-exile-2/guide-debutant-path-of-exile-2/">le guide de Kami Labs</Lien>.</li>
          <li>Code de l'outil : <Lien href={REPO}>GitHub</Lien>.</li>
        </ul>
        <p className="muted">Outil de fan, non affilié à Grinding Gear Games. Images et textes du jeu © Grinding Gear Games.</p>
        <p className="muted" lang="en">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>
      </div>
    </Page>
  );
}

function IAEnLigne({ mobile }) {
  return (
    <>
      <p>
        Votre IA peut lire et modifier vos builds, chercher dans les données du jeu et vous montrer ce dont elle parle. Le bouton « Votre IA » du menu donne un
        lien personnel et dit où le coller : dans Claude, ChatGPT ou Gemini.
      </p>
      <ul>
        <li>Avec un compte, ce lien est le même sur tous vos appareils. Sans compte, il ne vaut que pour ce navigateur.</li>
        <li>Gardez le site ouvert pendant qu'elle travaille. S'il est ouvert sur plusieurs appareils, elle travaille sur la page que vous avez regardée en dernier.</li>
        <li>Ce qu'elle change reste un brouillon jusqu'à ce que vous cliquiez sur « Valider ».</li>
        {mobile && <li>ChatGPT et Gemini se branchent depuis un ordinateur. Claude peut aussi l'être depuis votre téléphone.</li>}
        <li>
          Avec ce lien, elle connaît déjà la méthode « Expert build ». Pour qu'elle la garde dans toutes vos conversations,{' '}
          <a href="/expert-build-poe2.zip" download>téléchargez ce skill</a> : la même fenêtre dit où le mettre.
        </li>
      </ul>
      <p className="muted">Il existe aussi une <Lien href={REPO}>version à installer sur votre ordinateur</Lien>.</p>
    </>
  );
}

function IAInstallee({ connected }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    get('/api/state').then(setState).catch(() => {});
  }, []);
  const mcpPath = `${state?.root || 'C:\\chemin\\vers\\aide build poe2'}\\src\\mcp\\server.mjs`;
  const json = JSON.stringify({ mcpServers: { 'aide-build-poe2': { command: 'node', args: [mcpPath] } } }, null, 2);
  const code = (nom, lignes, valeur) => (
    <textarea className="input code-box" aria-label={nom} readOnly rows={lignes} value={valeur} onFocus={(e) => e.target.select()} />
  );
  return (
    <>
      <p>
        Votre IA peut lire et modifier vos builds, chercher dans les données du jeu et vous montrer ce dont elle parle. Ce qu'elle change reste un brouillon
        jusqu'à « Valider ». Liaison avec l'outil : <span className={`status-dot ${connected ? 'on' : ''}`} /> {connected ? 'connectée' : 'coupée'}.
      </p>
      <p>Demandez-lui par exemple :</p>
      <ul>
        <li>« Crée-moi un build Titan niveau 70 et explique-moi la progression dans les notes. »</li>
        <li>« Quels Talents éminents proches m'apporteraient de la Résistance au Chaos ? »</li>
        <li>« Quelles Gemmes de soutien vont bien avec mon aptitude principale ? »</li>
      </ul>
      <details>
        <summary>Brancher Claude</summary>
        <p>Claude Code : ouvrez-le dans le dossier de l'outil et acceptez le serveur proposé. Pour l'avoir dans tous vos dossiers :</p>
        {code('Commande pour Claude Code', 3, `claude mcp add --scope user aide-build-poe2 -- node "${mcpPath}"`)}
        <p>Claude Desktop : dans Paramètres, Développeur, « Modifier la config », ajoutez ceci à <code>claude_desktop_config.json</code>, puis redémarrez Claude :</p>
        {code('Réglage pour Claude Desktop', 9, json)}
      </details>
      <details>
        <summary>Brancher ChatGPT</summary>
        <p>L'application ChatGPT sur ordinateur et Codex partagent le même réglage. Dans un terminal :</p>
        {code('Commande pour ChatGPT et Codex', 3, `codex mcp add aide-build-poe2 -- node "${mcpPath}"`)}
        <p>Sans terminal, ajoutez ceci à la fin de <code>%USERPROFILE%\.codex\config.toml</code>, puis redémarrez l'application :</p>
        {code('Réglage pour ChatGPT et Codex', 4, `[mcp_servers.aide-build-poe2]\ncommand = "node"\nargs = ['${mcpPath}']`)}
        <p>Le site chatgpt.com ne voit pas un outil installé chez vous : utilisez la version en ligne.</p>
      </details>
      <details>
        <summary>Brancher Gemini</summary>
        <p>
          Avec Antigravity, l'application de Google où travaille Gemini : Plugins, Installed, MCP Servers, « Copy Config File Path ». Ouvrez ce fichier
          (<code>%USERPROFILE%\.gemini\config\mcp_config.json</code>) et mettez-y ceci :
        </p>
        {code('Réglage pour Antigravity', 9, json)}
      </details>
    </>
  );
}
