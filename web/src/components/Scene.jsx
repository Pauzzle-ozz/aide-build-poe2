// L'arbre passif est toujours là : quand on ouvre une autre page, il se range dans sa miniature (menu, ou onglet
// « Arbre » sur téléphone) ; quand on revient, il en ressort, là où on l'avait laissé.
import { useLayoutEffect, useRef, useState } from 'react';

export default function Scene({ actif, children }) {
  const ref = useRef(null);
  const premier = useRef(true);
  const [phase, setPhase] = useState(actif ? 'pleine' : 'rangee'); // pleine | bouge | rangee
  useLayoutEffect(() => {
    if (premier.current) {
      premier.current = false;
      return;
    }
    const fin = actif ? 'pleine' : 'rangee';
    const el = ref.current;
    const cible = document.querySelector('[data-range-arbre]');
    if (!cible?.offsetWidth || !el.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setPhase(fin);
    setPhase('bouge');
    const a = el.getBoundingClientRect();
    const b = cible.getBoundingClientRect();
    const rangee = {
      transform: `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${Math.max(0.03, b.height / a.height)})`,
      opacity: 0.15,
    };
    const pleine = { transform: 'none', opacity: 1 };
    const anim = el.animate(actif ? [rangee, pleine] : [pleine, rangee], { duration: actif ? 260 : 200, easing: actif ? 'cubic-bezier(.2,.8,.3,1)' : 'cubic-bezier(.5,.1,.8,.5)' });
    anim.onfinish = () => setPhase(fin);
    return () => {
      anim.onfinish = null;
      anim.cancel();
    };
  }, [actif]);
  return (
    <div ref={ref} className={`scene ${phase}`} inert={!actif}>
      {children}
    </div>
  );
}
