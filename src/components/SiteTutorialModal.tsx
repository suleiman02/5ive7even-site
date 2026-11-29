import {useCallback, useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  MessageCircle,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap} from '../utils/haptics';
import {buildWhatsAppQuickOrderUrl} from '../utils/whatsapp';

interface SiteTutorialModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (sectionId: string) => void;
  onOpenCart: () => void;
}

interface TutorialFeature {
  id: 'cart' | 'discount' | 'track' | 'whatsapp';
  shortLabel: string;
  title: string;
  hint: string;
  selector: string;
  fallbackSelector?: string;
  fallbackSection: string;
  actionLabel: string;
  actionType: 'navigate' | 'open_cart' | 'whatsapp';
}

const TUTORIAL_FEATURES: TutorialFeature[] = [
  {
    id: 'cart',
    shortLabel: 'Add to Cart',
    title: 'Add Combos to Bag',
    hint: 'Tap Order on any dish to pick fries or yam, dip & drink.',
    selector: '[data-tutorial="menu-cart"]',
    fallbackSection: 'menu',
    actionLabel: 'Open Menu',
    actionType: 'navigate',
  },
  {
    id: 'discount',
    shortLabel: 'Discounts',
    title: 'Apply Offers & Codes',
    hint: 'Tap Apply here or enter a promo code inside your Bag.',
    selector: '[data-tutorial="discount-promo"]',
    fallbackSelector: '[data-tutorial="header-bag"]',
    fallbackSection: 'menu',
    actionLabel: 'Open Bag',
    actionType: 'open_cart',
  },
  {
    id: 'track',
    shortLabel: 'Track',
    title: 'Track Live Orders',
    hint: 'Enter your Order ID (#57-...) or phone to watch prep stages.',
    selector: '[data-tutorial="track-order"]',
    fallbackSection: 'track',
    actionLabel: 'Go to Track',
    actionType: 'navigate',
  },
  {
    id: 'whatsapp',
    shortLabel: 'WhatsApp',
    title: 'Confirm on WhatsApp',
    hint: 'Pay via Paystack first, or tap here to chat directly anytime.',
    selector: '[data-tutorial="whatsapp-order"]',
    fallbackSection: 'home',
    actionLabel: 'Chat Now',
    actionType: 'whatsapp',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface FloatingPosition {
  top: number;
  left: number;
  width: number;
  arrowSide: 'top' | 'bottom' | 'none';
  arrowLeft: number;
}

function getFeatureIcon(id: TutorialFeature['id']) {
  switch (id) {
    case 'cart':
      return ShoppingBag;
    case 'discount':
      return Tag;
    case 'track':
      return Compass;
    case 'whatsapp':
      return MessageCircle;
  }
}

export function SiteTutorialModal({
  open,
  onClose,
  onNavigate,
  onOpenCart,
}: SiteTutorialModalProps) {
  const {settings} = useStore();
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [floatPos, setFloatPos] = useState<FloatingPosition>(() => ({
    top: 80,
    left: 16,
    width: 272,
    arrowSide: 'none',
    arrowLeft: 136,
  }));
  const cardRef = useRef<HTMLDivElement | null>(null);

  const current = TUTORIAL_FEATURES[stepIdx];
  const Icon = getFeatureIcon(current.id);

  const findActiveElement = useCallback((): Element | null => {
    const primary = document.querySelector(current.selector);
    if (primary) {
      const r = primary.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return primary;
    }
    if (current.fallbackSelector) {
      const fallback = document.querySelector(current.fallbackSelector);
      if (fallback) {
        const r = fallback.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return fallback;
      }
    }
    return null;
  }, [current.selector, current.fallbackSelector]);

  const measureTarget = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(280, vw - 24);
    const measuredH = cardRef.current?.offsetHeight || 168;
    const cardH = Math.min(measuredH, vh - 24);

    const el = findActiveElement();
    if (!el) {
      setRect(null);
      setFloatPos({
        top: Math.max(16, Math.round((vh - cardH) / 2)),
        left: Math.max(12, Math.round((vw - cardW) / 2)),
        width: cardW,
        arrowSide: 'none',
        arrowLeft: Math.round(cardW / 2),
      });
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = 6;
    const clampedTop = Math.max(8, r.top - pad);
    const clampedLeft = Math.max(8, r.left - pad);
    const maxW = Math.max(36, vw - clampedLeft - 8);
    const maxH = Math.max(36, vh - clampedTop - 8);
    const spot: SpotlightRect = {
      top: clampedTop,
      left: clampedLeft,
      width: Math.min(r.width + pad * 2, maxW),
      height: Math.min(r.height + pad * 2, maxH),
    };
    setRect(spot);

    const targetCenterX = spot.left + spot.width / 2;
    const desiredLeft = Math.round(targetCenterX - cardW / 2);
    const clampedCardLeft = Math.max(12, Math.min(vw - cardW - 12, desiredLeft));
    const arrowLeft = Math.max(
      20,
      Math.min(cardW - 20, Math.round(targetCenterX - clampedCardLeft))
    );

    const gap = 12;
    const roomBelow = vh - (spot.top + spot.height) - gap;
    const roomAbove = spot.top - gap;

    let top = 16;
    let arrowSide: FloatingPosition['arrowSide'] = 'none';

    if (roomBelow >= cardH) {
      top = Math.round(spot.top + spot.height + gap);
      arrowSide = 'top';
    } else if (roomAbove >= cardH) {
      top = Math.round(spot.top - cardH - gap);
      arrowSide = 'bottom';
    } else if (spot.top > vh * 0.45) {
      top = Math.max(12, Math.round(spot.top - cardH - 8));
      arrowSide = 'bottom';
    } else {
      top = Math.min(vh - cardH - 12, Math.round(spot.top + spot.height + 8));
      arrowSide = 'top';
    }

    top = Math.max(12, Math.min(vh - cardH - 12, top));

    setFloatPos({
      top,
      left: clampedCardLeft,
      width: cardW,
      arrowSide,
      arrowLeft,
    });
  }, [findActiveElement]);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const el = findActiveElement() || document.getElementById(current.fallbackSection);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'center'});
    }

    measureTarget();
    const timers = [80, 220, 420, 650].map((ms) =>
      window.setTimeout(measureTarget, ms)
    );

    const onUpdate = () => measureTarget();
    window.addEventListener('scroll', onUpdate, {passive: true});
    window.addEventListener('resize', onUpdate);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('scroll', onUpdate);
      window.removeEventListener('resize', onUpdate);
    };
  }, [open, stepIdx, current.fallbackSection, findActiveElement, measureTarget]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && stepIdx < TUTORIAL_FEATURES.length - 1) {
        setStepIdx((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, onClose]);

  const handleTryFeature = () => {
    vibrateTap();
    onClose();
    if (current.actionType === 'open_cart') {
      onOpenCart();
    } else if (current.actionType === 'navigate') {
      onNavigate(current.fallbackSection);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tutorial-popup-title"
        >
          {/* Click-outside backdrop */}
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={onClose}
            className={`absolute inset-0 ${
              rect ? 'bg-transparent' : 'bg-black/60 backdrop-blur-[2px]'
            }`}
          />

          {/* Live Feature Spotlight Highlight */}
          {rect && (
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
              transition={{type: 'spring', stiffness: 320, damping: 30}}
              className="fixed pointer-events-none rounded-xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(9,9,11,0.62),0_0_20px_rgba(245,158,11,0.5)]"
            />
          )}

          {/* Mini Floaty Moving Coachmark */}
          <motion.div
            ref={cardRef}
            initial={{
              opacity: 0,
              scale: 0.94,
              top: floatPos.top,
              left: floatPos.left,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              top: floatPos.top,
              left: floatPos.left,
            }}
            exit={{opacity: 0, scale: 0.94}}
            transition={{type: 'spring', stiffness: 320, damping: 28}}
            style={{width: floatPos.width}}
            className="fixed z-10 rounded-2xl bg-[#FAF9F7]/95 dark:bg-[#141418]/95 backdrop-blur-md border border-amber-500/40 shadow-[0_18px_40px_rgba(0,0,0,0.38)] p-3.5 space-y-2.5"
          >
            {floatPos.arrowSide === 'top' && (
              <span
                aria-hidden="true"
                style={{left: floatPos.arrowLeft - 6}}
                className="absolute -top-1.5 w-3 h-3 rotate-45 bg-[#FAF9F7] dark:bg-[#141418] border-l border-t border-amber-500/40"
              />
            )}
            {floatPos.arrowSide === 'bottom' && (
              <span
                aria-hidden="true"
                style={{left: floatPos.arrowLeft - 6}}
                className="absolute -bottom-1.5 w-3 h-3 rotate-45 bg-[#FAF9F7] dark:bg-[#141418] border-r border-b border-amber-500/40"
              />
            )}

            {/* Compact Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {stepIdx + 1}/{TUTORIAL_FEATURES.length} · {current.shortLabel}
                  </p>
                  <h2
                    id="tutorial-popup-title"
                    className="font-display text-sm font-bold text-zinc-950 dark:text-white truncate leading-tight"
                  >
                    {current.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  vibrateTap();
                  onClose();
                }}
                aria-label="Close tutorial"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Single-sentence Crisp Hint */}
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-snug">
              {current.hint}
            </p>

            {/* Footer Controls */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {/* Clickable Progress Dots */}
              <div className="flex items-center gap-1.5" aria-label="Tutorial steps">
                {TUTORIAL_FEATURES.map((feat, idx) => (
                  <button
                    key={feat.id}
                    type="button"
                    aria-label={`Step ${idx + 1}: ${feat.shortLabel}`}
                    onClick={() => {
                      vibrateTap();
                      setStepIdx(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === stepIdx
                        ? 'w-4 bg-amber-500'
                        : 'w-1.5 bg-zinc-300 dark:bg-zinc-700 hover:bg-amber-400'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {current.actionType === 'whatsapp' ? (
                  <a
                    href={buildWhatsAppQuickOrderUrl(
                      settings.whatsapp,
                      settings.business_name
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      vibrateTap();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-500 text-zinc-950 text-[11px] font-semibold hover:bg-emerald-400 transition-colors"
                  >
                    <span>{current.actionLabel}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleTryFeature}
                    className="h-7 px-2 rounded-lg text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                  >
                    {current.actionLabel}
                  </button>
                )}

                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      setStepIdx((i) => Math.max(0, i - 1));
                    }}
                    aria-label="Previous tip"
                    className="w-7 h-7 rounded-lg border border-zinc-900/10 dark:border-white/15 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/5 dark:hover:bg-white/5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                )}

                {stepIdx < TUTORIAL_FEATURES.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      setStepIdx((i) =>
                        Math.min(TUTORIAL_FEATURES.length - 1, i + 1)
                      );
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-bold hover:bg-amber-400 transition-colors"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      onClose();
                    }}
                    className="h-7 px-3 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-bold hover:bg-amber-400 transition-colors"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
