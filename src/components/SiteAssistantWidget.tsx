import {FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  HelpCircle,
  Send,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateTap, vibrateWarning} from '../utils/haptics';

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
  onOpenTutorial: () => void;
}

const QUICK_PROMPTS = [
  'How do I add to cart or apply a discount?',
  'Delivery fee & time?',
  'How do I track or order on WhatsApp?',
];

export function SiteAssistantWidget({
  collapsed = false,
  onNavigate,
  onOpenCart,
  onOpenTutorial,
}: SiteAssistantWidgetProps) {
  const {menu, deliveryZones, settings, cart} = useStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialGreeting: ChatMessage = useMemo(
    () => ({
      id: 'welcome',
      role: 'model',
      text: 'Hi! Ask a quick question below or launch our interactive Site Tutorial.',
    }),
    []
  );

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [messages, loading, open]);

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
      setOpen(false);
      onOpenTutorial();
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
        setErrorMsg(data.error || 'Could not reach assistant right now.');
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
      setErrorMsg('Connection issue. Try the Quick Tutorial or WhatsApp.');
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
      {/* Compact Help & Tutorial Launcher */}
      <button
        type="button"
        onClick={() => {
          vibrateTap();
          setOpen((v) => !v);
        }}
        title={open ? 'Close help' : 'Help & Tutorial'}
        aria-label={open ? 'Close help' : 'Open Help and Tutorial'}
        className={`fixed bottom-16 md:bottom-6 right-3 sm:right-4 z-40 inline-flex items-center justify-center rounded-full bg-zinc-950 dark:bg-amber-500 text-white dark:text-zinc-950 border border-white/15 dark:border-amber-400/50 font-semibold text-xs shadow-[0_10px_24px_rgba(0,0,0,0.28)] hover:scale-[1.03] active:scale-[0.97] transition-all duration-200 ${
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
            aria-label="Quick Help and Tutorial"
            className="fixed bottom-32 md:bottom-20 right-3 sm:right-4 z-50 w-[calc(100%-1.5rem)] max-w-sm h-[min(64dvh,430px)] rounded-2xl bg-[#FAF9F7] dark:bg-[#131317] border border-zinc-900/15 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Compact Header */}
            <div className="px-3.5 py-2.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#18181D] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </span>
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white truncate">
                  {settings.business_name} Help
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    vibrateTap();
                    setOpen(false);
                    onOpenTutorial();
                  }}
                  className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-semibold hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Tutorial</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close help"
                  className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick-Jump Links */}
            <div className="px-3 py-1.5 border-b border-zinc-900/[0.06] dark:border-white/[0.06] bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center gap-1.5">
              {[
                {label: 'Menu', type: 'navigate' as const, target: 'menu'},
                {label: 'Bag', type: 'open_cart' as const, target: ''},
                {label: 'Track', type: 'navigate' as const, target: 'track'},
                {label: 'Tour', type: 'open_tutorial' as const, target: ''},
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
                    onClick={() => {
                      setOpen(false);
                      onOpenTutorial();
                    }}
                    className="font-semibold underline shrink-0"
                  >
                    Tutorial
                  </button>
                </div>
              )}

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
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
