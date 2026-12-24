// Espaces insécables des textes de l'interface, posées à la construction du site (vite.config) : dans le code, les textes
// s'écrivent avec des espaces ordinaires, et « Discipline » ou « Lequel ? » ne se coupent jamais en fin de ligne à l'écran.
// Une espace insécable vaut une espace ordinaire pour JavaScript : le code autour des textes ne change pas de sens.

/** « mot » : les guillemets restent collés au mot. Une expression régulière qui commence ou finit par eux n'est pas touchée. */
export const guillemets = (code) => code.replace(/« (?!\/)/g, '«\u00a0').replace(/(?<!\/) »/g, '\u00a0»');

/** Ponctuation double (? ! ; :) d'une phrase : reste sur la ligne du mot qui précède. */
export const ponctuation = (code) => code.replace(/(?<=[\p{L}\d»)\u00a0%}]) (?=[?!;:](?:[\s<'"`]|$))/gmu, '\u00a0');
