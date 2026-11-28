import {useCallback, useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  MessageCircle,
  ShoppingBag,
  Sparkles,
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
  whatItDoes: string;
  howToUse: string;
  selector: string;
  fallbackSection: string;
  actionLabel: string;
  actionType: 'navigate' | 'open_cart' | 'whatsapp';
}

const TUTORIAL_FEATURES: TutorialFeature[] = [
  {
    id: 'cart',
    shortLabel: 'Add to Cart',
    title: 'How to Add to Cart',
    whatItDoes:
      'Menu cards let you customize a combo or grab chilled drinks for your bag.',
    howToUse:
      'Tap any combo card, pick your base (fries or sweet yam), select a signature dip, tick the allergy box, and tap "Add & Open Bag".',
    selector: '[data-tutorial="menu-cart"]',
    fallbackSection: 'menu',
    actionLabel: 'Go to Menu',
    actionType: 'navigate',
  },
  {
    id: 'discount',
    shortLabel: 'Add Discount',
    title: 'How to Add a Discount',
    whatItDoes:
      'Limited-time promo codes and 7-Order Loyalty rewards take money off your order.',
    howToUse:
      'Tap "Apply" on an active offer banner here, or open your Bag and enter your discount code into the "Discount code" box before checkout.',
    selector: '[data-tutorial="discount-promo"]',
    fallbackSection: 'menu',
    actionLabel: 'Open Bag & Discount',
    actionType: 'open_cart',
  },
  {
    id: 'track',
    shortLabel: 'Track Order',
    title: 'How to Track Your Order',
    whatItDoes:
      'Shows live kitchen stages (New, Confirmed, Cooking, Out for delivery) and prep countdown.',
    howToUse:
      'Go to Track (or Orders on mobile), search by your Order ID (#57-...) or phone number, or tap "Reorder" anytime.',
    selector: '[data-tutorial="track-order"]',
    fallbackSection: 'track',
    actionLabel: 'View Live Tracker',
    actionType: 'navigate',
  },
  {
    id: 'whatsapp',
    shortLabel: 'WhatsApp',
    title: 'How to Order on WhatsApp',
    whatItDoes:
      'Opens a pre-filled WhatsApp chat directly with the 5ive7even kitchen team.',
    howToUse:
      'Tap "WhatsApp Order" on the home screen (or the green WhatsApp icon while scrolling), or tap "Send Receipt on WhatsApp" after paying.',
    selector: '[data-tutorial="whatsapp-order"]',
    fallbackSection: 'home',
    actionLabel: 'Open WhatsApp Chat',
    actionType: 'whatsapp',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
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
  const [cardAtTop, setCardAtTop] = useState(false);

  const current = TUTORIAL_FEATURES[stepIdx];
  const Icon = getFeatureIcon(current.id);

  const measureTarget = useCallback(() => {
    const el = document.querySelector(current.selector);
    if (!el) {
      setRect(null);
      setCardAtTop(false);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setRect(null);
      setCardAtTop(false);
      return;
    }
    const pad = 8;
    const clampedTop = Math.max(8, r.top - pad);
    const clampedLeft = Math.max(8, r.left - pad);
    const maxW = Math.max(40, window.innerWidth - clampedLeft - 8);
    const maxH = Math.max(40, window.innerHeight - clampedTop - 8);
    setRect({
      top: clampedTop,
      left: clampedLeft,
      width: Math.min(r.width + pad * 2, maxW),
      height: Math.min(r.height + pad * 2, maxH),
    });
    // Keep the tutorial card opposite the highlighted element so it stays clearly visible
    setCardAtTop(r.top > window.innerHeight * 0.46);
  }, [current.selector]);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const el =
      document.querySelector(current.selector) ||
      document.getElementById(current.fallbackSection);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'center'});
    }

    measureTarget();
    const timers = [120, 280, 520, 760].map((ms) =>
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
  }, [open, stepIdx, current.selector, current.fallbackSection, measureTarget]);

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
            transition={{duration: 0.18}}
            onClick={onClose}
            className={`absolute inset-0 ${
              rect ? 'bg-transparent' : 'bg-black/65 backdrop-blur-[2px]'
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
              transition={{duration: 0.24, ease: [0.16, 1, 0.3, 1]}}
              className="fixed pointer-events-none rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(9,9,11,0.68),0_0_24px_rgba(245,158,11,0.45)]"
            />
          )}

          {/* Compact Spotlight Instruction Pop-Up Card */}
          <motion.div
            initial={{opacity: 0, y: 14, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 12, scale: 0.98}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className={`fixed z-10 left-3 right-3 sm:left-auto sm:right-6 sm:w-[420px] max-h-[82dvh] overflow-y-auto rounded-2xl bg-[#FAF9F7] dark:bg-[#141418] border border-zinc-900/15 dark:border-white/15 shadow-2xl p-4 sm:p-5 space-y-3.5 ${
              cardAtTop ? 'top-4 sm:top-20' : 'bottom-4 sm:bottom-6'
            }`}
          >
            {/* Header + Dismiss */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    <Sparkles className="w-3 h-3" />
                    <span>
                      Feature {stepIdx + 1} of {TUTORIAL_FEATURES.length}
                    </span>
                  </p>
                  <h2
                    id="tutorial-popup-title"
                    className="font-display text-base font-bold text-zinc-950 dark:text-white truncate"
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
                className="min-w-[34px] min-h-[34px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Interactive Feature Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
              {TUTORIAL_FEATURES.map((feat, idx) => {
                const active = idx === stepIdx;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      setStepIdx(idx);
                    }}
                    className={`min-h-[30px] px-1.5 rounded-lg text-[11px] font-semibold truncate transition-colors ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                    }`}
                  >
                    {feat.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Clear "What it does" + "How to use" */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#1B1B20] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2 text-xs leading-relaxed">
              <p className="text-zinc-950 dark:text-zinc-100">
                <strong className="text-amber-600 dark:text-amber-400">
                  What it does:{' '}
                </strong>
                {current.whatItDoes}
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-950 dark:text-white">
                  How to use it:{' '}
                </strong>
                {current.howToUse}
              </p>
            </div>

            {/* Try Button + Back / Next Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{current.actionLabel}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleTryFeature}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-zinc-900/15 dark:border-white/15 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-amber-500 transition-colors"
                >
                  <span>{current.actionLabel}</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 ml-auto">
                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      setStepIdx((i) => Math.max(0, i - 1));
                    }}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-900/5 dark:hover:bg-white/5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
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
                    className="inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 min-h-[38px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    <span>Done</span>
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
