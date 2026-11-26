import {FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  CupSoda,
  MapPin,
  MessageCircle,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap, vibrateWarning} from '../utils/haptics';
import {buildWhatsAppQuickOrderUrl, triggerWhatsAppLink} from '../utils/whatsapp';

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
  badge: string;
  summary: string;
  tips: string[];
  ctaLabel: string;
  ctaType: 'navigate' | 'open_cart';
  ctaTarget: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    title: 'Pick Your Combo, Base & Dip',
    badge: 'Step 1 of 5',
    summary:
      'Choose Small, Medium, or Large Combo from the Menu. Pick crispy Fries, Sweet Yam, or Fries & Yam Mix (available on Medium and Large), then choose your dip.',
    tips: [
      'Small Combo includes Fries or Sweet Yam.',
      'Medium & Large Combos unlock the Fries & Yam Mix option.',
      'Declare any allergies or spice levels right inside the customizer.',
    ],
    ctaLabel: 'Browse Menu Combos',
    ctaType: 'navigate',
    ctaTarget: 'menu',
  },
  {
    id: 2,
    title: 'Pair Your Required Drink',
    badge: 'Step 2 of 5',
    summary:
      'Every order includes 1 drink (Small Fanta, Small Coke, Small Sprite, or Bottled Water). Your paired drink stays attached to your food as one single unified order in Your Bag.',
    tips: [
      'Pick your drink directly inside the Combo sheet or inside Your Bag.',
      'You can swap your paired drink anytime before checkout.',
    ],
    ctaLabel: 'Open Your Bag',
    ctaType: 'open_cart',
    ctaTarget: '',
  },
  {
    id: 3,
    title: 'Pin Your Abuja Drop-Off Zone',
    badge: 'Step 3 of 5',
    summary:
      'Head to Delivery Zones to search your street, tap Use My Location, or drag the map pin across Kubwa, Gwarinpa, Dakwa, and nearby areas within 12 km.',
    tips: [
      'Your exact delivery fee (Zone 1 to Zone 4) updates automatically.',
      'If GPS is blocked on your browser, type your estate name in the address search bar.',
    ],
    ctaLabel: 'Check Delivery Map',
    ctaType: 'navigate',
    ctaTarget: 'zones',
  },
  {
    id: 4,
    title: 'Allergy Check, Paystack Payment & WhatsApp Receipt',
    badge: 'Step 4 of 5',
    summary:
      'In Checkout, enter your contact details, tick the required Health & Allergy confirmation box, and tap Confirm Order & Go to Payment to proceed to Paystack.',
    tips: [
      'After completing payment on Paystack, save or paste your transaction reference.',
      'Tap Send Receipt on WhatsApp to dispatch your Order #57-XXXX and receipt screenshot.',
    ],
    ctaLabel: 'Review Bag & Checkout',
    ctaType: 'open_cart',
    ctaTarget: '',
  },
  {
    id: 5,
    title: 'Track Live Kitchen Queue & 7-Order Loyalty',
    badge: 'Step 5 of 5',
    summary:
      'Monitor your order status and live kitchen prep times in the Track section. Use Quick Reorder for past favorites and collect 1 loyalty stamp per delivered order.',
    tips: [
      '7 delivered stamps or 500 points unlock a ₦1,000 loyalty reward.',
      'Have an email discount code? Enter it in the discount bar inside Your Bag.',
    ],
    ctaLabel: 'Go to Order Tracker',
    ctaType: 'navigate',
    ctaTarget: 'track',
  },
];

const QUICK_PROMPTS = [
  'How do I place an order?',
  'Why can’t I continue checkout?',
  'Delivery zones & fees',
  'How does Paystack & WhatsApp receipt work?',
  'How do 7-Order Loyalty stamps work?',
];

