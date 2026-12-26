// Champ de nombre qu'on peut vider et retaper : la valeur n'est transmise que si elle est dans les limites,
// et le champ reprend la valeur en cours quand on le quitte.
// pause : n'envoyer qu'une fois le nombre écrit en entier (« 45 » ne passe pas par « 4 »), après un arrêt ou en quittant le champ.
import { useEffect, useRef, useState } from 'react';

export default function ChampNombre({ value, min, max, onChange, pause = false, className = '', ...reste }) {
  const [texte, setTexte] = useState(String(value));
  const attente = useRef(null); // { t, partir }
  const partir = () => {
    const a = attente.current;
    attente.current = null;
    clearTimeout(a?.t);
    a?.partir();
  };
  useEffect(() => partir, []);
  useEffect(() => setTexte(String(value)), [value]);
  return (
    <input
      {...reste}
      className={`input champ-nombre ${className}`}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={texte}
      onChange={(e) => {
        setTexte(e.target.value);
        const n = Number(e.target.value);
        clearTimeout(attente.current?.t);
        attente.current = null;
        if (e.target.value === '' || !Number.isInteger(n) || n < min || n > max || n === value) return;
        if (pause) attente.current = { t: setTimeout(partir, 900), partir: () => onChange(n) };
        else onChange(n);
      }}
      onKeyDown={(e) => e.key === 'Enter' && attente.current && (e.preventDefault(), partir())}
      onBlur={() => {
        if (attente.current) partir();
        else setTexte(String(value));
      }}
      onFocus={(e) => e.target.select()}
    />
  );
}
