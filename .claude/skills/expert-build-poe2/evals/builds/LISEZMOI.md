# Builds des évals

Les 4 builds « Moine Foudre » (1/4 à 4/4) servent aux évals 2 et 3 de `evals.json`. Ils ne sont plus dans
`builds/` pour ne pas être publiés avec le site.

Ils ont été faits avec l'outil 0.5, puis migrés vers la 1.0 par l'outil lui-même (`src/core/migration.mjs`,
22/12/2026) : chacun garde son rapport de migration (passifs à replacer, gemmes renommées…), que `lire_build`
affiche et que l'interface montre à l'ouverture. Les versions 0.5 d'origine sont dans
`test/fixtures/builds-0.5/evals/` (tests de la migration).

Avant de lancer ces évals, copiez ces fichiers `.json` dans le dossier `builds/` du projet (ou, dans
l'interface, « Mes builds » → « Restaurer une sauvegarde » en choisissant chaque fichier).
