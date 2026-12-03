import { useState, useEffect, useRef } from 'react';

export interface QuickNavSection {
  id: string;
  num: string | number;
  label: string;
}

interface SectionQuickNavProps {
  sections: QuickNavSection[];
  ariaLabel?: string;
  /** Clave opcional para reiniciar observadores cuando cambia contenido dinámico */
  watchKey?: string | number | boolean;
}

/**
 * Índice rápido de navegación por apartados dentro de la misma ventana.
 * Usa CSS `scroll-target-group: auto` + `:target-current` cuando el navegador lo soporta
 * y respaldo con `IntersectionObserver` + `aria-current="true"` para accesibilidad total.
 */
export default function SectionQuickNav({
  sections,
  ariaLabel = 'Apartados del formato clínico',
  watchKey,
}: SectionQuickNavProps) {
  const [activeSection, setActiveSection] = useState<string>(sections[0]?.id || '');
  const navRef = useRef<HTMLElement>(null);
  const idsKey = sections.map((s) => s.id).join('|');

  useEffect(() => {
    if (sections.length === 0) return;
    if (!sections.some((s) => s.id === activeSection)) {
      setActiveSection(sections[0].id);
    }

    const scrollRoot = document.querySelector<HTMLElement>('.main-content');
    const sectionEls = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (sectionEls.length === 0) return;

    const supportsNative =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('scroll-target-group: auto');

    if (supportsNative && navRef.current) {
      const syncFromNative = () => {
        const current = navRef.current?.querySelector<HTMLAnchorElement>('a:target-current');
        const href = current?.getAttribute('href');
        if (href && href.startsWith('#')) {
          setActiveSection(href.slice(1));
        }
      };
      syncFromNative();
      const target = scrollRoot || document;
      target.addEventListener('scrollend', syncFromNative);
      return () => target.removeEventListener('scrollend', syncFromNative);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        root: scrollRoot || null,
        rootMargin: '-20% 0px -65% 0px',
        threshold: 0,
      }
    );

    sectionEls.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [idsKey, watchKey]);

  function handleJump(e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) {
    e.preventDefault();
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  if (sections.length === 0) return null;

  return (
    <nav ref={navRef} className="hc-section-nav" aria-label={ariaLabel}>
      {sections.map((sec) => {
        const isCurrent = activeSection === sec.id;
        return (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            className={`hc-section-link ${isCurrent ? 'target-current' : ''}`}
            aria-current={isCurrent ? 'true' : undefined}
            onClick={(e) => handleJump(e, sec.id)}
          >
            <span className="hc-section-num" aria-hidden="true">
              {sec.num}
            </span>
            <span>{sec.label}</span>
          </a>
        );
      })}
    </nav>
  );
}
