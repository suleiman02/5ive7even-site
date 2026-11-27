import {motion, AnimatePresence} from 'motion/react';
import {Clock, Flame, Sparkles, Tag} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap, vibrateWarning} from '../utils/haptics';

interface LimitedTimeOfferBannerProps {
  onAppliedOffer?: () => void;
}

export function LimitedTimeOfferBanner({
  onAppliedOffer,
}: LimitedTimeOfferBannerProps) {
  const {settings, appliedPromo, applyPromoCode, pushToast} = useStore();

  const enabled = settings.limited_offer_enabled !== false;
  const title =
    settings.limited_offer_title?.trim() ||
    'Limited Time Offer · ₦500 Off Any Combo';
  const subtitle =
    settings.limited_offer_subtitle?.trim() ||
    'Save ₦500 on 250 g, 400 g, or 650 g combos today.';
  const code = settings.limited_offer_code?.trim().toUpperCase() || '';
  const isApplied =
    Boolean(code) && appliedPromo?.code.toUpperCase() === code;

  const handleApplyOffer = () => {
    if (!code) {
      if (onAppliedOffer) onAppliedOffer();
      return;
    }
    const res = applyPromoCode(code);
    if (res.ok) {
      vibrateTap();
      pushToast(res.message, 'success');
      if (onAppliedOffer) onAppliedOffer();
    } else {
      vibrateWarning();
      pushToast(res.message, 'error');
    }
  };

  return (
    <AnimatePresence initial={false}>
      {enabled && (
        <motion.div
          key="limited-time-offer-banner"
          initial={{opacity: 0, y: -10}}
          animate={{opacity: 1, y: 0}}
          exit={{opacity: 0, y: -10}}
          transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
          className="relative overflow-hidden rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 dark:from-amber-500/20 dark:via-zinc-900 dark:to-orange-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0 shadow-sm">
              <Flame className="w-5 h-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                <Clock className="w-3 h-3" />
                <span>Limited Time Offer</span>
              </div>
              <h3 className="font-display text-sm sm:text-base font-bold text-zinc-950 dark:text-white leading-snug">
                {title}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {subtitle}
              </p>
            </div>
          </div>

          {code && (
            <button
              type="button"
              onClick={handleApplyOffer}
              disabled={isApplied}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                isApplied
                  ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 cursor-default'
                  : 'bg-amber-500 text-zinc-950 hover:bg-amber-400 active:scale-[0.98]'
              }`}
            >
              {isApplied ? (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Code {code} Applied</span>
                </>
              ) : (
                <>
                  <Tag className="w-3.5 h-3.5" />
                  <span>Apply {code}</span>
                </>
              )}
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
