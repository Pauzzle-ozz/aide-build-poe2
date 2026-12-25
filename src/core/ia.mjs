// Les IA qui savent se brancher sur l'outil (serveur MCP) : reconnaître celle qui parle, pour signer ses messages dans l'interface.
const CONNUES = [
  ['Claude', /claude|anthropic/i],
  ['ChatGPT', /openai|chatgpt|codex/i],
  ['Gemini', /gemini|google|antigravity|\bagy\b/i],
];

/** Nom de l'IA d'après ce que son logiciel dit de lui (nom du client MCP, en-tête User-Agent). null : inconnue. */
export function nomIA(...indices) {
  for (const indice of indices) {
    const trouvee = indice && CONNUES.find(([, motif]) => motif.test(indice));
    if (trouvee) return trouvee[0];
  }
  return null;
}