export function SiteAssistantWidget({
  collapsed = false,
  onNavigate,
  onOpenCart,
}: SiteAssistantWidgetProps) {
  const {menu, deliveryZones, settings, cart} = useStore();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'chat' | 'tutorial'>('chat');
  const [tutorialIndex, setTutorialIndex] = useState(0);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialGreeting: ChatMessage = useMemo(
    () => ({
      id: 'welcome',
      role: 'model',
      text: `Hi! I'm your ${settings.business_name} guide. Ask me anything about combos, drinks, delivery fees, error messages, or jump straight to any section below.`,
      actions: [
        {label: 'Start Site Tutorial', type: 'open_tutorial', target: ''},
        {label: 'Browse Menu', type: 'navigate', target: 'menu'},
        {label: 'Open Bag', type: 'open_cart', target: ''},
      ],
    }),
    [settings.business_name]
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
      setTab('tutorial');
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
      return;
    }
    if (action.type === 'whatsapp') {
      const url = buildWhatsAppQuickOrderUrl(settings.whatsapp, settings.business_name);
      triggerWhatsAppLink(url);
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
            .slice(-10)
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
        setErrorMsg(data.error || 'Assistant could not answer right now.');
        return;
      }

      const botMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply || 'How can I help with your order?',
        actions: Array.isArray(data.actions) ? data.actions : [],
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      vibrateWarning();
      setErrorMsg('Network error contacting assistant. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const currentStep = TUTORIAL_STEPS[tutorialIndex];

  return (
    <>
      {/* Persistent Help & Site Guide Launcher (collapses into bubble on scroll) */}
      <button
        type="button"
        onClick={() => {
          vibrateTap();
          setOpen((v) => !v);
        }}
        title={open ? 'Close help assistant' : 'Help & Site Guide'}
        aria-label={open ? 'Close help assistant' : 'Open help assistant and site guide'}
        className={`fixed bottom-16 md:bottom-6 right-4 z-40 inline-flex items-center justify-center rounded-full bg-zinc-950 dark:bg-amber-500 text-white dark:text-zinc-950 border border-white/15 dark:border-amber-400/50 font-semibold text-xs shadow-[0_12px_30px_rgba(0,0,0,0.32)] hover:scale-[1.03] active:scale-[0.97] transition-all duration-200 ${
          collapsed && !open ? 'w-12 h-12 px-0' : 'min-h-[44px] px-4 gap-2'
        }`}
      >
        {open ? (
          <>
            <X className="w-4 h-4 shrink-0" />
            <span>Close Help</span>
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5 shrink-0 text-amber-400 dark:text-zinc-950" />
            {!collapsed && <span className="whitespace-nowrap">Help &amp; Guide</span>}
          </>
        )}
      </button>

      {/* Assistant & Tutorial Drawer */}
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{opacity: 0, y: 18, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 14, scale: 0.97}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            aria-label="5ive7even Help Assistant and Site Tutorial"
            className="fixed bottom-32 md:bottom-20 right-4 z-50 w-[calc(100%-2rem)] max-w-md h-[min(74vh,560px)] rounded-2xl bg-[#FAF9F7] dark:bg-[#131317] border border-zinc-900/15 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header + Tabs */}
            <div className="px-4 py-3 border-b border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18181D] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white truncate">
                      {settings.business_name} Concierge
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      Navigation, FAQs, error help &amp; site tutorial
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {tab === 'chat' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([initialGreeting]);
                        setErrorMsg(null);
                      }}
                      title="Reset conversation"
                      aria-label="Reset conversation"
                      className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close assistant"
                    className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setTab('chat')}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    tab === 'chat'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Ask Assistant</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tutorial')}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    tab === 'tutorial'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                  <span>Site Tutorial</span>
                </button>
              </div>
            </div>

            {tab === 'chat' ? (
              <>
                {/* Quick Section Navigator Strip */}
                <div className="px-3.5 py-2 border-b border-zinc-900/[0.06] dark:border-white/[0.06] bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center gap-1.5 overflow-x-auto">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 shrink-0 pr-1">
                    Jump:
                  </span>
                  {[
                    {label: 'Menu', type: 'navigate' as const, target: 'menu'},
                    {label: 'Zones', type: 'navigate' as const, target: 'zones'},
                    {label: 'Bag', type: 'open_cart' as const, target: ''},
                    {label: 'Track', type: 'navigate' as const, target: 'track'},
                    {label: 'Reviews', type: 'navigate' as const, target: 'reviews'},
                  ].map((nav) => (
                    <button
                      key={nav.label}
                      type="button"
                      onClick={() => runAction(nav)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-900/10 dark:border-white/10 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500 shrink-0 transition-colors"
                    >
                      {nav.label}
                    </button>
                  ))}
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      } space-y-1.5`}
                    >
                      <div
                        className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                          msg.role === 'user'
                            ? 'bg-amber-500 text-zinc-950 font-medium rounded-br-sm'
                            : 'bg-white dark:bg-[#1C1C22] text-zinc-800 dark:text-zinc-100 border border-zinc-900/[0.08] dark:border-white/[0.08] rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {msg.role === 'model' && msg.actions && msg.actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                          {msg.actions.map((act, idx) => (
                            <button
                              key={`${msg.id}-act-${idx}`}
                              type="button"
                              onClick={() => runAction(act)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500 hover:text-zinc-950 transition-colors"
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
                    <div className="flex items-start">
                      <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-[#1C1C22] border border-zinc-900/[0.08] dark:border-white/[0.08] text-xs text-zinc-500 dark:text-zinc-400">
                        Thinking...
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setTab('tutorial')}
                          className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-900 text-[11px] font-semibold text-zinc-900 dark:text-white border border-zinc-900/10 dark:border-white/10"
                        >
                          Open 5-Step Site Tutorial
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerWhatsAppLink(
                              buildWhatsAppQuickOrderUrl(
                                settings.whatsapp,
                                settings.business_name
                              )
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[11px] font-semibold"
                        >
                          Ask on WhatsApp
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Suggested Prompts */}
                  {messages.length <= 2 && !loading && (
                    <div className="pt-1 space-y-1.5">
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Common questions &amp; troubleshooting:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_PROMPTS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void sendMessage(q)}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-zinc-900/10 dark:border-white/10 text-[11px] text-zinc-700 dark:text-zinc-200 hover:border-amber-500 text-left transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div ref={listEndRef} />
                </div>

                {/* Chat Input */}
                <form
                  onSubmit={handleSubmit}
                  className="p-3 border-t border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18181D] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask an FAQ, paste an error message, or say where to go..."
                    aria-label="Ask the 5ive7even assistant"
                    maxLength={1000}
                    className="flex-1 min-h-[42px] px-3.5 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Send message"
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              /* Interactive 5-Step Site Tutorial */
              <div className="flex-1 flex flex-col justify-between p-4 overflow-y-auto">
                <div className="space-y-4">
                  {/* Step Progress Strip */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      {currentStep.badge}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {TUTORIAL_STEPS.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            vibrateTap();
                            setTutorialIndex(idx);
                          }}
                          aria-label={`Jump to tutorial step ${s.id}`}
                          className={`h-2 rounded-full transition-all ${
                            idx === tutorialIndex
                              ? 'w-6 bg-amber-500'
                              : 'w-2 bg-zinc-300 dark:bg-zinc-700 hover:bg-amber-400'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Step Card */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        {currentStep.id === 1 && <UtensilsCrossed className="w-4 h-4" />}
                        {currentStep.id === 2 && <CupSoda className="w-4 h-4" />}
                        {currentStep.id === 3 && <MapPin className="w-4 h-4" />}
                        {currentStep.id === 4 && <CreditCard className="w-4 h-4" />}
                        {currentStep.id === 5 && <Compass className="w-4 h-4" />}
                      </span>
                      <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white leading-snug">
                        {currentStep.title}
                      </h3>
                    </div>

                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {currentStep.summary}
                    </p>

                    <ul className="space-y-1.5 pt-1">
                      {currentStep.tips.map((tip, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-[11px] text-zinc-600 dark:text-zinc-300"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      onClick={() =>
                        runAction({
                          label: currentStep.ctaLabel,
                          type: currentStep.ctaType,
                          target: currentStep.ctaTarget,
                        })
                      }
                      className="w-full min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors flex items-center justify-center gap-1.5"
                    >
                      {currentStep.ctaType === 'open_cart' ? (
                        <ShoppingBag className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                      <span>{currentStep.ctaLabel}</span>
                    </button>
                  </div>

                  {/* Quick Help Note */}
                  <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900/80 border border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-300">
                    <span>Still stuck on an error?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTab('chat');
                          void sendMessage(
                            'Help me troubleshoot an error message during checkout.'
                          );
                        }}
                        className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        Ask Assistant
                      </button>
                      <span>·</span>
                      <a
                        href={buildWhatsAppQuickOrderUrl(
                          settings.whatsapp,
                          settings.business_name
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Prev / Next Tutorial Controls */}
                <div className="pt-3 mt-3 border-t border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={tutorialIndex === 0}
                    onClick={() => {
                      vibrateTap();
                      setTutorialIndex((i) => Math.max(0, i - 1));
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>

                  {tutorialIndex < TUTORIAL_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        vibrateTap();
                        setTutorialIndex((i) =>
                          Math.min(TUTORIAL_STEPS.length - 1, i + 1)
                        );
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-zinc-950 transition-colors flex items-center gap-1"
                    >
                      <span>Next Step</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        vibrateTap();
                        setOpen(false);
                        onNavigate('menu');
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 transition-colors flex items-center gap-1"
                    >
                      <span>Start Ordering</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
