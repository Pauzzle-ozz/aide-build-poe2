// Fonction Cloudflare Pages : /marche (prix des Uniques, publiés par poe.ninja, gardés dix minutes)
import { handleMarche } from '../cloudflare/handlers.mjs';

export const onRequestGet = ({ request, waitUntil }) => handleMarche(request, waitUntil);
