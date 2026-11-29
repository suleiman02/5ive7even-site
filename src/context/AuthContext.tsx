import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  SavedCardRecord,
  UserProfileRecord,
} from '../types/controlSheet';
import {ValidatedMaskedCard} from '../utils/cards';

const ADMIN_EMAIL = '5ive7even0@gmail.com';

export interface StorefrontBannerConfig {
  limited_offer_enabled: boolean;
  limited_offer_title: string;
  limited_offer_subtitle: string;
  limited_offer_code: string;
  paystack_link?: string;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  authPopupBlocked: boolean;
  authDomainUnauthorized: boolean;
  profile: UserProfileRecord | null;
  savedCards: SavedCardRecord[];
  remoteOrders: OrderRecord[];
  storefrontBanner: StorefrontBannerConfig | null;
  isFirebaseAdmin: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  saveProfile: (input: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => Promise<boolean>;
  addSavedCard: (
    card: ValidatedMaskedCard & {isDefault?: boolean}
  ) => Promise<SavedCardRecord | null>;
  setDefaultCard: (cardId: string) => Promise<void>;
  removeSavedCard: (cardId: string) => Promise<void>;
  createCloudOrder: (order: OrderRecord) => Promise<boolean>;
  updateCloudOrderPayment: (
    orderId: string,
    paymentStatus: PaymentStatus,
    paymentReference: string,
    paymentMethodLabel?: string
  ) => Promise<void>;
  updateCloudOrderStatus: (
    orderId: string,
    patch: {
      order_status?: OrderStatus;
      payment_status?: PaymentStatus;
      payment_reference?: string;
      rider?: string;
      delivered_at?: string;
    }
  ) => Promise<void>;
  saveStorefrontBannerConfig: (
    config: StorefrontBannerConfig
  ) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildTimestampOrderKey(raw: unknown, fallbackDate: string): number {
  if (raw && typeof raw === 'object') {
    const maybeTs = raw as {toMillis?: () => number; seconds?: number};
    if (typeof maybeTs.toMillis === 'function') {
      try {
        return maybeTs.toMillis();
      } catch {
        // fallback below if non-Timestamp object
      }
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  const parsed = Date.parse(fallbackDate.replace(' ', 'T'));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authPopupBlocked, setAuthPopupBlocked] = useState(false);
  const [authDomainUnauthorized, setAuthDomainUnauthorized] = useState(false);
  const authBusyRef = useRef(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [savedCards, setSavedCards] = useState<SavedCardRecord[]>([]);
  const [remoteOrders, setRemoteOrders] = useState<OrderRecord[]>([]);
  const [storefrontBanner, setStorefrontBanner] =
    useState<StorefrontBannerConfig | null>(null);

  const isFirebaseAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // Watch auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthError(null);
        setAuthPopupBlocked(false);
        setAuthDomainUnauthorized(false);
      } else {
        setProfile(null);
        setSavedCards([]);
        setRemoteOrders([]);
      }
    });
    return () => unsub();
  }, []);

  // Public Storefront Banner config (Limited Time Offer toggle & copy)
  useEffect(() => {
    const ref = doc(db, 'settings', 'storefront');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setStorefrontBanner({
          limited_offer_enabled:
            typeof d.limited_offer_enabled === 'boolean'
              ? d.limited_offer_enabled
              : true,
          limited_offer_title: String(d.limited_offer_title ?? ''),
          limited_offer_subtitle: String(d.limited_offer_subtitle ?? ''),
          limited_offer_code: String(d.limited_offer_code ?? ''),
          paystack_link:
            typeof d.paystack_link === 'string' ? d.paystack_link : undefined,
        });
      },
      (err) => {
        console.warn('Storefront banner read skipped:', err.message);
      }
    );
    return () => unsub();
  }, []);

  // Ensure user profile exists & subscribe to profile, saved cards, and order history
  useEffect(() => {
    if (!user || !user.emailVerified) {
      setProfile(null);
      setSavedCards([]);
      setRemoteOrders([]);
      return;
    }

    let cancelled = false;
    const userRef = doc(db, 'users', user.uid);

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists() && !cancelled) {
          const cleanName = (
            user.displayName ||
            user.email?.split('@')[0] ||
            '5ive7even Guest'
          ).slice(0, 100);
          const cleanEmail = (user.email || '').slice(0, 160);
          const payload: Record<string, unknown> = {
            uid: user.uid,
            displayName: cleanName,
            email: cleanEmail,
            phone: '',
            defaultAddress: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (user.photoURL && user.photoURL.length <= 500) {
            payload.photoURL = user.photoURL;
          }
          await setDoc(userRef, payload);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    };

    void ensureProfile();

    const unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setProfile({
          uid: String(d.uid ?? user.uid),
          displayName: String(d.displayName ?? user.displayName ?? ''),
          email: String(d.email ?? user.email ?? ''),
          phone: String(d.phone ?? ''),
          photoURL: String(d.photoURL ?? user.photoURL ?? ''),
          defaultAddress: String(d.defaultAddress ?? ''),
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }
    );

    const cardsQuery = query(
      collection(db, 'users', user.uid, 'savedCards'),
      where('userId', '==', user.uid)
    );
    const unsubCards = onSnapshot(
      cardsQuery,
      (snap) => {
        const list: Array<SavedCardRecord & {_sort: number}> = snap.docs.map(
          (docSnap) => {
            const d = docSnap.data();
            return {
              id: String(d.id ?? docSnap.id),
              userId: String(d.userId ?? user.uid),
              brand: (d.brand ?? 'Card') as SavedCardRecord['brand'],
              last4: String(d.last4 ?? '0000'),
              expiryMonth: String(d.expiryMonth ?? '01'),
              expiryYear: String(d.expiryYear ?? '30'),
              cardholderName: String(d.cardholderName ?? ''),
              isDefault: Boolean(d.isDefault),
              _sort: buildTimestampOrderKey(d.createdAt, ''),
            };
          }
        );
        list.sort((a, b) => {
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return b._sort - a._sort;
        });
        setSavedCards(
          list.map(({_sort: _ignored, ...rest}) => rest)
        );
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/savedCards`
        );
      }
    );

    const ordersQuery = isFirebaseAdmin
      ? query(collection(db, 'orders'))
      : query(collection(db, 'orders'), where('userId', '==', user.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: Array<OrderRecord & {_sort: number}> = snap.docs.map(
          (docSnap) => {
            const d = docSnap.data();
            const dt = String(d.date_time ?? '');
            return {
              order_id: String(d.order_id ?? docSnap.id),
              userId: String(d.userId ?? ''),
              userEmail: d.userEmail ? String(d.userEmail) : undefined,
              date_time: dt,
              customer_name: String(d.customer_name ?? ''),
              phone: String(d.phone ?? ''),
              items: String(d.items ?? ''),
              subtotal: Number(d.subtotal ?? 0),
              delivery_fee: Number(d.delivery_fee ?? 0),
              total: Number(d.total ?? 0),
              address: String(d.address ?? ''),
              latitude: Number(d.latitude ?? 0),
              longitude: Number(d.longitude ?? 0),
              map_link: String(d.map_link ?? ''),
              notes: String(d.notes ?? ''),
              payment_status: (d.payment_status ?? 'Pending') as PaymentStatus,
              payment_reference: String(d.payment_reference ?? ''),
              payment_method_label: d.payment_method_label
                ? String(d.payment_method_label)
                : undefined,
              order_status: (d.order_status ?? 'New') as OrderStatus,
              rider: String(d.rider ?? ''),
              delivered_at: String(d.delivered_at ?? ''),
              allergy_confirmed:
                typeof d.allergy_confirmed === 'boolean'
                  ? d.allergy_confirmed
                  : true,
              health_notes: d.health_notes ? String(d.health_notes) : '',
              prep_started_at: buildTimestampOrderKey(
                d.updatedAt ?? d.createdAt,
                dt
              ),
              _sort: buildTimestampOrderKey(d.createdAt, dt),
            };
          }
        );
        list.sort((a, b) => b._sort - a._sort);
        setRemoteOrders(list.map(({_sort: _ignored, ...rest}) => rest));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubCards();
      unsubOrders();
    };
  }, [user, isFirebaseAdmin]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthPopupBlocked(false);
    setAuthDomainUnauthorized(false);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (authBusyRef.current) return false;
    authBusyRef.current = true;
    setAuthBusy(true);
    setAuthError(null);
    setAuthPopupBlocked(false);
    setAuthDomainUnauthorized(false);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as {code?: unknown}).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : '';
      console.warn('Google sign-in error:', code || rawMsg);

      if (code === 'auth/cancelled-popup-request') {
        return false;
      }

      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/user-cancelled' ||
        rawMsg.includes('popup-closed-by-user')
      ) {
        setAuthError(
          'Google sign-in window was closed before finishing. Tap Continue with Google again, or browse as Guest.'
        );
        return false;
      }

      if (code === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
        setAuthPopupBlocked(true);
        setAuthError(
          'Your browser blocked the sign-in window. Allow popups for this site or open this page in a new tab to sign in.'
        );
        return false;
      }

      if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'this host';
        setAuthPopupBlocked(false);
        setAuthDomainUnauthorized(true);
        setAuthError(
          `Google sign-in is not yet enabled for ${host}. Tap "Order Directly as Guest" below to order and pay right away, or add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`
        );
        return false;
      }

      if (code === 'auth/network-request-failed') {
        setAuthError(
          'Network error reaching Google sign-in. Check your connection and try again.'
        );
        return false;
      }

      setAuthPopupBlocked(true);
      setAuthError(
        code
          ? `Could not finish Google sign-in (${code.replace('auth/', '')}). Try opening in a new tab or browse as Guest.`
          : 'Could not complete Google sign-in right now. Try again or browse as Guest.'
      );
      return false;
    } finally {
      authBusyRef.current = false;
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const saveProfile = useCallback(
    async (input: {
      displayName: string;
      phone: string;
      defaultAddress: string;
    }): Promise<boolean> => {
      if (!user || !user.emailVerified) return false;
      const cleanName = input.displayName.trim().slice(0, 100);
      if (!cleanName) return false;
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: cleanName,
          email: (user.email || profile?.email || '').slice(0, 160),
          phone: input.phone.trim().slice(0, 24),
          defaultAddress: input.defaultAddress.trim().slice(0, 250),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, profile?.email]
  );

  const addSavedCard = useCallback(
    async (
      card: ValidatedMaskedCard & {isDefault?: boolean}
    ): Promise<SavedCardRecord | null> => {
      if (!user || !user.emailVerified) return null;
      const cardId = `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const path = `users/${user.uid}/savedCards/${cardId}`;
      const makeDefault =
        card.isDefault !== undefined ? card.isDefault : savedCards.length === 0;

      try {
        const batch = writeBatch(db);
        if (makeDefault) {
          savedCards.forEach((existing) => {
            if (existing.isDefault) {
              batch.update(
                doc(db, 'users', user.uid, 'savedCards', existing.id),
                {
                  isDefault: false,
                  updatedAt: serverTimestamp(),
                }
              );
            }
          });
        }
        batch.set(doc(db, 'users', user.uid, 'savedCards', cardId), {
          id: cardId,
          userId: user.uid,
          brand: card.brand,
          last4: card.last4,
          expiryMonth: card.expiryMonth,
          expiryYear: card.expiryYear,
          cardholderName: card.cardholderName.slice(0, 80),
          isDefault: makeDefault,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return {
          id: cardId,
          userId: user.uid,
          brand: card.brand,
          last4: card.last4,
          expiryMonth: card.expiryMonth,
          expiryYear: card.expiryYear,
          cardholderName: card.cardholderName,
          isDefault: makeDefault,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, savedCards]
  );

  const setDefaultCard = useCallback(
    async (cardId: string) => {
      if (!user || !user.emailVerified) return;
      const path = `users/${user.uid}/savedCards/${cardId}`;
      try {
        const batch = writeBatch(db);
        savedCards.forEach((c) => {
          if (c.id === cardId && !c.isDefault) {
            batch.update(doc(db, 'users', user.uid, 'savedCards', c.id), {
              isDefault: true,
              updatedAt: serverTimestamp(),
            });
          } else if (c.id !== cardId && c.isDefault) {
            batch.update(doc(db, 'users', user.uid, 'savedCards', c.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, savedCards]
  );

  const removeSavedCard = useCallback(
    async (cardId: string) => {
      if (!user || !user.emailVerified) return;
      const path = `users/${user.uid}/savedCards/${cardId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'savedCards', cardId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const createCloudOrder = useCallback(
    async (order: OrderRecord): Promise<boolean> => {
      if (!user || !user.emailVerified) return false;
      const path = `orders/${order.order_id}`;
      try {
        const payload: Record<string, unknown> = {
          order_id: order.order_id.slice(0, 40),
          userId: user.uid,
          date_time: order.date_time.slice(0, 32),
          customer_name: order.customer_name.slice(0, 100) || 'Customer',
          phone: order.phone.slice(0, 25),
          items: order.items.slice(0, 2000) || 'Combo order',
          subtotal: order.subtotal,
          delivery_fee: order.delivery_fee,
          total: order.total,
          address: order.address.slice(0, 300),
          latitude: order.latitude,
          longitude: order.longitude,
          map_link: order.map_link.slice(0, 250),
          notes: (order.notes || '').slice(0, 500),
          payment_status: 'Pending',
          payment_reference: (order.payment_reference || '').slice(0, 100),
          order_status: 'New',
          rider: '',
          delivered_at: '',
          allergy_confirmed: Boolean(order.allergy_confirmed ?? true),
          health_notes: (order.health_notes || '').slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.email) {
          payload.userEmail = user.email.slice(0, 160);
        }
        if (order.payment_method_label) {
          payload.payment_method_label = order.payment_method_label.slice(0, 60);
        }
        await setDoc(doc(db, 'orders', order.order_id), payload);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateCloudOrderPayment = useCallback(
    async (
      orderId: string,
      paymentStatus: PaymentStatus,
      paymentReference: string,
      paymentMethodLabel?: string
    ) => {
      if (!user || !user.emailVerified) return;
      const existsInCloud = remoteOrders.some((o) => o.order_id === orderId);
      if (!existsInCloud) return;
      const path = `orders/${orderId}`;
      try {
        const updatePayload: Record<string, unknown> = {
          payment_status: paymentStatus,
          payment_reference: paymentReference.slice(0, 100),
          updatedAt: serverTimestamp(),
        };
        if (paymentMethodLabel !== undefined) {
          updatePayload.payment_method_label = paymentMethodLabel.slice(0, 60);
        }
        await updateDoc(doc(db, 'orders', orderId), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, remoteOrders]
  );

  const updateCloudOrderStatus = useCallback(
    async (
      orderId: string,
      patch: {
        order_status?: OrderStatus;
        payment_status?: PaymentStatus;
        payment_reference?: string;
        rider?: string;
        delivered_at?: string;
      }
    ) => {
      if (!isFirebaseAdmin) return;
      const existsInCloud = remoteOrders.some((o) => o.order_id === orderId);
      if (!existsInCloud) return;
      const path = `orders/${orderId}`;
      try {
        const cleanPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.order_status !== undefined) {
          cleanPatch.order_status = patch.order_status;
        }
        if (patch.payment_status !== undefined) {
          cleanPatch.payment_status = patch.payment_status;
        }
        if (patch.payment_reference !== undefined) {
          cleanPatch.payment_reference = patch.payment_reference.slice(0, 100);
        }
        if (patch.rider !== undefined) {
          cleanPatch.rider = patch.rider.slice(0, 100);
        }
        if (patch.delivered_at !== undefined) {
          cleanPatch.delivered_at = patch.delivered_at.slice(0, 40);
        }
        await updateDoc(doc(db, 'orders', orderId), cleanPatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isFirebaseAdmin, remoteOrders]
  );

  const saveStorefrontBannerConfig = useCallback(
    async (config: StorefrontBannerConfig): Promise<boolean> => {
      if (!isFirebaseAdmin) return false;
      const path = 'settings/storefront';
      const rawPaystack = (config.paystack_link ?? '').trim().slice(0, 300);
      const cleanPaystack =
        rawPaystack && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPaystack)
          ? `https://${rawPaystack}`
          : rawPaystack;
      const safePaystack =
        cleanPaystack === '' || cleanPaystack.startsWith('https://')
          ? cleanPaystack
          : '';
      try {
        await setDoc(doc(db, 'settings', 'storefront'), {
          limited_offer_enabled: Boolean(config.limited_offer_enabled),
          limited_offer_title: config.limited_offer_title.slice(0, 120),
          limited_offer_subtitle: config.limited_offer_subtitle.slice(0, 240),
          limited_offer_code: config.limited_offer_code
            .trim()
            .toUpperCase()
            .slice(0, 32),
          paystack_link: safePaystack,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isFirebaseAdmin]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        authPopupBlocked,
        authDomainUnauthorized,
        profile,
        savedCards,
        remoteOrders,
        storefrontBanner,
        isFirebaseAdmin,
        clearAuthError,
        signInWithGoogle,
        signOutUser,
        saveProfile,
        addSavedCard,
        setDefaultCard,
        removeSavedCard,
        createCloudOrder,
        updateCloudOrderPayment,
        updateCloudOrderStatus,
        saveStorefrontBannerConfig,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
