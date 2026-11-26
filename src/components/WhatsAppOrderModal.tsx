import {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Flame,
  Landmark,
  Lock,
  MessageCircle,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {OrderRecord} from '../types/controlSheet';
import {formatNaira} from '../utils/geo';
import {vibrateOrderPlaced, vibrateTap, vibrateWarning} from '../utils/haptics';
import {buildPaystackCheckoutUrl} from '../utils/payment';
import {buildWhatsAppOrderUrl} from '../utils/whatsapp';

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
  const {settings, updateOrderPayment} = useStore();
  const [view, setView] = useState<'payment' | 'result'>('payment');
  const [paymentOutcome, setPaymentOutcome] = useState<'success' | 'failed'>('success');
  const [paymentChannel, setPaymentChannel] = useState<'card' | 'transfer' | 'ussd'>('card');
  const [refInput, setRefInput] = useState('');

  useEffect(() => {
    if (!order) return;
    setRefInput(order.payment_reference || '');
    if (order.payment_status === 'Paid') {
      setPaymentOutcome('success');
      setView('result');
    } else {
      setView('payment');
    }
  }, [order?.order_id]);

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

  const handlePaymentSuccess = () => {
    if (!order) return;
    vibrateOrderPlaced();
    const cleanedRef =
      refInput.trim() ||
      `PSK-${order.order_id.replace(/[^A-Z0-9]/gi, '')}-${Date.now()
        .toString()
        .slice(-4)}`;
    setRefInput(cleanedRef);
    updateOrderPayment(order.order_id, 'Paid', cleanedRef);
    setPaymentOutcome('success');
    setView('result');
  };

  const handlePaymentFailed = () => {
    if (!order) return;
    vibrateWarning();
    updateOrderPayment(order.order_id, 'Pending', '');
    setPaymentOutcome('failed');
    setView('result');
  };

  const isPaid = order?.payment_status === 'Paid' && paymentOutcome !== 'failed';
  const isReceived = Boolean(order && order.order_status !== 'Cancelled');
  const isProcessing = Boolean(
    order &&
      (order.order_status === 'Confirmed' ||
        order.order_status === 'Cooking' ||
        order.order_status === 'Out for delivery' ||
        order.order_status === 'Delivered')
  );
  const isCookingStarted = Boolean(
    order &&
      (order.order_status === 'Cooking' ||
        order.order_status === 'Out for delivery' ||
        order.order_status === 'Delivered')
  );

  return (
    <AnimatePresence>
      {order && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-payment-title"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.18}}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{opacity: 0, y: 24, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 16, scale: 0.98}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl p-5 sm:p-6 pb-safe space-y-4"
          >
            {view === 'payment' ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        Order #{order.order_id} Saved
                      </p>
                      <h2
                        id="order-payment-title"
                        className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                      >
                        Complete Payment
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close payment popup"
                    className="min-w-[38px] min-h-[38px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Simple Total Card */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    <p className="font-semibold text-zinc-950 dark:text-white">
                      {order.customer_name}
                    </p>
                    <p className="tabular-nums mt-0.5">
                      Food {formatNaira(order.subtotal)} + Delivery {formatNaira(order.delivery_fee)}
                    </p>
                  </div>
                  <span className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                    {formatNaira(order.total)}
                  </span>
                </div>

                {/* Simple Payment Method Picker */}
                <div className="space-y-2.5">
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
                          className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-amber-500/15 border-amber-500 text-zinc-950 dark:text-white'
                              : 'border-zinc-900/10 dark:border-white/10 text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {paystackUrl && (
                    <a
                      href={paystackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => vibrateTap()}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-[#0A2540] dark:bg-[#00C3F7] text-white dark:text-zinc-950 font-semibold text-xs hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Open Paystack Link · {formatNaira(order.total)}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <input
                    id="paystack-ref-input"
                    type="text"
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value)}
                    placeholder="Optional receipt / Paystack reference"
                    aria-label="Payment reference"
                    className="w-full min-h-[40px] px-3.5 rounded-xl text-xs font-mono bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Clear Payment Outcome Actions */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handlePaymentSuccess}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-sm hover:bg-emerald-400 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm Payment Successful</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePaymentFailed}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-red-500/30 bg-red-500/5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    Payment Failed / Not Paid Yet
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isPaid
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-red-500 text-white'
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <AlertCircle className="w-5 h-5" />
                      )}
                    </span>
                    <div>
                      <p className="font-mono text-xs font-bold text-zinc-500 dark:text-zinc-400">
                        Order #{order.order_id} · {formatNaira(order.total)}
                      </p>
                      <h2
                        id="order-payment-title"
                        className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                      >
                        {isPaid ? 'Payment Successful' : 'Payment Not Successful'}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close confirmation popup"
                    className="min-w-[38px] min-h-[38px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Payment Outcome Banner */}
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    isPaid
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {isPaid
                        ? `Payment confirmed (${order.payment_reference || 'Paid'})`
                        : 'Payment failed or pending — you can retry now.'}
                    </p>
                  </div>
                  {!isPaid && (
                    <button
                      type="button"
                      onClick={() => {
                        vibrateTap();
                        setView('payment');
                      }}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-red-600 text-white font-semibold shrink-0 hover:bg-red-500 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>

                {/* Simple Kitchen Status Check */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5">
                  <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                    Live Order Status
                  </p>

                  {order.order_status === 'Cancelled' ? (
                    <p className="text-xs text-red-500 font-medium">
                      Order Cancelled — contact WhatsApp if this was a mistake.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-zinc-700 dark:text-zinc-200">
                          <CheckCircle2
                            className={`w-4 h-4 ${
                              isReceived ? 'text-emerald-500' : 'text-zinc-400'
                            }`}
                          />
                          <span>Order Received</span>
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {isReceived ? 'Received' : 'Pending'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-zinc-700 dark:text-zinc-200">
                          {isProcessing ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Clock className="w-4 h-4 text-amber-500" />
                          )}
                          <span>Processing</span>
                        </span>
                        <span
                          className={`font-semibold ${
                            isProcessing
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {isProcessing ? 'Confirmed' : 'Queued'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-zinc-700 dark:text-zinc-200">
                          {isCookingStarted ? (
                            <Flame className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Clock className="w-4 h-4 text-zinc-400" />
                          )}
                          <span>Cooking</span>
                        </span>
                        <span
                          className={`font-semibold ${
                            isCookingStarted
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {order.order_status === 'Delivered'
                            ? 'Delivered'
                            : order.order_status === 'Out for delivery'
                              ? 'On the way'
                              : isCookingStarted
                                ? 'Cooking started'
                                : 'Not started yet'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Small WhatsApp Follow-Up Recommendation Popup */}
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                      Recommended: Follow up on WhatsApp
                    </p>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                      Optional — tap to chat or share receipt with kitchen.
                    </p>
                  </div>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => vibrateTap()}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-emerald-400 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>

                {/* Clean On-Site Navigation */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      vibrateTap();
                      onClose();
                      onTrackOrder();
                    }}
                    className="min-h-[42px] px-3 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    Track Live Order
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[42px] px-3 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/5 transition-colors"
                  >
                    Stay on Site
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
