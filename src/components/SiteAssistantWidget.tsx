import {FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  CreditCard,
  HelpCircle,
  MessageCircle,
  Send,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap, vibrateWarning} from '../utils/haptics';
import {buildWhatsAppQuickOrderUrl} from '../utils/whatsapp';

interface ChatAction {
  label: string;
  type: 'navigate' | 'open_cart' | 'open_tutorial' | 'whatsapp';
  target: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  actions?: ChatAction[];
}

interface SiteAssistantWidgetProps {
  collapsed?: boolean;
  onNavigate: (sectionId: string) => void;
  onOpenCart: () => void;
}

interface TutorialStep {
  id: number;
  title: string;
  summary: string;
  ctaLabel: string;
  ctaType: 'navigate' | 'open_cart';
  ctaTarget: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    title: '1. Confirm Location & Pick Food',
    summary:
      'Confirm your Abuja delivery area, pick a combo & dip, and add a drink (or extra drinks).',
    ctaLabel: 'Go to Menu',
    ctaType: 'navigate',
    ctaTarget: 'menu',
  },
  {
    id: 2,
    title: '2. Pay Safely on Site',
    summary:
      'Enter your name, phone, and allergy notes in your bag, then pay right here on the site.',
    ctaLabel: 'Open Your Bag',
    ctaType: 'open_cart',
    ctaTarget: '',
  },
  {
    id: 3,
    title: '3. Track Kitchen Progress',
    summary:
      'See if your order is received, processing, or cooking on site — or message WhatsApp anytime.',
    ctaLabel: 'Track Order',
    ctaType: 'navigate',
    ctaTarget: 'track',
  },
];

const QUICK_PROMPTS = [
  'How do I order?',
  'Delivery fee & time?',
  'Payment or error help',
];

