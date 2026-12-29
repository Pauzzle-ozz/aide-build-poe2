// Icônes au trait de l'interface (menu, onglets du téléphone, boutons).
const TRAITS = {
  maison: <path d="M3.5 11.5 12 4l8.5 7.5M6 9.5V20h12V9.5M10 20v-6h4v6" />,
  tree: (
    <>
      <circle cx="12" cy="5" r="2.5" />
      <circle cx="5" cy="18" r="2.5" />
      <circle cx="19" cy="18" r="2.5" />
      <path d="M10.8 7.2 6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9" />
    </>
  ),
  gem: (
    <>
      <path d="M6 3h12l4 6-10 12L2 9z" />
      <path d="M2 9h20M12 21 8 9l4-6 4 6z" />
    </>
  ),
  armour: <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />,
  notes: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5M9 12h7M9 16h7" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  paliers: <path d="M3 20h18M4 20v-5h5v5M9.5 20V10h5v10M15 20V5h5v15" />,
  builds: (
    <>
      <path d="M3 7h6l2 2h10v10H3z" />
      <path d="M3 7V5h6l2 2" />
    </>
  ),
  char: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
  degats: (
    <>
      <path d="M14.5 3H21v6.5L10 18.5 5.5 14z" />
      <path d="M3.5 13.5l7 7M7 17l-3.5 3.5M12 12l5-5" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2z" />
      <path d="M12 6.5v14" />
    </>
  ),
  votre: (
    <>
      <path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.2l5.9-.8z" />
    </>
  ),
  comparer: <path d="M7.5 4 3.5 8l4 4M3.5 8H17M16.5 12l4 4-4 4M20.5 16H7" />,
  valide: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  actualiser: <path d="M20 5v5h-5M4 19v-5h5M19.4 10A8 8 0 0 0 5.6 7.2L4 9M4.6 14a8 8 0 0 0 13.8 2.8L20 15" />,
  seau: <path d="M4 9h16l-2 11.2a1 1 0 0 1-1 .8H7a1 1 0 0 1-1-.8zM5 9a7 6.5 0 0 1 14 0M8.2 13h7.6" />,
  fiole: (
    <>
      <path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" />
      <path d="M7.3 14.5h9.4" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.6M12 17.2v.1" />
    </>
  ),
  unique: <path d="M4 18.5h16M4.5 15 3 7l5 3.5L12 4l4 6.5L21 7l-1.5 8z" />,
  marteau: (
    <>
      <path d="M13 4.5 19.5 11l-3 3L10 7.5z" />
      <path d="M12.5 10 4 18.5 6.5 21l8.5-8.5M10 7.5 7.5 5h4l1.5-.5" />
    </>
  ),
  rune: (
    <>
      <path d="M12 2.5 19 8v8l-7 5.5L5 16V8z" />
      <path d="M12 7v10M12 9.5l3 2M12 13l-3 2" />
    </>
  ),
  goutte: (
    <>
      <path d="M12 3c3.5 4.2 6 7.4 6 11a6 6 0 0 1-12 0c0-3.6 2.5-6.8 6-11z" />
      <path d="M9 14.5a3 3 0 0 0 3 3" />
    </>
  ),
  enclume: (
    <>
      <path d="M7.5 6H21v2.5c-3.6.2-5.5 1.8-5.5 4.5v1.5h2V19h-10v-4.5h2V13c0-1.6-.7-2.5-2-3-2.3-.2-4-1.5-4.5-4z" />
    </>
  ),
  mots: <path d="M3 18 7.5 6 12 18M4.6 14h5.8M20 11v7M20 14.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />,
  replier: <path d="M4 4v16M20 12H9M13 7l-5 5 5 5" />,
  deplier: <path d="M4 4v16M8 12h11M15 7l5 5-5 5" />,
  bas: <path d="m6 9 6 6 6-6" />,
  haut: <path d="m6 15 6-6 6 6" />,
  droite: <path d="m9 6 6 6-6 6" />,
  gauche: <path d="m15 6-6 6 6 6" />,
  retour: <path d="M20 12H5M11 6l-6 6 6 6" />,
  annuler: <path d="M8 5 3.5 9.5 8 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-4" />,
  sommaire: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1" />,
  filtre: <path d="M4 6h16M7 12h10M10 18h4" />,
  importer: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19.5h16" />,
  bulle: <path d="M4 5h16v11H11l-4.5 4v-4H4z" />,
  compte: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.3 18.5c1-2.5 3-4 5.7-4s4.7 1.5 5.7 4" />
    </>
  ),
  cadenas: (
    <>
      <path d="M5 11h14v10H5z" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </>
  ),
  carte: (
    <>
      <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  boussole: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.8 8.2-2 5.6-5.6 2 2-5.6z" />
    </>
  ),
  portail: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5a4.5 4.5 0 1 1-4.5 4.5M12 12h.1" />
    </>
  ),
  // le marché et ses rayons
  balance: <path d="M12 4v16M8 20h8M4.5 7h15M4.5 7 2 13.5a2.7 2.7 0 0 0 5 0zM19.5 7 17 13.5a2.7 2.7 0 0 0 5 0z" />,
  pieces: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.8" />
      <path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6" />
    </>
  ),
  essence: <path d="M12 3c.8 3.6 5.5 5.8 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4 2.4-5 .2 1.7.9 2.5 1.9 2.8C10.4 8.8 10.7 5.5 12 3z" />,
  rituel: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6l5.2 9H6.8z" />
    </>
  ),
  abysse: <path d="M3 5h5l3 5-3 4 4 6M21 5h-6l1 4-3 4 4 7" />,
  cle: (
    <>
      <circle cx="8" cy="8" r="4.5" />
      <path d="M11.2 11.2 20 20M15.5 15.5l2.5-2.5M18.5 18.5l2-2" />
    </>
  ),
  tablette: <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3" />,
  croix: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  alerte: (
    <>
      <path d="M12 4 2.5 20h19z" />
      <path d="M12 10v5M12 17.6v.1" />
    </>
  ),
  questions: (
    <>
      <circle cx="11" cy="11" r="7.5" />
      <path d="m16.8 16.8 4 4M8.9 9.2a2.1 2.1 0 1 1 3.2 1.8c-.8.5-1.1.9-1.1 1.6M11 14.9v.1" />
    </>
  ),
  loupe: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
};

export default function Icone({ nom, taille = 22 }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" width={taille} height={taille} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {TRAITS[nom]}
    </svg>
  );
}
