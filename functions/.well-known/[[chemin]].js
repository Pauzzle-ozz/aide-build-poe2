// Fonction Cloudflare Pages : /.well-known/… n'existe pas ici. Avant de se brancher sur /mcp/<jeton>, ChatGPT et Gemini y cherchent
// une page de connexion ; sans cette réponse, le site leur renverrait son accueil et ils ne sauraient pas qu'il n'y en a pas
// (le lien personnel suffit).
export const onRequest = () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
