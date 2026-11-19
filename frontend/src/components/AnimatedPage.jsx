import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

export default function AnimatedPage({ children }) {
  const root = useRef(null);
  useEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const context = gsap.context(() => {
      gsap.fromTo(root.current, { autoAlpha: 0, y: 8 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.22,
        ease: 'power2.out',
        clearProps: 'transform'
      });
    });
    return () => context.revert();
  }, []);
  return <div ref={root} className="page-enter">{children}</div>;
}
