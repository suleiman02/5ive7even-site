# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A `/users/{userId}` document belongs strictly to `request.auth.uid == userId` (verified email) or the verified storefront admin (`5ive7even0@gmail.com`). No user can read, list, or modify another user's PII.
2. A `/users/{userId}/savedCards/{cardId}` document never stores a full PAN or CVV; `last4` is strictly 4 numeric digits, `expiryMonth` is `01-12`, `expiryYear` is 2 digits, and `userId` must match both path `{userId}` and `request.auth.uid`.
3. An `/orders/{orderId}` document on `create` must enforce `userId == request.auth.uid`, `order_id == orderId`, `order_status == 'New'`, `payment_status == 'Pending'`, and server `request.time` timestamps (`createdAt == request.time`, `updatedAt == request.time`).
4. On `/orders/{orderId}` update, non-admin customers can ONLY update payment fields (`payment_status`, `payment_reference`, `payment_method_label`, `updatedAt`) when `order_status` is not terminal (`Delivered` or `Cancelled`), and cannot tamper with totals, items, or `userId`.
5. `/settings/{settingId}` is publicly readable (`limited_offer_enabled`, etc.) and writable ONLY by the verified storefront admin (`email == '5ive7even0@gmail.com' && email_verified == true`).

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1` or `/orders/ord1`.
2. Spoofed `userId` in `/orders/ord_spoof` (`userId: 'victim_uid'`) created by `'attacker_uid'`.
3. Shadow/ghost field injection (`isAdmin: true`, `role: 'admin'`) on `/users/attacker`.
4. Storing raw card PAN (`cardNumber: '4111111111111111'`, `cvv: '123'`) in `/users/u1/savedCards/c1`.
5. Invalid `last4: '12345'` or `expiryMonth: '19'` in `/users/u1/savedCards/c1`.
6. Unverified email claim (`email: '5ive7even0@gmail.com'`, `email_verified: false`) attempting admin update on `/settings/storefront`.
7. Client-forged `createdAt` timestamp on `/orders/ord1` (`createdAt != request.time`).
8. State shortcutting on order creation (`order_status: 'Delivered'`, `payment_status: 'Paid'` set by customer on create).
9. Modifying `total` or `order_status` directly from customer client update on `/orders/ord1`.
10. Updating an order after terminal state (`existing().order_status == 'Delivered'`) by non-admin customer.
11. Oversized document ID (`1500` char string) or oversized `items` string (`> 2000` chars) on `/orders/{id}`.
12. Blanket query `list` on `/orders` without matching `userId == request.auth.uid` by a non-admin user.
