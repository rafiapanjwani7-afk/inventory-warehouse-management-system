import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

export function useGsapDropdown(open) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open || !ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const context = gsap.context(() => {
      gsap.fromTo(ref.current, { autoAlpha: 0, y: -5, scale: 0.98 }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.16,
        ease: 'power2.out'
      });
    });
    return () => context.revert();
  }, [open]);
  return ref;
}
