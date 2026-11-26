import {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  Lock,
  MessageCircle,
  ReceiptText,
  Smartphone,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {OrderRecord} from '../types/controlSheet';
import {formatNaira} from '../utils/geo';
import {vibrateOrderPlaced, vibrateTap} from '../utils/haptics';
import {buildPaystackCheckoutUrl} from '../utils/payment';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  triggerWhatsAppLink,
} from '../utils/whatsapp';

interface WhatsAppOrderModalProps {
  order: OrderRecord | null;
  onClose: () => void;
  onTrackOrder: () => void;
}

export function WhatsAppOrderModal({
  order,
  onClose,
  onTrackOrder,
}: WhatsAppOrderModalProps) {
  const {settings, updateOrderPayment, pushToast} = useStore();
  const [step, setStep] = useState<'payment' | 'whatsapp'>('payment');
  const [paymentChannel, setPaymentChannel] = useState<'card' | 'transfer' | 'ussd'>(
    'card'
  );
  const [refInput, setRefInput] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!order) return;
    setRefInput(order.payment_reference || '');
    setStep(order.payment_status === 'Paid' ? 'whatsapp' : 'payment');
  }, [order?.order_id, order?.payment_status]);

  const paystackUrl = useMemo(
    () =>
      order
        ? buildPaystackCheckoutUrl(settings.paystack_link, order, settings.email)
        : null,
    [settings.paystack_link, settings.email, order]
  );

  const effectiveOrder = useMemo(() => {
    if (!order) return null;
    if (!refInput.trim()) return order;
    return {
      ...order,
      payment_reference: refInput.trim(),
    };
  }, [order, refInput]);

  const waUrl = effectiveOrder
    ? buildWhatsAppOrderUrl(settings.whatsapp, effectiveOrder, settings.business_name)
    : '#';

  const handleConfirmPaymentAndProceed = () => {
    if (!order) return;
    vibrateOrderPlaced();
    const cleanedRef =
      refInput.trim() ||
      `PSK-${order.order_id.replace(/[^A-Z0-9]/gi, '')}-${Date.now()
        .toString()
        .slice(-4)}`;
    setRefInput(cleanedRef);
    updateOrderPayment(order.order_id, 'Paid', cleanedRef);

    const updatedForWa: OrderRecord = {
      ...order,
      payment_status: 'Paid',
      payment_reference: cleanedRef,
    };
    const nextWaUrl = buildWhatsAppOrderUrl(
      settings.whatsapp,
      updatedForWa,
      settings.business_name
    );
    setStep('whatsapp');
    triggerWhatsAppLink(nextWaUrl);
  };

  const handleCopy = async () => {
    if (!effectiveOrder) return;
    try {
      await navigator.clipboard.writeText(
        buildWhatsAppOrderMessage(effectiveOrder, settings.business_name)
      );
      setCopied(true);
      pushToast('Order & receipt message copied', 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      pushToast('Could not copy automatically.', 'error');
    }
  };

  return (
    <AnimatePresence>
      {order && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-payment-title"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{opacity: 0, y: 18, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 12, scale: 0.97}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl p-6 space-y-5"
          >
            {step === 'payment' ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#00C3F7] text-zinc-950 flex items-center justify-center shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-mono text-xs font-bold text-[#00A8E8] dark:text-[#00C3F7]">
                          Paystack Checkout · #{order.order_id}
                        </p>
                      </div>
                      <h2
                        id="order-payment-title"
                        className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                      >
                        Complete Order Payment
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close payment modal"
                    className="min-w-[36px] min-h-[36px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Amount & Summary Card */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Customer</span>
                    <span className="font-semibold text-zinc-950 dark:text-white">
                      {order.customer_name} · {order.phone}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Subtotal + Delivery</span>
                    <span className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                      {formatNaira(order.subtotal)} + {formatNaira(order.delivery_fee)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                    <span className="font-semibold text-zinc-950 dark:text-white">
                      Amount Due
                    </span>
                    <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatNaira(order.total)}
                    </span>
                  </div>
                </div>

                {paystackUrl ? (
                  <div className="p-4 rounded-xl bg-[#00C3F7]/10 border border-[#00C3F7]/30 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-[#00A8E8] dark:text-[#00C3F7] shrink-0 mt-0.5" />
                      <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                        Your Paystack checkout tab has been launched for{' '}
                        <strong>#{order.order_id}</strong>. If your browser blocked the redirect, tap the button below to open Paystack, then enter your transaction reference.
                      </p>
                    </div>
                    <a
                      href={paystackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => vibrateTap()}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#0A2540] dark:bg-[#00C3F7] text-white dark:text-zinc-950 font-semibold text-xs hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
                    >
                      <span>Open Paystack Payment Page · {formatNaira(order.total)}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                        <Lock className="w-3.5 h-3.5 text-[#00A8E8]" />
                        <span>Paystack Checkout Channels</span>
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                        NGN · Instant
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        {id: 'card' as const, label: 'Card', icon: CreditCard},
                        {id: 'transfer' as const, label: 'Transfer', icon: Landmark},
                        {id: 'ussd' as const, label: 'USSD', icon: Smartphone},
                      ].map((ch) => {
                        const Icon = ch.icon;
                        const active = paymentChannel === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              vibrateTap();
                              setPaymentChannel(ch.id);
                            }}
                            className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                              active
                                ? 'bg-[#00C3F7]/15 border-[#00C3F7] text-zinc-950 dark:text-white'
                                : 'border-zinc-900/10 dark:border-white/10 text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{ch.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {paymentChannel === 'card'
                        ? `Pay ${formatNaira(order.total)} using Visa, Mastercard, or Verve via ${settings.business_name} Paystack merchant checkout, or enter your payment reference below.`
                        : paymentChannel === 'transfer'
                          ? `Complete a bank transfer of ${formatNaira(order.total)} with Order #${order.order_id} in the narration, then paste your transfer reference below or share the screenshot on WhatsApp.`
                          : `Use your bank’s *USSD* code to pay ${formatNaira(order.total)} for Order #${order.order_id}, then enter your receipt reference below.`}
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="paystack-ref-input"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Paystack / Transfer Receipt Reference
                  </label>
                  <input
                    id="paystack-ref-input"
                    type="text"
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value)}
                    placeholder="Paste Paystack ref or leave blank to auto-tag"
                    className="w-full min-h-[42px] px-3.5 rounded-xl text-xs font-mono bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-[#00C3F7] focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleConfirmPaymentAndProceed}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Paid &amp; Send Receipt on WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      setStep('whatsapp');
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-amber-500/40 transition-colors"
                  >
                    Already paying via WhatsApp? Send Order #{order.order_id} now
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Order #{order.order_id}
                      </p>
                      <h2
                        id="order-payment-title"
                        className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                      >
                        Confirm &amp; Send Receipt on WhatsApp
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close confirmation dialog"
                    className="min-w-[36px] min-h-[36px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Order Number</span>
                    <span className="font-mono font-bold text-zinc-950 dark:text-white">
                      #{order.order_id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Total</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatNaira(order.total)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Payment Status</span>
                    <span
                      className={`font-mono font-semibold ${
                        order.payment_status === 'Paid'
                          ? 'text-emerald-500'
                          : 'text-amber-500'
                      }`}
                    >
                      {order.payment_status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
                      Transaction Receipt / Ref
                    </span>
                    <span className="font-mono font-medium text-zinc-900 dark:text-zinc-200 truncate">
                      {effectiveOrder?.payment_reference?.trim() ||
                        'Attach screenshot in chat'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] text-[11px] text-zinc-500 dark:text-zinc-400 flex items-start gap-2">
                    <ReceiptText className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      Your order details, order number, and payment status are pre-filled. Tap below to send directly to +{settings.whatsapp} and attach your transfer receipt if needed.
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => vibrateTap()}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Open WhatsApp &amp; Send Receipt</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="min-h-[40px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-amber-500/40 flex items-center justify-center gap-1.5"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Receipt</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTrackOrder();
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                    >
                      Track Order #{order.order_id}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep('payment')}
                    className="w-full min-h-[34px] text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center gap-1"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Back to Payment Details</span>
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
