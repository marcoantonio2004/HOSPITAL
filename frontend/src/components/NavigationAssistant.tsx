import { useState, useEffect, useRef, useMemo, useCallback, useId } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import {
  getScreenGuide,
  searchAssistantFaqs,
  getAllowedQuickNav,
  ASSISTANT_FAQS,
  TourStep,
  AssistantFaq,
} from '../utils/assistantGuides';
import {
  X,
  HelpCircle,
  Search,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  MapPin,
  Lightbulb,
  Play,
  ArrowRight,
  WifiOff,
  BookOpen,
} from 'lucide-react';

type AssistantTab = 'screen' | 'faq' | 'map';

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SUPPORTS_POPOVER =
  typeof window !== 'undefined' &&
  typeof HTMLElement !== 'undefined' &&
  Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');

function findVisibleElement(selectorList: string): HTMLElement | null {
  const selectors = selectorList
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sel of selectors) {
    try {
      const nodes = document.querySelectorAll<HTMLElement>(sel);
      for (const el of Array.from(nodes)) {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== 'hidden' &&
          style.display !== 'none' &&
          parseFloat(style.opacity) > 0
        ) {
          return el;
        }
      }
    } catch {
      // Selector inválido: ignorar
    }
  }
  return null;
}

export default function NavigationAssistant() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOffline, pendingCount } = useOffline();

  const userRole = (user?.rol || '').toLowerCase();
  const welcomeStorageKey = `hospital_assistant_welcomed_${user?.id_usuario || 'guest'}`;

  const panelId = useId();
  const panelTitleId = useId();
  const tourId = useId();
  const tourTitleId = useId();

  const panelRef = useRef<HTMLDialogElement>(null);
  const tourRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closePanelBtnRef = useRef<HTMLButtonElement>(null);
  const tourNextBtnRef = useRef<HTMLButtonElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistantTab>('screen');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFaqId, setSelectedFaqId] = useState<string | null>(null);
  const [showWelcomeHint, setShowWelcomeHint] = useState(false);

  // Estado del recorrido guiado interactivo (spotlight)
  const [tourActive, setTourActive] = useState(false);
  const [tourSteps, setTourSteps] = useState<TourStep[]>([]);
  const [tourIndex, setTourIndex] = useState(0);
  const [highlightRect, setHighlightRect] = useState<HighlightRect | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const guide = useMemo(
    () => getScreenGuide(location.pathname, userRole),
    [location.pathname, userRole]
  );

  const filteredFaqs = useMemo(
    () => searchAssistantFaqs(searchQuery, userRole),
    [searchQuery, userRole]
  );

  const contextualFaqs = useMemo(() => {
    const allowedMap = new Map(
      ASSISTANT_FAQS.filter((f) => !f.roles || userRole === 'admin' || f.roles.includes(userRole)).map(
        (f) => [f.id, f]
      )
    );
    return guide.quickFaqIds
      .map((id) => allowedMap.get(id))
      .filter((f): f is AssistantFaq => Boolean(f));
  }, [guide.quickFaqIds, userRole]);

  const quickNavItems = useMemo(() => getAllowedQuickNav(userRole), [userRole]);

  const groupedNav = useMemo(() => {
    const groups: Record<string, typeof quickNavItems> = {};
    for (const item of quickNavItems) {
      if (!groups[item.category]) groups[item.category] = [];
      groups[item.category].push(item);
    }
    return groups;
  }, [quickNavItems]);

  // Sugerencia discreta y no intrusiva solo en la primera visita del usuario
  useEffect(() => {
    try {
      const seen = localStorage.getItem(welcomeStorageKey);
      if (!seen) {
        const timer = window.setTimeout(() => {
          setShowWelcomeHint(true);
        }, 1200);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignorar si storage no está disponible
    }
  }, [welcomeStorageKey]);

  const dismissWelcomeHint = useCallback(() => {
    setShowWelcomeHint(false);
    try {
      localStorage.setItem(welcomeStorageKey, '1');
    } catch {
      // noop
    }
  }, [welcomeStorageKey]);

  // Sincronizar <dialog popover="manual"> nativo para el panel principal
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    if (SUPPORTS_POPOVER) {
      try {
        if (isOpen && !el.matches(':popover-open')) {
          el.showPopover();
        } else if (!isOpen && el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Fallback seguro
      }
    }
  }, [isOpen]);

  // Sincronizar <dialog popover="manual"> nativo para la tarjeta del recorrido guiado
  useEffect(() => {
    const el = tourRef.current;
    if (!el) return;
    if (SUPPORTS_POPOVER) {
      try {
        if (tourActive && !el.matches(':popover-open')) {
          el.showPopover();
        } else if (!tourActive && el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // Fallback seguro
      }
    }
    if (tourActive) {
      window.requestAnimationFrame(() => {
        tourNextBtnRef.current?.focus();
      });
    }
  }, [tourActive]);

  // Al cambiar de ruta, finalizar el recorrido anterior y actualizar la guía contextual automáticamente
  useEffect(() => {
    if (tourActive) {
      setTourActive(false);
      setHighlightRect(null);
    }
    setSelectedFaqId(null);
  }, [location.pathname]);

  // Escuchar evento global opcional (ej. botón compacto en header móvil)
  useEffect(() => {
    const handleToggle = () => {
      dismissWelcomeHint();
      setTourActive(false);
      setIsOpen((prev) => !prev);
    };
    window.addEventListener('assistant:toggle', handleToggle);
    return () => window.removeEventListener('assistant:toggle', handleToggle);
  }, [dismissWelcomeHint]);

  const openPanel = useCallback(() => {
    dismissWelcomeHint();
    setTourActive(false);
    setHighlightRect(null);
    setIsOpen(true);
    window.requestAnimationFrame(() => {
      closePanelBtnRef.current?.focus();
    });
  }, [dismissWelcomeHint]);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    window.requestAnimationFrame(() => {
      launcherRef.current?.focus();
    });
  }, []);

  const stopTour = useCallback((returnToPanel = false) => {
    setTourActive(false);
    setHighlightRect(null);
    setLiveAnnouncement('Recorrido guiado finalizado.');
    if (returnToPanel) {
      setIsOpen(true);
      window.requestAnimationFrame(() => closePanelBtnRef.current?.focus());
    } else {
      window.requestAnimationFrame(() => launcherRef.current?.focus());
    }
  }, []);

  const updateHighlightForStep = useCallback((step: TourStep | undefined, shouldScroll: boolean) => {
    if (!step) {
      setHighlightRect(null);
      return;
    }
    const target = findVisibleElement(step.selector);
    if (!target) {
      setHighlightRect(null);
      return;
    }
    if (shouldScroll) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }
    const measure = () => {
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setHighlightRect(null);
        return;
      }
      const pad = 6;
      setHighlightRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
    };
    measure();
    if (shouldScroll) {
      window.setTimeout(measure, 360);
    }
  }, []);

  const startGuidedTour = useCallback(() => {
    dismissWelcomeHint();
    const availableSteps = guide.tourSteps.filter((step) => Boolean(findVisibleElement(step.selector)));

    // Respaldo universal si la pantalla actual es muy compacta o está cargando
    const fallbackSteps: TourStep[] =
      availableSteps.length > 0
        ? availableSteps
        : [
            {
              id: 'fallback-main',
              selector: '.main-content h1, .main-content .card, .main-content',
              title: guide.title,
              description: guide.summary,
            },
          ].filter((s) => Boolean(findVisibleElement(s.selector)));

    if (fallbackSteps.length === 0) {
      setLiveAnnouncement('Esta pantalla no tiene elementos destacados disponibles en este momento.');
      return;
    }

    setIsOpen(false);
    setTourSteps(fallbackSteps);
    setTourIndex(0);
    setTourActive(true);
    setLiveAnnouncement(
      `Recorrido iniciado: paso 1 de ${fallbackSteps.length}, ${fallbackSteps[0].title}.`
    );
    window.requestAnimationFrame(() => {
      updateHighlightForStep(fallbackSteps[0], true);
      tourNextBtnRef.current?.focus();
    });
  }, [dismissWelcomeHint, guide, updateHighlightForStep]);

  // Recalcular posición del recuadro iluminado al cambiar paso, hacer scroll o redimensionar
  useEffect(() => {
    if (!tourActive) return;
    const currentStep = tourSteps[tourIndex];
    updateHighlightForStep(currentStep, true);

    const handleReposition = () => updateHighlightForStep(currentStep, false);
    const mainEl = document.querySelector('.main-content');
    window.addEventListener('resize', handleReposition, { passive: true });
    window.addEventListener('scroll', handleReposition, { passive: true });
    mainEl?.addEventListener('scroll', handleReposition, { passive: true });

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition);
      mainEl?.removeEventListener('scroll', handleReposition);
    };
  }, [tourActive, tourIndex, tourSteps, updateHighlightForStep]);

  // Tecla Escape para cerrar el recorrido o el panel sin afectar la pantalla
  useEffect(() => {
    if (!isOpen && !tourActive) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (tourActive) {
          e.preventDefault();
          stopTour(false);
        } else if (isOpen) {
          e.preventDefault();
          closePanel();
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, tourActive, closePanel, stopTour]);

  function handleNextTourStep() {
    if (tourIndex + 1 < tourSteps.length) {
      const next = tourIndex + 1;
      setTourIndex(next);
      setLiveAnnouncement(
        `Paso ${next + 1} de ${tourSteps.length}: ${tourSteps[next].title}.`
      );
    } else {
      stopTour(false);
    }
  }

  function handlePrevTourStep() {
    if (tourIndex > 0) {
      const prev = tourIndex - 1;
      setTourIndex(prev);
      setLiveAnnouncement(
        `Paso ${prev + 1} de ${tourSteps.length}: ${tourSteps[prev].title}.`
      );
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent, current: AssistantTab) {
    const order: AssistantTab[] = ['screen', 'faq', 'map'];
    const idx = order.indexOf(current);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(order[(idx + 1) % order.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(order[(idx - 1 + order.length) % order.length]);
    }
  }

  function openSpecificFaq(faqId: string) {
    setActiveTab('faq');
    setSearchQuery('');
    setSelectedFaqId(faqId);
  }

  function handleQuickNavigate(route: string) {
    navigate(route);
    setActiveTab('screen');
  }

  // Calcular posición segura de la tarjeta del recorrido para NUNCA tapar el elemento resaltado (WCAG 2.4.11)
  const tourCardStyle = useMemo<React.CSSProperties>(() => {
    if (typeof window === 'undefined' || !highlightRect) {
      return {
        bottom: 20,
        right: 20,
      };
    }
    const cardW = Math.min(350, window.innerWidth - 24);
    const estCardH = 215;
    const gap = 14;
    const spaceBelow = window.innerHeight - (highlightRect.top + highlightRect.height);
    const spaceAbove = highlightRect.top;

    let top: number;
    if (spaceBelow >= estCardH + gap) {
      top = highlightRect.top + highlightRect.height + gap;
    } else if (spaceAbove >= estCardH + gap) {
      top = Math.max(12, highlightRect.top - estCardH - gap);
    } else {
      // Si el objetivo ocupa mucha altura (ej. menú lateral o tabla grande), colocar al costado o esquina opuesta
      const spaceRight = window.innerWidth - (highlightRect.left + highlightRect.width);
      if (spaceRight >= cardW + gap) {
        return {
          top: Math.max(16, Math.min(highlightRect.top + 12, window.innerHeight - estCardH - 16)),
          left: highlightRect.left + highlightRect.width + gap,
          width: cardW,
        };
      }
      return {
        bottom: 16,
        right: 12,
        width: cardW,
      };
    }

    const idealLeft = Math.max(
      12,
      Math.min(highlightRect.left, window.innerWidth - cardW - 12)
    );
    return {
      top,
      left: idealLeft,
      width: cardW,
    };
  }, [highlightRect]);

  const currentTourStep = tourSteps[tourIndex];

  return (
    <>
      {/* Región viva centralizada para anuncios accesibles del asistente */}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Sugerencia de bienvenida discreta para usuarios nuevos (no bloquea ni roba el foco) */}
      {showWelcomeHint && !isOpen && !tourActive && (
        <div className="assistant-welcome-pill" role="status">
          <button
            type="button"
            className="assistant-welcome-action"
            onClick={openPanel}
          >
            <span className="assistant-eagle-badge is-sm" aria-hidden="true">
              <picture>
                <source srcSet="/imss_eagle_emblem.webp?v=2" type="image/webp" />
                <img src="/imss_eagle_emblem.png?v=2" alt="" width={18} height={18} />
              </picture>
            </span>
            <span>
              <strong>¿Nuevo aquí?</strong> Te guío en esta pantalla
            </span>
          </button>
          <button
            type="button"
            className="assistant-welcome-close"
            onClick={dismissWelcomeHint}
            aria-label="Cerrar sugerencia del asistente"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Botón flotante de acceso rápido al Asistente de Navegación */}
      {!tourActive && (
        <button
          ref={launcherRef}
          type="button"
          data-testid="assistant-launcher-btn"
          className={`assistant-fab ${isOpen ? 'is-open' : ''}`}
          onClick={() => (isOpen ? closePanel() : openPanel())}
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-label={isOpen ? 'Cerrar guía del asistente de navegación' : 'Asistente de navegación'}
        >
          {isOpen ? (
            <X size={19} aria-hidden="true" />
          ) : (
            <span className="assistant-eagle-badge" aria-hidden="true">
              <picture>
                <source srcSet="/imss_eagle_emblem.webp?v=2" type="image/webp" />
                <img src="/imss_eagle_emblem.png?v=2" alt="" width={24} height={24} />
              </picture>
            </span>
          )}
          <span className="assistant-fab-label">{isOpen ? 'Cerrar guía' : 'Asistente'}</span>
        </button>
      )}

      {/* Panel no-modal en top-layer (<dialog popover="manual">) para navegar mientras se lee */}
      <dialog
        ref={panelRef}
        id={panelId}
        {...(SUPPORTS_POPOVER ? ({ popover: 'manual' } as Record<string, string>) : {})}
        open={!SUPPORTS_POPOVER ? isOpen : undefined}
        aria-labelledby={panelTitleId}
        data-testid="assistant-panel"
        className={`assistant-panel ${isOpen ? 'is-open-fallback' : ''}`}
      >
        <div className="assistant-header">
          <div className="assistant-header-top">
            <div className="assistant-brand">
              <div className="assistant-brand-icon" aria-hidden="true">
                <picture>
                  <source srcSet="/imss_eagle_emblem.webp?v=2" type="image/webp" />
                  <img src="/imss_eagle_emblem.png?v=2" alt="" width={28} height={28} />
                </picture>
              </div>
              <div className="assistant-brand-text">
                <span className="assistant-eyebrow">Asistente de navegación</span>
                <h2 id={panelTitleId} className="assistant-title">
                  {guide.title}
                </h2>
              </div>
            </div>
            <button
              ref={closePanelBtnRef}
              type="button"
              className="assistant-close-btn"
              onClick={closePanel}
              aria-label="Cerrar asistente de navegación"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="assistant-subtitle">{guide.subtitle}</p>

          <div className="assistant-tabs" role="tablist" aria-label="Secciones del asistente">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'screen'}
              className={`assistant-tab ${activeTab === 'screen' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('screen')}
              onKeyDown={(e) => handleTabKeyDown(e, 'screen')}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>Esta pantalla</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'faq'}
              className={`assistant-tab ${activeTab === 'faq' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('faq')}
              onKeyDown={(e) => handleTabKeyDown(e, 'faq')}
            >
              <HelpCircle size={14} aria-hidden="true" />
              <span>¿Cómo hago...?</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'map'}
              className={`assistant-tab ${activeTab === 'map' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('map')}
              onKeyDown={(e) => handleTabKeyDown(e, 'map')}
            >
              <MapPin size={14} aria-hidden="true" />
              <span>Mapa rápido</span>
            </button>
          </div>
        </div>

        <div className="assistant-body">
          {/* TAB 1: GUÍA CONTEXTUAL DE LA PANTALLA ACTUAL */}
          {activeTab === 'screen' && (
            <div role="tabpanel" aria-label="Guía de la pantalla actual" className="assistant-tab-content">
              <div className="assistant-context-card">
                <span className="assistant-badge">{guide.badge}</span>
                <p className="assistant-summary">{guide.summary}</p>
                <button
                  type="button"
                  data-testid="assistant-start-tour-btn"
                  className="assistant-tour-cta"
                  onClick={startGuidedTour}
                >
                  <Play size={14} aria-hidden="true" />
                  <span>Recorrido guiado en esta pantalla</span>
                </button>
              </div>

              {isOffline && (
                <div className="assistant-offline-note" role="note">
                  <WifiOff size={15} aria-hidden="true" />
                  <span>
                    Estás en <strong>modo offline</strong>
                    {pendingCount > 0 ? ` (${pendingCount} pendiente${pendingCount === 1 ? '' : 's'})` : ''}.
                    Puedes seguir capturando sin perder datos; los PDFs se actualizarán al reconectar.
                  </span>
                </div>
              )}

              <div className="assistant-section">
                <h3 className="assistant-section-title">Qué puedes hacer aquí (paso a paso)</h3>
                <ol className="assistant-steps-list">
                  {guide.steps.map((step, idx) => (
                    <li key={idx} className="assistant-step-item">
                      <span className="assistant-step-num" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {guide.tips.length > 0 && (
                <div className="assistant-tips-box">
                  <div className="assistant-tips-header">
                    <Lightbulb size={15} aria-hidden="true" />
                    <span>Consejos rápidos</span>
                  </div>
                  <ul>
                    {guide.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {contextualFaqs.length > 0 && (
                <div className="assistant-section">
                  <h3 className="assistant-section-title">Dudas frecuentes en esta pantalla</h3>
                  <div className="assistant-quick-chips">
                    {contextualFaqs.map((faq) => (
                      <button
                        key={faq.id}
                        type="button"
                        className="assistant-chip-btn"
                        onClick={() => openSpecificFaq(faq.id)}
                      >
                        <span>{faq.question}</span>
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BUSCADOR DE PREGUNTAS Y ACCIONES DIRECTAS */}
          {activeTab === 'faq' && (
            <div role="tabpanel" aria-label="Preguntas frecuentes y ayuda" className="assistant-tab-content">
              <div className="assistant-search-wrap">
                <Search size={15} className="assistant-search-icon" aria-hidden="true" />
                <label htmlFor="assistant-faq-search" className="visually-hidden">
                  Buscar ayuda en el sistema
                </label>
                <input
                  id="assistant-faq-search"
                  type="search"
                  className="assistant-search-input"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedFaqId(null);
                  }}
                  placeholder="Ej. PDF, registrar, cama, offline, F.P.P..."
                />
              </div>

              {filteredFaqs.length === 0 ? (
                <div className="assistant-empty">
                  <p>No encontré coincidencias para «{searchQuery}».</p>
                  <button
                    type="button"
                    className="assistant-link-btn"
                    onClick={() => setSearchQuery('')}
                  >
                    Ver todas las guías disponibles
                  </button>
                </div>
              ) : (
                <div className="assistant-faq-list">
                  {filteredFaqs.map((faq) => {
                    const isExpanded = selectedFaqId === faq.id || filteredFaqs.length === 1;
                    return (
                      <details
                        key={faq.id}
                        className="assistant-faq-item"
                        open={isExpanded}
                        onToggle={(e) => {
                          if ((e.currentTarget as HTMLDetailsElement).open) {
                            setSelectedFaqId(faq.id);
                          } else if (selectedFaqId === faq.id) {
                            setSelectedFaqId(null);
                          }
                        }}
                      >
                        <summary className="assistant-faq-summary">{faq.question}</summary>
                        <div className="assistant-faq-answer">
                          <p>{faq.answer}</p>
                          {faq.steps && faq.steps.length > 0 && (
                            <ol className="assistant-faq-steps">
                              {faq.steps.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ol>
                          )}
                          {faq.actionLabel && faq.actionRoute && (
                            <button
                              type="button"
                              className="assistant-action-go"
                              onClick={() => handleQuickNavigate(faq.actionRoute!)}
                            >
                              <span>{faq.actionLabel}</span>
                              <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MAPA RÁPIDO DE NAVEGACIÓN POR ROL */}
          {activeTab === 'map' && (
            <div role="tabpanel" aria-label="Mapa rápido de navegación" className="assistant-tab-content">
              <p className="assistant-map-intro">
                Accesos directos habilitados para tu perfil. Toca cualquiera para ir inmediatamente:
              </p>
              {Object.entries(groupedNav).map(([category, items]) => (
                <div key={category} className="assistant-nav-group">
                  <h3 className="assistant-section-title">{category}</h3>
                  <ul className="assistant-nav-list">
                    {items.map((item) => {
                      const isCurrent =
                        item.route === '/'
                          ? location.pathname === '/'
                          : location.pathname === item.route ||
                            location.pathname.startsWith(`${item.route}/`);
                      return (
                        <li key={item.route}>
                          <button
                            type="button"
                            className={`assistant-nav-card ${isCurrent ? 'is-current' : ''}`}
                            onClick={() => handleQuickNavigate(item.route)}
                            aria-current={isCurrent ? 'page' : undefined}
                          >
                            <div className="assistant-nav-card-top">
                              <span className="assistant-nav-label">{item.label}</span>
                              {isCurrent ? (
                                <span className="assistant-here-pill">
                                  <CheckCircle2 size={12} aria-hidden="true" />
                                  Estás aquí
                                </span>
                              ) : (
                                <ChevronRight size={15} className="assistant-nav-arrow" aria-hidden="true" />
                              )}
                            </div>
                            <span className="assistant-nav-desc">{item.description}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="assistant-footer">
          <span>La guía cambia automáticamente al navegar por el hospital.</span>
        </div>
      </dialog>

      {/* Marco visual de resaltado (no bloquea clics sobre el elemento destacado) */}
      {tourActive && highlightRect && (
        <div
          className="assistant-spotlight-ring"
          aria-hidden="true"
          style={{
            top: highlightRect.top,
            left: highlightRect.left,
            width: highlightRect.width,
            height: highlightRect.height,
          }}
        />
      )}

      {/* Tarjeta interactiva del Recorrido Guiado (<dialog popover="manual">) */}
      <dialog
        ref={tourRef}
        id={tourId}
        {...(SUPPORTS_POPOVER ? ({ popover: 'manual' } as Record<string, string>) : {})}
        open={!SUPPORTS_POPOVER ? tourActive : undefined}
        aria-labelledby={tourTitleId}
        data-testid="assistant-tour-card"
        className={`assistant-tour-card ${tourActive ? 'is-open-fallback' : ''}`}
        style={tourCardStyle}
      >
        {currentTourStep && (
          <>
            <div className="assistant-tour-top">
              <span className="assistant-tour-counter">
                Paso {tourIndex + 1} de {tourSteps.length}
              </span>
              <button
                type="button"
                className="assistant-tour-close"
                onClick={() => stopTour(false)}
                aria-label="Salir del recorrido guiado"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <h2 id={tourTitleId} className="assistant-tour-title">
              {currentTourStep.title}
            </h2>
            <p className="assistant-tour-desc">{currentTourStep.description}</p>

            <div className="assistant-tour-dots" aria-hidden="true">
              {tourSteps.map((s, idx) => (
                <span
                  key={s.id}
                  className={`assistant-tour-dot ${idx === tourIndex ? 'is-active' : idx < tourIndex ? 'is-done' : ''}`}
                />
              ))}
            </div>

            <div className="assistant-tour-actions">
              <button
                type="button"
                className="assistant-tour-btn-ghost"
                onClick={tourIndex === 0 ? () => stopTour(true) : handlePrevTourStep}
              >
                {tourIndex === 0 ? (
                  'Volver a guía'
                ) : (
                  <>
                    <ChevronLeft size={14} aria-hidden="true" />
                    <span>Anterior</span>
                  </>
                )}
              </button>
              <button
                ref={tourNextBtnRef}
                type="button"
                className="assistant-tour-btn-primary"
                onClick={handleNextTourStep}
              >
                <span>{tourIndex + 1 === tourSteps.length ? 'Finalizar' : 'Siguiente'}</span>
                {tourIndex + 1 < tourSteps.length && <ChevronRight size={14} aria-hidden="true" />}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
