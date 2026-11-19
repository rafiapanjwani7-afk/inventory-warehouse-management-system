import { useEffect, useId, useRef } from 'react';
import { gsap } from 'gsap';
import { X } from 'lucide-react';

export default function Modal({ open, title, onClose, children, className = 'max-w-xl' }) {
  const titleId = useId();
  const backdropRef = useRef(null);
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const context = gsap.context(() => {
      if (reducedMotion) return;
      gsap.fromTo(backdropRef.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.16, ease: 'power1.out' });
      gsap.fromTo(panelRef.current, { autoAlpha: 0, y: 12, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out' });
    });
    panelRef.current?.focus();
    const handleKeyDown = event => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      context.revert();
    };
  }, [open]);

  if (!open) return null;
  return <div ref={backdropRef} role="presentation" tabIndex={-1} onKeyDown={event=>{
    if(event.key==='Escape'){event.stopPropagation();onClose()}
  }} onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }} className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4">
    <section ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`flex max-h-[min(90dvh,760px)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${className}`}>
      <header className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-slate-800">{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"><X size={18}/></button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-5">{children}</div>
    </section>
  </div>;
}
