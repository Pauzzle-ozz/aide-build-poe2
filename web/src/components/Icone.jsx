// Icônes au trait de l'interface (menu, onglets du téléphone, boutons).
const TRAITS = {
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
  replier: <path d="M4 4v16M20 12H9M13 7l-5 5 5 5" />,
  deplier: <path d="M4 4v16M8 12h11M15 7l5 5-5 5" />,
  bas: <path d="m6 9 6 6 6-6" />,
  haut: <path d="m6 15 6-6 6 6" />,
  retour: <path d="M20 12H5M11 6l-6 6 6 6" />,
  cadenas: (
    <>
      <path d="M5 11h14v10H5z" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </>
  ),
  croix: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  alerte: (
    <>
      <path d="M12 4 2.5 20h19z" />
      <path d="M12 10v5M12 17.6v.1" />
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