export function SiteAssistantWidget({
  collapsed = false,
  onNavigate,
  onOpenCart,
}: SiteAssistantWidgetProps) {
  const {menu, deliveryZones, settings, cart} = useStore();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'chat' | 'guide'>('chat');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialGreeting: ChatMessage = useMemo(
    () => ({
      id: 'welcome',
      role: 'model',
      text: `Hi! Tap a quick question below or open our 3-Step Guide.`,
    }),
    []
  );

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && tab === 'chat') {
      listEndRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [messages, loading, open, tab]);

  const cartHasDrink = useMemo(
    () =>
      cart.some(
        (c) =>
          Boolean(c.pairedDrink) ||
          c.category === 'Drinks' ||
          menu.find((m) => m.id === c.menuId)?.category === 'Drinks'
      ),
    [cart, menu]
  );

  const runAction = (action: ChatAction) => {
    vibrateTap();
    if (action.type === 'open_tutorial') {
      setTab('guide');
      return;
    }
    if (action.type === 'open_cart') {
      setOpen(false);
      onOpenCart();
      return;
    }
    if (action.type === 'navigate' && action.target) {
      setOpen(false);
      onNavigate(action.target);
    }
  };

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    vibrateTap();
    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: clean,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .slice(-6)
            .map((m) => ({role: m.role, text: m.text})),
          storeContext: {
            businessName: settings.business_name,
            serviceAreas: settings.service_areas,
            openingHours: settings.opening_hours,
            ordersOpen: settings.orders_open,
            deliveryOn: settings.delivery_on,
            maxRadiusKm: settings.max_radius_km,
            discountsEnabled: settings.discounts_enabled,
            loyaltyEnabled: settings.loyalty_enabled,
            kitchenLoadStatus: settings.kitchen_load_status,
            kitchenPrepMinutes: settings.kitchen_prep_minutes,
            hasPaystackLink: Boolean(settings.paystack_link?.trim()),
            cartCount: cart.reduce((s, c) => s + c.qty, 0),
            cartHasDrink,
            menu: menu.map((m) => ({
              name: m.name,
              category: m.category,
              price: m.price,
              available: m.available,
            })),
            zones: deliveryZones,
          },
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        actions?: ChatAction[];
        error?: string;
      };

      if (!res.ok) {
        vibrateWarning();
        setErrorMsg(data.error || 'Could not reach assistant. Try the 3-Step Guide.');
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply || 'How can I help with your order?',
          actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : [],
        },
      ]);
    } catch {
      vibrateWarning();
      setErrorMsg('Connection issue. Check the 3-Step Guide or message WhatsApp.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {/* Compact Help & Guide Launcher */}
      <button
        type="button"
        onClick={() => {
          vibrateTap();
          setOpen((v) => !v);
        }}
        title={open ? 'Close help' : 'Help & Guide'}
        aria-label={open ? 'Close help' : 'Open Help and Guide'}
        className={`fixed bottom-16 md:bottom-6 right-4 z-40 inline-flex items-center justify-center rounded-full bg-zinc-950 dark:bg-amber-500 text-white dark:text-zinc-950 border border-white/15 dark:border-amber-400/50 font-semibold text-xs shadow-[0_10px_24px_rgba(0,0,0,0.28)] hover:scale-[1.03] active:scale-[0.97] transition-all duration-200 ${
          collapsed && !open ? 'w-11 h-11 px-0' : 'min-h-[42px] px-3.5 gap-1.5'
        }`}
      >
        {open ? (
          <>
            <X className="w-4 h-4 shrink-0" />
            <span>Close</span>
          </>
        ) : (
          <>
            <HelpCircle className="w-4 h-4 shrink-0 text-amber-400 dark:text-zinc-950" />
            {!collapsed && <span className="whitespace-nowrap">Help</span>}
          </>
        )}
      </button>

      {/* Simple & Compact Assistant Drawer */}
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{opacity: 0, y: 16, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 12, scale: 0.97}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            aria-label="Quick Help and Guide"
            className="fixed bottom-32 md:bottom-20 right-4 z-50 w-[calc(100%-2rem)] max-w-sm h-[min(64vh,440px)] rounded-2xl bg-[#FAF9F7] dark:bg-[#131317] border border-zinc-900/15 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Compact Header + Tabs */}
            <div className="px-3.5 py-2.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18181D] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                    <HelpCircle className="w-4 h-4" />
                  </span>
                  <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white truncate">
                    {settings.business_name} Help
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close help"
                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setTab('chat')}
                  className={`min-h-[32px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    tab === 'chat'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>Quick Help</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('guide')}
                  className={`min-h-[32px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    tab === 'guide'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                  <span>3-Step Guide</span>
                </button>
              </div>
            </div>

            {tab === 'chat' ? (
              <>
                {/* 3 Simple Quick-Jump Links */}
                <div className="px-3 py-1.5 border-b border-zinc-900/[0.06] dark:border-white/[0.06] bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center gap-1.5">
                  {[
                    {label: 'Menu', type: 'navigate' as const, target: 'menu'},
                    {label: 'Bag', type: 'open_cart' as const, target: ''},
                    {label: 'Track', type: 'navigate' as const, target: 'track'},
                  ].map((nav) => (
                    <button
                      key={nav.label}
                      type="button"
                      onClick={() => runAction(nav)}
                      className="flex-1 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-900/10 dark:border-white/10 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500 transition-colors"
                    >
                      {nav.label}
                    </button>
                  ))}
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      } space-y-1.5`}
                    >
                      <div
                        className={`max-w-[88%] px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                          msg.role === 'user'
                            ? 'bg-amber-500 text-zinc-950 font-medium rounded-br-sm'
                            : 'bg-white dark:bg-[#1C1C22] text-zinc-800 dark:text-zinc-100 border border-zinc-900/[0.08] dark:border-white/[0.08] rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {msg.role === 'model' && msg.actions && msg.actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.actions.map((act, idx) => (
                            <button
                              key={`${msg.id}-act-${idx}`}
                              type="button"
                              onClick={() => runAction(act)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                            >
                              <span>{act.label}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {loading && (
                    <div className="inline-block px-3 py-2 rounded-2xl rounded-bl-sm bg-white dark:bg-[#1C1C22] border border-zinc-900/[0.08] dark:border-white/[0.08] text-xs text-zinc-500 dark:text-zinc-400">
                      Checking...
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-[11px] text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                      <span>{errorMsg}</span>
                      <button
                        type="button"
                        onClick={() => setTab('guide')}
                        className="font-semibold underline shrink-0"
                      >
                        Guide
                      </button>
                    </div>
                  )}

                  {/* 3 Simple Quick Questions */}
                  {messages.length <= 2 && !loading && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void sendMessage(q)}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-zinc-900/10 dark:border-white/10 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-amber-500 transition-colors"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}

                  <div ref={listEndRef} />
                </div>

                {/* Simple Input */}
                <form
                  onSubmit={handleSubmit}
                  className="p-2.5 border-t border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18181D] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask a quick question..."
                    aria-label="Ask a quick question"
                    maxLength={500}
                    className="flex-1 min-h-[40px] px-3 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Send question"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center hover:bg-amber-400 disabled:opacity-45 transition-colors shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              /* Ultra-Simple 3-Step Guide */
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {TUTORIAL_STEPS.map((step) => (
                  <div
                    key={step.id}
                    className="p-3 rounded-xl bg-white dark:bg-[#1C1C22] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        {step.id === 1 && <UtensilsCrossed className="w-3.5 h-3.5" />}
                        {step.id === 2 && <CreditCard className="w-3.5 h-3.5" />}
                        {step.id === 3 && <Compass className="w-3.5 h-3.5" />}
                      </span>
                      <h3 className="font-display text-xs font-bold text-zinc-950 dark:text-white">
                        {step.title}
                      </h3>
                    </div>
                    <p className="text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {step.summary}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        runAction({
                          label: step.ctaLabel,
                          type: step.ctaType,
                          target: step.ctaTarget,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      {step.ctaType === 'open_cart' ? (
                        <ShoppingBag className="w-3 h-3" />
                      ) : (
                        <ArrowRight className="w-3 h-3" />
                      )}
                      <span>{step.ctaLabel}</span>
                    </button>
                  </div>
                ))}

                <a
                  href={buildWhatsAppQuickOrderUrl(settings.whatsapp, settings.business_name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-emerald-500 hover:text-zinc-950 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Prefer WhatsApp? Message Kitchen</span>
                </a>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
