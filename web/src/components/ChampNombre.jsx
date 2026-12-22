// Champ de nombre qu'on peut vider et retaper : la valeur n'est transmise que si elle est dans les limites,
// et le champ reprend la valeur en cours quand on le quitte.
import { useEffect, useState } from 'react';

export default function ChampNombre({ value, min, max, onChange, className = '', ...reste }) {
  const [texte, setTexte] = useState(String(value));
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
        if (e.target.value !== '' && Number.isInteger(n) && n >= min && n <= max && n !== value) onChange(n);
      }}
      onBlur={() => setTexte(String(value))}
      onFocus={(e) => e.target.select()}
    />
  );
}
