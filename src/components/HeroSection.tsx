import {useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap} from '../utils/haptics';
import {buildWhatsAppQuickOrderUrl} from '../utils/whatsapp';
import {resolveAssetUrl} from '../utils/assets';
import {BrandLogo} from './BrandLogo';

interface HeroSectionProps {
  onOrderClick: () => void;
  onZonesClick: () => void;
  onOpenTutorial?: () => void;
}

const SHOWCASE_SLIDES = [
  {
    src: '/assets/images/platter_combo.jpg',
    title: 'Large Combo · 650 g',
    detail: 'Fries and yam together (650 g) with house dip',
  },
  {
    src: '/assets/images/yam_combo.jpg',
    title: 'Medium Combo · 400 g',
    detail: 'Fried yam with the sweet touch (400 g)',
  },
  {
    src: '/assets/images/fries_combo.jpg',
    title: 'Small Combo · 250 g',
    detail: 'Crispy golden fries (250 g) cooked hot to order',
  },
];

export function HeroSection({
  onOrderClick,
  onZonesClick,
  onOpenTutorial,
}: HeroSectionProps) {
  const {settings} = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [imgFailed, setImgFailed] = useState<Record<number, boolean>>({});

  const activeSlide = SHOWCASE_SLIDES[slideIdx];

  const handleStep = (delta: number) => {
    setSlideIdx((prev) => (prev + delta + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
  };

  return (
    <section
      id="home"
      className="border-b border-zinc-900/[0.08] dark:border-white/[0.08] pt-5 pb-8 md:pt-12 md:pb-14"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          {/* Left Column: Brand Message & Focal CTA */}
          <motion.div
            initial={{opacity: 0, y: 12}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.24, ease: [0.16, 1, 0.3, 1]}}
            className="lg:col-span-6 flex flex-col justify-between gap-6 py-1"
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                <span>{settings.service_areas}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{settings.target_delivery_minutes} min delivery</span>
                {settings.kitchen_queue_enabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href="#track"
                      className="text-amber-600 dark:text-amber-400 hover:underline tabular-nums"
                    >
                      Kitchen: {settings.kitchen_load_status} (~{settings.kitchen_prep_minutes}m prep)
                    </a>
                  </>
                )}
                {!settings.orders_open && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-red-500 font-semibold">Orders Paused</span>
                  </>
                )}
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.06] text-zinc-950 dark:text-white [text-wrap:balance] max-w-xl">
                {settings.tagline}
              </h1>

              <p className="text-sm sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-lg">
                Golden crispy fries, sweet fried yam, and 7even Cream, Red &amp; Fire — cooked hot on every order.
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    vibrateTap();
                    onOrderClick();
                  }}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 bg-amber-500 text-zinc-950 hover:bg-amber-400 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
                >
                  <span>Build Your Combo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <a
                  data-tutorial="whatsapp-order"
                  href={buildWhatsAppQuickOrderUrl(settings.whatsapp, settings.business_name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => vibrateTap()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-emerald-500"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>WhatsApp Order</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    vibrateTap();
                    onZonesClick();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border border-zinc-900/15 dark:border-white/15 text-zinc-900 dark:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Delivery Zone</span>
                </button>
              </div>

              <div className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>{settings.opening_hours}</span>
                {onOpenTutorial && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        vibrateTap();
                        onOpenTutorial();
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Quick Feature Tutorial</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>

          {/* Right Column: Interactive Swipeable Media Frame */}
          <div className="lg:col-span-6 flex">
            <motion.div
              className="relative w-full min-h-[240px] sm:min-h-[340px] lg:min-h-[390px] lg:h-full rounded-2xl overflow-hidden border border-zinc-900/10 dark:border-white/10 bg-zinc-900 touch-pan-y select-none"
              drag="x"
              dragConstraints={{left: 0, right: 0}}
              dragElastic={0.12}
              onDragEnd={(_, info) => {
                if (info.offset.x < -45) handleStep(1);
                if (info.offset.x > 45) handleStep(-1);
              }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={slideIdx}
                  initial={{opacity: 0, scale: 1.02}}
                  animate={{opacity: 1, scale: 1}}
                  exit={{opacity: 0}}
                  transition={{duration: 0.25, ease: [0.16, 1, 0.3, 1]}}
                  className="absolute inset-0"
                >
                  {!imgFailed[slideIdx] ? (
                    <img
                      src={resolveAssetUrl(activeSlide.src)}
                      alt={activeSlide.title}
                      fetchPriority={slideIdx === 0 ? 'high' : 'auto'}
                      decoding="async"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgFailed((prev) => ({...prev, [slideIdx]: true}))
                      }
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-amber-950/30 p-8 text-center">
                      <BrandLogo
                        className="w-20 h-20 rounded-2xl p-2 mb-3"
                        alt="5ive7even emblem"
                      />
                      <p className="font-display text-lg font-semibold text-white">
                        {activeSlide.title}
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Measured scrim for WCAG AA caption legibility */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none"
              />

              <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-amber-400">
                    {activeSlide.title}
                  </p>
                  <p className="text-sm sm:text-base font-medium text-white mt-0.5">
                    {activeSlide.detail}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="Previous dish preview"
                    className="min-w-[40px] min-h-[40px] rounded-lg bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="Next dish preview"
                    className="min-w-[40px] min-h-[40px] rounded-lg bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* 4-Column Fulfillment Strip with Crisp Functional Icons */}
        <div className="mt-7 pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08] grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Cooked on Order</span>
            </p>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400">
              Every fries and yam batch leaves hot.
            </p>
          </div>
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{settings.target_delivery_minutes} Min Target</span>
            </p>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400">
              Zone pricing up to {settings.max_radius_km} km.
            </p>
          </div>
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Utensils className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Three House Dips</span>
            </p>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400">
              7even Cream, Red &amp; Fire.
            </p>
          </div>
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Safe Payment</span>
            </p>
            <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-400">
              Pay on site &amp; track live status.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
