import {useEffect, useMemo, useState} from 'react';
import PaystackPop from '@paystack/inline-js';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  ExternalLink,
  Flame,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useStore} from '../context/StoreContext';
import {OrderRecord} from '../types/controlSheet';
import {formatNaira} from '../utils/geo';
import {vibrateOrderPlaced, vibrateTap, vibrateWarning} from '../utils/haptics';
import {
  buildPaystackCheckoutUrl,
  clearPendingPaystackAttempt,
  generatePaystackAttemptReference,
  isEmbeddedViewport,
  navigateToPaystackCheckout,
  savePendingPaystackAttempt,
} from '../utils/payment';
import {buildWhatsAppOrderUrl, triggerWhatsAppLink} from '../utils/whatsapp';

interface WhatsAppOrderModalProps {
  order: OrderRecord | null;
  initialView?: 'payment' | 'result';
  initialOutcome?: 'success' | 'failed';
  feedbackMessage?: string;
  autoRedirectWhatsApp?: boolean;
  paystackApiConfigured?: boolean;
  onPaystackApiDetected?: () => void;
  onClose: () => void;
  onTrackOrder: () => void;
}

export function WhatsAppOrderModal({
  order,
  initialView,
  initialOutcome,
  feedbackMessage,
  autoRedirectWhatsApp = false,
  paystackApiConfigured = false,
  onPaystackApiDetected,
  onClose,
  onTrackOrder,
}: WhatsAppOrderModalProps) {
  const {user} = useAuth();
  const {settings, updateOrderPayment, pushToast} = useStore();
  const [view, setView] = useState<'payment' | 'result'>('payment');
  const [paymentOutcome, setPaymentOutcome] = useState<'success' | 'failed'>('success');
  const [refInput, setRefInput] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');

  // Paystack redirect / verification states
  const [launchingPaystack, setLaunchingPaystack] = useState(false);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);
  const [paystackOpenedTab, setPaystackOpenedTab] = useState(false);
  const [launchedPaystackUrl, setLaunchedPaystackUrl] = useState<string | null>(null);
  const [usedPaystackLinkFlow, setUsedPaystackLinkFlow] = useState(false);
  const [paystackError, setPaystackError] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [waAutoOpening, setWaAutoOpening] = useState(false);

  useEffect(() => {
    if (!order) return;
    setRefInput(order.payment_reference || '');
    setPaystackError('');
    setPaystackOpenedTab(false);
    setLaunchedPaystackUrl(null);
    setUsedPaystackLinkFlow(false);
    setLaunchingPaystack(false);
    setVerifyingPaystack(false);
    setShowManualFallback(false);
    setWaAutoOpening(false);
    setStatusFeedback(feedbackMessage || '');

    if (initialView) {
      setView(initialView);
      setPaymentOutcome(
        initialOutcome ?? (order.payment_status === 'Paid' ? 'success' : 'failed')
      );
    } else if (order.payment_status === 'Paid') {
      setPaymentOutcome('success');
      setView('result');
    } else {
      setView('payment');
    }
  }, [
    order?.order_id,
    order?.payment_status,
    initialView,
    initialOutcome,
    feedbackMessage,
  ]);

  const customerEmail = useMemo(
    () => user?.email || order?.userEmail || '',
    [user?.email, order?.userEmail]
  );

  const attemptReference = useMemo(() => {
    if (!order) return '';
    return refInput.trim() || generatePaystackAttemptReference(order.order_id);
  }, [order?.order_id, refInput]);

  const paystackLinkUrl = useMemo(
    () =>
      order
        ? buildPaystackCheckoutUrl(
            settings.paystack_link,
            order,
            customerEmail,
            attemptReference
          )
        : null,
    [settings.paystack_link, order, customerEmail, attemptReference]
  );

  const paystackPublicKey = useMemo(() => {
    const raw = (import.meta.env?.VITE_PAYSTACK_PUBLIC_KEY || '').trim();
    return /^pk_(live|test)_[a-zA-Z0-9]{12,}$/.test(raw) ? raw : '';
  }, []);

  const hasPaystackOption =
    paystackApiConfigured || Boolean(paystackPublicKey) || Boolean(paystackLinkUrl);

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

  const orderItemsList = useMemo(
    () =>
      (order?.items || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [order?.items]
  );

  const directToWhatsAppWithPaidOrder = (
    paidRef: string,
    channelLabel = 'Paystack',
    delayMs = 0
  ) => {
    if (!order) return;
    const paidOrder: OrderRecord = {
      ...order,
      payment_status: 'Paid',
      payment_reference: paidRef,
      payment_method_label: channelLabel,
    };
    const paidWaUrl = buildWhatsAppOrderUrl(
      settings.whatsapp,
      paidOrder,
      settings.business_name
    );
    setWaAutoOpening(true);
    if (delayMs > 0) {
      window.setTimeout(() => {
        triggerWhatsAppLink(paidWaUrl);
        setWaAutoOpening(false);
      }, delayMs);
    } else {
      triggerWhatsAppLink(paidWaUrl);
      window.setTimeout(() => setWaAutoOpening(false), 1800);
    }
  };

  useEffect(() => {
    if (
      !order ||
      !autoRedirectWhatsApp ||
      view !== 'result' ||
      paymentOutcome !== 'success' ||
      order.payment_status !== 'Paid'
    ) {
      return;
    }
    setWaAutoOpening(true);
    const paidWaUrl = buildWhatsAppOrderUrl(
      settings.whatsapp,
      order,
      settings.business_name
    );
    const timer = window.setTimeout(() => {
      triggerWhatsAppLink(paidWaUrl);
      setWaAutoOpening(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    autoRedirectWhatsApp,
    order?.order_id,
    order?.payment_status,
    order?.payment_reference,
    view,
    paymentOutcome,
    settings.whatsapp,
    settings.business_name,
  ]);

  const launchConfiguredPaystackLink = (): boolean => {
    if (!order || !paystackLinkUrl) return false;
    savePendingPaystackAttempt({
      orderId: order.order_id,
      reference: attemptReference,
      total: order.total,
      mode: 'link',
      createdAt: Date.now(),
    });
    setRefInput(attemptReference);
    setLaunchedPaystackUrl(paystackLinkUrl);
    setUsedPaystackLinkFlow(true);
    const navResult = navigateToPaystackCheckout(paystackLinkUrl);
    if (navResult === 'new_tab') {
      setPaystackOpenedTab(true);
      pushToast(
        'Paystack opened — after paying, tap Confirm & Open WhatsApp.',
        'info'
      );
    }
    return navResult !== 'invalid';
  };

  const verifyReferenceWithServer = async (refToCheck: string) => {
    if (!order || !refToCheck) return;
    setPaystackError('');
    setVerifyingPaystack(true);
    try {
      const res = await fetch(
        `/api/paystack/verify?reference=${encodeURIComponent(refToCheck)}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        verified?: boolean;
        status?: string;
        reference?: string;
        amountNaira?: number;
        channel?: string;
        gatewayResponse?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Could not verify payment with Paystack.');
      }

      if (data.verified) {
        clearPendingPaystackAttempt();
        if (
          typeof data.amountNaira === 'number' &&
          data.amountNaira > 0 &&
          data.amountNaira < Math.round(order.total)
        ) {
          vibrateWarning();
          setStatusFeedback(
            `Underpaid transaction: Paystack received ₦${data.amountNaira.toLocaleString()} instead of ${formatNaira(order.total)}.`
          );
          updateOrderPayment(order.order_id, 'Pending', data.reference || refToCheck);
          setPaymentOutcome('failed');
          setView('result');
          return;
        }
        vibrateOrderPlaced();
        const verifiedRef = data.reference || refToCheck;
        const channelLabel = data.channel
          ? `Paystack (${data.channel})`
          : 'Paystack';
        setRefInput(verifiedRef);
        setStatusFeedback(
          `Verified by Paystack (${channelLabel})${
            data.gatewayResponse ? ` · ${data.gatewayResponse}` : ''
          }`
        );
        updateOrderPayment(order.order_id, 'Paid', verifiedRef, channelLabel);
        setPaymentOutcome('success');
        setView('result');
        directToWhatsAppWithPaidOrder(verifiedRef, channelLabel, 900);
        return;
      }

      vibrateWarning();
      setStatusFeedback(
        data.gatewayResponse ||
          `Paystack status: ${data.status || 'pending'}. Complete payment or retry.`
      );
      updateOrderPayment(order.order_id, 'Pending', refToCheck);
      setPaymentOutcome('failed');
      setView('result');
    } catch (err) {
      vibrateWarning();
      setPaystackError(
        err instanceof Error
          ? err.message
          : 'Verification failed. Enter your receipt reference or retry.'
      );
    } finally {
      setVerifyingPaystack(false);
    }
  };

  const isSamsungBrowser = () =>
    typeof navigator !== 'undefined' &&
    /\bSamsungBrowser\b/i.test(navigator.userAgent);

  const handleLaunchPaystack = async (forceNewTab = false) => {
    if (!order || launchingPaystack) return;
    setPaystackError('');
    setLaunchingPaystack(true);
    vibrateTap();

    const preferHostedCheckout =
      forceNewTab || isEmbeddedViewport() || isSamsungBrowser();
    const resolvedEmail =
      customerEmail && customerEmail.includes('@')
        ? customerEmail
        : 'guest@5ive7even.com';

    const launchInlineWithPublicKey = (): boolean => {
      if (!paystackPublicKey || forceNewTab) return false;
      try {
        const nameParts = order.customer_name.trim().split(/\s+/).filter(Boolean);
        const firstName = nameParts[0] || '5ive7even';
        const lastName = nameParts.slice(1).join(' ') || 'Customer';
        const ref = attemptReference;
        setRefInput(ref);
        setUsedPaystackLinkFlow(false);
        savePendingPaystackAttempt({
          orderId: order.order_id,
          reference: ref,
          total: order.total,
          mode: 'link',
          createdAt: Date.now(),
        });

        let loaded = false;
        const loadGuard = window.setTimeout(() => {
          if (loaded) return;
          setLaunchingPaystack(false);
          setPaystackOpenedTab(true);
        }, 4000);

        const popup = new PaystackPop() as unknown as {
          newTransaction: (options: {
            key: string;
            email: string;
            amount: number;
            currency: string;
            reference: string;
            firstName?: string;
            lastName?: string;
            phone?: string;
            channels?: string[];
            metadata?: Record<string, unknown>;
            onLoad?: () => void;
            onSuccess?: (trx?: {reference?: string}) => void;
            onCancel?: () => void;
            onError?: () => void;
          }) => void;
        };
        popup.newTransaction({
          key: paystackPublicKey,
          email: resolvedEmail,
          amount: Math.max(100, Math.round(order.total)) * 100,
          currency: 'NGN',
          reference: ref,
          firstName,
          lastName,
          phone: order.phone.trim() || undefined,
          channels: ['card', 'bank', 'ussd', 'bank_transfer'],
          metadata: {
            order_id: order.order_id,
            customer_name: order.customer_name,
            phone: order.phone,
            address: order.address,
            custom_fields: [
              {display_name: 'Order ID', variable_name: 'order_id', value: order.order_id},
              {display_name: 'Customer', variable_name: 'customer_name', value: order.customer_name},
            ],
          },
          onLoad: () => {
            loaded = true;
            window.clearTimeout(loadGuard);
            setLaunchingPaystack(false);
          },
          onSuccess: (trx?: {reference?: string}) => {
            loaded = true;
            window.clearTimeout(loadGuard);
            setLaunchingPaystack(false);
            const finalRef = trx?.reference || ref;
            setRefInput(finalRef);
            clearPendingPaystackAttempt();
            vibrateOrderPlaced();
            setStatusFeedback(`Payment confirmed (${finalRef})`);
            updateOrderPayment(order.order_id, 'Paid', finalRef, 'Paystack');
            setPaymentOutcome('success');
            setView('result');
            directToWhatsAppWithPaidOrder(finalRef, 'Paystack', 900);
          },
          onCancel: () => {
            loaded = true;
            window.clearTimeout(loadGuard);
            setLaunchingPaystack(false);
            clearPendingPaystackAttempt();
            vibrateWarning();
            setStatusFeedback(
              'Payment was cancelled on Paystack — you can retry whenever you are ready.'
            );
            updateOrderPayment(order.order_id, 'Pending', '');
            setPaymentOutcome('failed');
            setView('result');
          },
          onError: () => {
            loaded = true;
            window.clearTimeout(loadGuard);
            setLaunchingPaystack(false);
            if (!launchConfiguredPaystackLink()) {
              setPaystackError('Unable to open Paystack checkout right now.');
            }
          },
        });
        return true;
      } catch {
        return false;
      }
    };

    try {
      // Always attempt direct server-side initialization first so both logged-in and guest orders
      // skip the First Name / Last Name / Email / Amount page and go straight to payment options.
      const res = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          orderId: order.order_id,
          email: resolvedEmail,
          customerName: order.customer_name,
          phone: order.phone,
          items: order.items,
          subtotal: order.subtotal,
          deliveryFee: order.delivery_fee,
          total: order.total,
          address: order.address,
          channels: ['card', 'bank', 'ussd', 'bank_transfer'],
          inline: !preferHostedCheckout,
          clientOrigin:
            typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        configured?: boolean;
        authorization_url?: string;
        access_code?: string;
        reference?: string;
        invalidKey?: boolean;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        // non-JSON response (e.g. 404 HTML on pure static hosts)
      }

      if (res.ok && data.ok && data.authorization_url) {
        onPaystackApiDetected?.();
        const liveRef = data.reference || attemptReference;
        const authUrl = data.authorization_url;
        setRefInput(liveRef);
        setLaunchedPaystackUrl(authUrl);
        setUsedPaystackLinkFlow(false);
        savePendingPaystackAttempt({
          orderId: order.order_id,
          reference: liveRef,
          total: order.total,
          mode: 'api',
          createdAt: Date.now(),
        });

        // Use full hosted Paystack checkout inside embedded preview iframes & Samsung Browser (avoids blank nested iframe panels)
        if (!preferHostedCheckout && data.access_code) {
          try {
            let loaded = false;
            const loadGuard = window.setTimeout(() => {
              if (loaded) return;
              setLaunchingPaystack(false);
              setPaystackOpenedTab(true);
            }, 4000);
            const popup = new PaystackPop();
            popup.resumeTransaction(data.access_code, {
              onLoad: () => {
                loaded = true;
                window.clearTimeout(loadGuard);
                setLaunchingPaystack(false);
              },
              onSuccess: (trx) => {
                loaded = true;
                window.clearTimeout(loadGuard);
                setLaunchingPaystack(false);
                const finalRef = trx?.reference || liveRef;
                setRefInput(finalRef);
                void verifyReferenceWithServer(finalRef);
              },
              onCancel: () => {
                loaded = true;
                window.clearTimeout(loadGuard);
                setLaunchingPaystack(false);
                clearPendingPaystackAttempt();
                vibrateWarning();
                setStatusFeedback(
                  'Payment was cancelled on Paystack — you can retry whenever you are ready.'
                );
                updateOrderPayment(order.order_id, 'Pending', '');
                setPaymentOutcome('failed');
                setView('result');
              },
              onError: () => {
                loaded = true;
                window.clearTimeout(loadGuard);
                setLaunchingPaystack(false);
                const navResult = navigateToPaystackCheckout(authUrl);
                if (navResult === 'new_tab') {
                  setPaystackOpenedTab(true);
                  pushToast(
                    'Paystack opened in a new tab — verify below once done.',
                    'info'
                  );
                }
              },
            });
            return;
          } catch {
            // Fall through to hosted checkout URL if InlineJS fails to initialize
          }
        }

        setLaunchingPaystack(false);
        const navResult = navigateToPaystackCheckout(authUrl);
        if (navResult === 'new_tab') {
          setPaystackOpenedTab(true);
          pushToast(
            'Paystack opened in a new tab — after paying, tap Verify & Open WhatsApp.',
            'info'
          );
        }
        return;
      }

      if (launchInlineWithPublicKey()) {
        return;
      }

      setLaunchingPaystack(false);
      if (launchConfiguredPaystackLink()) {
        return;
      }

      const rawErr = data.error || 'Could not start Paystack checkout.';
      throw new Error(
        data.invalidKey || /invalid key/i.test(rawErr)
          ? 'Paystack checkout could not start because the server API key is invalid and no Paystack Payment Link is saved in Control Hub → Settings yet.'
          : rawErr
      );
    } catch (err) {
      if (launchInlineWithPublicKey()) {
        return;
      }
      setLaunchingPaystack(false);
      if (launchConfiguredPaystackLink()) {
        return;
      }
      vibrateWarning();
      setPaystackError(
        err instanceof Error
          ? err.message
          : 'Unable to open Paystack checkout right now.'
      );
    }
  };

  const handleVerifyPaystackNow = async () => {
    if (!order || verifyingPaystack) return;
    const refToCheck = refInput.trim() || attemptReference;
    if (!refToCheck) return;
    vibrateTap();
    await verifyReferenceWithServer(refToCheck);
  };

  const handleConfirmPaid = (redirectToWhatsApp = true) => {
    if (!order) return;
    clearPendingPaystackAttempt();
    vibrateOrderPlaced();
    const cleanedRef =
      refInput.trim() || generatePaystackAttemptReference(order.order_id);
    setRefInput(cleanedRef);
    setStatusFeedback(`Payment confirmed (${cleanedRef})`);
    updateOrderPayment(order.order_id, 'Paid', cleanedRef, 'Paystack');
    setPaymentOutcome('success');
    setView('result');
    if (redirectToWhatsApp) {
      directToWhatsAppWithPaidOrder(cleanedRef, 'Paystack', 0);
    }
  };

  const handlePaymentFailed = () => {
    if (!order) return;
    vibrateWarning();
    clearPendingPaystackAttempt();
    setStatusFeedback('Payment failed or pending — you can retry on Paystack anytime.');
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
            className="relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl p-4 sm:p-6 pb-safe space-y-4"
          >
            {view === 'payment' ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        Order #{order.order_id} Confirmed
                      </p>
                      <h2
                        id="order-payment-title"
                        className="font-display text-lg font-bold text-zinc-950 dark:text-white"
                      >
                        Order Summary
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close order confirmation popup"
                    className="min-w-[38px] min-h-[38px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Complete Calculated Order Summary */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-950 dark:text-white">
                      <Receipt className="w-3.5 h-3.5 text-amber-500" />
                      <span>Order Summary</span>
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[175px]">
                      {order.customer_name} · {order.phone}
                    </span>
                  </div>

                  <ul className="space-y-1 text-zinc-700 dark:text-zinc-300">
                    {orderItemsList.map((line, i) => (
                      <li key={i} className="leading-snug">
                        {line}
                      </li>
                    ))}
                  </ul>

                  {order.notes && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1.5 rounded-lg">
                      {order.notes}
                    </p>
                  )}

                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{order.address}</span>
                  </p>

                  <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-1">
                    <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                      <span>Subtotal (Food &amp; Drinks)</span>
                      <span className="font-mono tabular-nums">
                        {formatNaira(order.subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                      <span>Delivery Fee</span>
                      <span className="font-mono tabular-nums">
                        {order.delivery_fee > 0 ? formatNaira(order.delivery_fee) : '₦0'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 font-bold text-sm text-zinc-950 dark:text-white">
                      <span>Total Due</span>
                      <span className="font-mono text-base text-amber-600 dark:text-amber-400 tabular-nums">
                        {formatNaira(order.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Direct Paystack Checkout (Card / Bank Transfer / USSD chosen on Paystack's own page) */}
                {hasPaystackOption ? (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                          Pay securely on Paystack&apos;s payment page
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          <strong className="text-zinc-800 dark:text-zinc-200">Step 1:</strong> Pay {formatNaira(order.total)} on Paystack (Card, Bank Transfer, or USSD).{' '}
                          <strong className="text-zinc-800 dark:text-zinc-200">Step 2:</strong> You&apos;ll be directed straight to WhatsApp with your receipt — no Google login needed.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
                            <CreditCard className="w-3 h-3 text-amber-500" />
                            <span>Card</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
                            <Landmark className="w-3 h-3 text-amber-500" />
                            <span>Bank Transfer</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
                            <Smartphone className="w-3 h-3 text-amber-500" />
                            <span>USSD</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={launchingPaystack}
                        onClick={() => void handleLaunchPaystack(false)}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-[#0A2540] dark:bg-[#00C3F7] text-white dark:text-zinc-950 font-semibold text-sm hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-lg"
                      >
                        {launchingPaystack ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                        <span>
                          {launchingPaystack
                            ? 'Opening Paystack...'
                            : `Pay ${formatNaira(order.total)} on Paystack`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={launchingPaystack}
                        onClick={() => void handleLaunchPaystack(true)}
                        className="w-full py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <span>Prefer opening Paystack in a new browser tab?</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>

                    {paystackOpenedTab && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                            Finished paying on Paystack?
                          </p>
                          {(launchedPaystackUrl || paystackLinkUrl) && (
                            <a
                              href={launchedPaystackUrl || paystackLinkUrl || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline shrink-0"
                            >
                              <span>Reopen Paystack</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {paystackApiConfigured && !usedPaystackLinkFlow ? (
                            <button
                              type="button"
                              disabled={verifyingPaystack}
                              onClick={() => void handleVerifyPaystackNow()}
                              className="flex-1 min-h-[38px] px-3 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-60 flex items-center justify-center gap-1.5"
                            >
                              {verifyingPaystack ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <MessageCircle className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {verifyingPaystack
                                  ? 'Verifying...'
                                  : 'Verify & Open WhatsApp'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConfirmPaid(true)}
                              className="flex-1 min-h-[38px] px-3 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 flex items-center justify-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>I&apos;ve Paid — Confirm on WhatsApp</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handlePaymentFailed}
                            className="min-h-[38px] px-3 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10"
                          >
                            Cancelled
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
                    <p className="font-semibold text-zinc-950 dark:text-white">
                      Paystack link not configured yet
                    </p>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      Add your Paystack link in Control Hub → Settings, or send this order directly to the kitchen on WhatsApp below.
                    </p>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => vibrateTap()}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 transition-colors flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Order #{order.order_id} on WhatsApp</span>
                    </a>
                  </div>
                )}

                {paystackError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{paystackError}</span>
                    </div>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => vibrateTap()}
                      className="w-full min-h-[38px] px-3 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send Order #{order.order_id} on WhatsApp instead</span>
                    </a>
                  </div>
                )}

                {/* Compact Manual Reference / WhatsApp Options */}
                <div className="rounded-xl border border-zinc-900/[0.08] dark:border-white/[0.08] bg-white/60 dark:bg-[#17171B]/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowManualFallback((v) => !v)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                  >
                    <span>Already paid or confirm via WhatsApp?</span>
                    {showManualFallback ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {showManualFallback && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          id="paystack-ref-input"
                          type="text"
                          value={refInput}
                          onChange={(e) => setRefInput(e.target.value)}
                          placeholder="Paystack receipt reference (optional)"
                          aria-label="Paystack receipt reference"
                          className="flex-1 min-h-[38px] px-3 rounded-lg text-xs font-mono bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                        />
                        {paystackApiConfigured && refInput.trim() && (
                          <button
                            type="button"
                            disabled={verifyingPaystack}
                            onClick={() => void handleVerifyPaystackNow()}
                            className="min-h-[38px] px-3 rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-zinc-950 transition-colors shrink-0"
                          >
                            {verifyingPaystack ? 'Checking...' : 'Verify'}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmPaid(true)}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400"
                        >
                          Paid → WhatsApp
                        </button>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => vibrateTap()}
                          className="min-h-[38px] px-3 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10 flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Order</span>
                        </a>
                      </div>
                    </div>
                  )}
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
                        {isPaid
                          ? 'Payment Successful'
                          : statusFeedback.toLowerCase().includes('cancelled')
                            ? 'Payment Cancelled'
                            : 'Payment Not Completed'}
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
                        ? statusFeedback ||
                          `Payment confirmed (${order.payment_reference || 'Paid'})`
                        : statusFeedback ||
                          'Payment failed or pending — you can retry on Paystack now.'}
                    </p>
                    {order.payment_method_label && isPaid && (
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Method: {order.payment_method_label} · Ref:{' '}
                        <span className="font-mono">{order.payment_reference || 'Paid'}</span>
                      </p>
                    )}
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

                {/* Summarized Order Receipt */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2 text-xs">
                  <div className="flex items-center justify-between font-semibold text-zinc-950 dark:text-white">
                    <span>Order Summary</span>
                    <span className="font-mono text-amber-600 dark:text-amber-400">
                      {formatNaira(order.total)}
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-300 whitespace-pre-line leading-relaxed">
                    {order.items}
                  </p>
                  <div className="pt-1.5 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      Food {formatNaira(order.subtotal)} + Delivery{' '}
                      {formatNaira(order.delivery_fee)}
                    </span>
                    <span className="truncate max-w-[140px]">{order.address}</span>
                  </div>
                </div>

                {/* Live Kitchen Status Check */}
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

                {/* Primary WhatsApp Payment Confirmation */}
                <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-zinc-950 dark:text-white flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>
                          {isPaid
                            ? waAutoOpening
                              ? 'Opening WhatsApp to Confirm Order...'
                              : 'Send Payment Receipt on WhatsApp'
                            : 'Need Help or Pay via WhatsApp?'}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5 leading-snug">
                        {isPaid
                          ? 'Your order # and Paystack payment reference are pre-filled — tap below if WhatsApp did not open automatically.'
                          : 'Retry Paystack above or message our kitchen directly on WhatsApp.'}
                      </p>
                    </div>
                  </div>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => vibrateTap()}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold hover:bg-emerald-400 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-sm"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {isPaid
                        ? `Confirm Order #${order.order_id} on WhatsApp`
                        : `Send Order #${order.order_id} on WhatsApp`}
                    </span>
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
