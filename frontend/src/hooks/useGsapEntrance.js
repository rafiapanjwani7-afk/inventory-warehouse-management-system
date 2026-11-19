import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function useGsapEntrance(selector = '[data-animate]', enabled = true) {
  const root = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!enabled || media.matches || !root.current) return undefined;
    const context = gsap.context(() => {
      gsap.utils.toArray(selector, root.current).forEach(target => {
        gsap.fromTo(target, { autoAlpha: 0, y: 12 }, {
          autoAlpha: 1,
          y: 0,
          duration: 0.35,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: { trigger: target, start: 'top 94%', once: true }
        });
      });
    }, root);
    return () => context.revert();
  }, [selector, enabled]);
  return root;
}
