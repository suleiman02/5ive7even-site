# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Session Storage | `src/App.tsx` | 189 | Admin bearer tokens were stored in `localStorage`, leaving them readable by any script running in the same origin. | Medium | Fixed | Removed `localStorage` persistence for `5ive7even_admin_session`, cleared any legacy stored key on load, and kept admin tokens in React memory only. |
| Uploaded Image Validation | `src/utils/imageUpload.ts` | 10 | Custom menu image uploads only checked the browser-reported MIME type and file size, allowing spoofed extensions or non-image payloads. | Medium | Fixed | Added file-extension filtering (`jpg`, `jpeg`, `png`, `webp`, `gif`) plus binary magic-byte header verification (`FF D8 FF`, `89 50 4E 47`, `GIF8`, `RIFF...WEBP`) before decoding or canvas re-encoding. |
| Unsafe Image & Map Links | `src/utils/assets.ts`, `src/components/OrderTrackerSection.tsx`, `src/components/ControlHubModal.tsx` | 4 | Unchecked `data:`, `javascript:`, `vbscript:`, or `file:` schemes in image asset URLs or `map_link` anchors could execute unsafe navigations. | Medium | Fixed | Restricted `resolveAssetUrl()` to `http(s):`, `blob:`, relative paths, and base64 raster images (`jpeg`/`png`/`webp`/`gif`), and routed `map_link` `href` attributes through `normalizeSafePaymentUrl()`. |
| Apps Script & Backup Validation | `src/context/StoreContext.tsx` | 919 | Store backups accepted oversized JSON or prototype-pollution keys, and `apps_script_url` did not reject non-HTTPS or internal/private IP targets. | Medium | Fixed | Enforced a 2 MB backup limit, stripped `__proto__`, `constructor`, and `prototype` keys during `JSON.parse`, clamped imported array sizes, and restricted `apps_script_url` to public `https://` hosts via `isSafeExternalHttpsUrl()`. |
| Missing Security Headers & Bot Rate Limits | `server.ts` | 167 | Express lacked baseline security headers, rate-limit maps could grow unbounded under bot floods, and `/api/admin/claim` and Paystack endpoints were not throttled. | Medium | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `Strict-Transport-Security`, added bounded map pruning (`MAX_RATE_ENTRIES = 5000`), and applied rate limiting to `/api/admin/claim` and `/api/paystack/*`. |
| Paystack Amount Tampering & Origin Hardening | `server.ts` | 592 | Server verification relied only on Paystack status without comparing against the initialized order total, and origin validation allowed URLs with embedded credentials. | High | Fixed | Enforced a minimum ₦100 checkout total, rejected `clientOrigin` URLs containing embedded credentials, and tracked initialized `reference -> expectedAmountNaira` pairs so `GET /api/paystack/verify` flags `amount_mismatch` if a lower amount was paid. |
| Firebase Authorized Domain UX | `src/context/AuthContext.tsx`, `src/components/LoginLandingPage.tsx`, `src/components/AccountModal.tsx` | 392 | Custom domains not yet listed in Firebase Console triggered an error screen alongside an unhelpful "Open in New Tab to Sign In" reload loop. | Low | Fixed | Added `authDomainUnauthorized` state to hide the new-tab link for unauthorized domains, guide guests straight to "Browse Menu as Guest", and display the exact Firebase Console Authorized Domains instruction. *(External custom domains such as Vercel still require one-time allowlisting in Firebase Console → Authentication → Settings → Authorized domains.)* |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example` | `GEMINI_API_KEY`, `PAYSTACK_SECRET_KEY`, and `ADMIN_PASSWORD` remain strictly server-side in `process.env` and are never returned to the browser. |
| Admin Authentication | `server.ts` | Uses per-user salted `scrypt` password hashes, SHA-256 `crypto.timingSafeEqual` comparisons, 256-bit random session tokens, and IP rate limiting (`12 attempts / 5 min`). |
| Firestore Access Control | `firestore.rules` | Default-deny catch-all rule (`allow read, write: if false`), verified-email user scoping (`isOwner(userId)`), immutable field checks, and strict document schema validation (`eslint` verified with 0 errors). |
| Payment Card Privacy | `src/utils/cards.ts`, `firestore.rules` | Luhn-validated cards only persist masked metadata (`brand`, `last4`, `expiryMonth`, `expiryYear`, `cardholderName`); full PAN and CVV are never stored. |
| Browser DOM Safety | `src/` | React JSX auto-escaping is used throughout with zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval()` calls. |

## PoC Verification

### 1. Unsafe `javascript:` & SVG `data:` Scheme Injection in Asset and Map Links
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URI Scheme Handling |
| Impact | Medium |
| Affected File | `src/utils/assets.ts:4`, `src/components/OrderTrackerSection.tsx:589`, `src/components/ControlHubModal.tsx:1232` |
| Test Scenario | Supply `javascript:alert(1)` as a `map_link` or `image_url`, and `data:image/svg+xml;base64,PHN2Zz4=` as an `image_url`. |

#### How It Was Fixed
`resolveAssetUrl()` rejects `javascript:`, `vbscript:`, `file:`, and non-raster `data:` URIs before returning any image `src`, while `map_link` anchors are filtered through `normalizeSafePaymentUrl()` so only `http:`/`https:` URLs become clickable links.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `resolveAssetUrl('javascript:alert(1)')` or `resolveAssetUrl('data:image/svg+xml;base64,PHN2Zz4=')` is called. | Input enters `src/utils/assets.ts:4`. |
| 2 | `lower.startsWith('data:')` checks `SAFE_RASTER_DATA_RE` (`src/utils/assets.ts:10-12`); `javascript:` hits `src/utils/assets.ts:13-19`. | Returns empty string `''`. |
| 3 | `normalizeSafePaymentUrl('javascript:alert(1)')` checks `parsed.protocol` (`src/utils/payment.ts:20`). | Returns `null`, falling back to `'#zones'` or `'#'`. |

#### Conclusion
**Fix Verified** - Executable URI schemes and SVG data payloads cannot render into image sources or clickable map links.

---

### 2. Spoofed Malware / Non-Image Upload Bypassing MIME Check
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted File Content Upload |
| Impact | Medium |
| Affected File | `src/utils/imageUpload.ts:58` |
| Test Scenario | Upload a text or script file renamed to `menu.jpg` with browser MIME type `image/jpeg`. |

#### How It Was Fixed
Before loading the file into an `Image` or `<canvas>`, `processUploadedMenuImage()` checks both filename extension and the leading binary magic bytes (`hasValidImageMagicBytes()`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Renamed non-image `File` enters `processUploadedMenuImage(file)`. | Extension & MIME pass line `59`. |
| 2 | `hasValidImageMagicBytes(file)` reads bytes `0..12` (`src/utils/imageUpload.ts:10-52`). | Fails JPEG/PNG/GIF/WebP signature checks; returns `false`. |
| 3 | Line `66-68` throws `'File contents do not match a supported image format.'`. | Rejected before `URL.createObjectURL` or canvas decoding. |

#### Conclusion
**Fix Verified** - Renamed non-image files cannot reach image decoding or canvas re-encoding.

---

### 3. Prototype Pollution & Private-Network Apps Script URL via Backup JSON
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe JSON Deserialization & Internal URL Target |
| Impact | Medium |
| Affected File | `src/context/StoreContext.tsx:919`, `src/context/StoreContext.tsx:1632` |
| Test Scenario | Import a backup JSON containing `{"__proto__":{"polluted":true},"settings":{"apps_script_url":"https://127.0.0.1/hook"}}`. |

#### How It Was Fixed
`importStoreBackup()` enforces a 2 MB cap, strips `__proto__`, `constructor`, and `prototype` inside the `JSON.parse` reviver, and validates `apps_script_url` against `isSafeExternalHttpsUrl()`, blocking localhost, private IPv4 ranges, link-local metadata IPs, and non-HTTPS protocols.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Backup string enters `importStoreBackup()` (`src/context/StoreContext.tsx:1632`). | Size verified `<= 2_000_000` bytes. |
| 2 | `JSON.parse` reviver runs on `key === '__proto__'` (`src/context/StoreContext.tsx:1638-1642`). | Returns `undefined`, dropping prototype keys. |
| 3 | `isSafeExternalHttpsUrl('https://127.0.0.1/hook')` runs (`src/context/StoreContext.tsx:919-940` & `1677`). | Matches `host === '127.0.0.1'`, returns `false`, clears `apps_script_url` to `''`. |

#### Conclusion
**Fix Verified** - Crafted backup JSON files cannot pollute object prototypes or configure internal/private network webhook targets.

---

### 4. Paystack Checkout Underpayment / Amount Mismatch & Bot Burst
#### Summary
| Field | Value |
|---|---|
| Issue Type | Payment Amount Integrity & Endpoint Rate Limiting |
| Impact | High |
| Affected File | `server.ts:561`, `server.ts:748` |
| Test Scenario | Submit `POST /api/paystack/initialize` with `total: 10`, or verify a Paystack reference where paid kobo converts to less than the initialized order total, or flood `/api/paystack/*` and `/api/admin/claim` with >15 req/min. |

#### How It Was Fixed
`POST /api/paystack/initialize` rejects totals below ₦100 or above ₦5,000,000, records `reference -> expectedAmountNaira` server-side in `initializedPaystackRefs`, throttles requests via `checkPaystackRateLimit()` and `checkRateLimit()`, and `GET /api/paystack/verify` compares Paystack's returned `amount / 100` against `expectedAmountNaira`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/paystack/initialize` receives `{orderId: "57-100-TEST", total: 10}`. | Enters handler at `server.ts:561`. |
| 2 | `checkPaystackRateLimit(clientIp)` allows <=15 req/min (`server.ts:577`); line `593` checks `total < 100`. | Returns HTTP `400` (`Order total must be at least ₦100.`). |
| 3 | For valid initializations, line `729` records `expectedAmountNaira`; during `GET /api/paystack/verify`, line `820-822` evaluates `paidNaira >= tracked.expectedAmountNaira`. | Any underpayment sets `verified: false` and `status: 'amount_mismatch'`. |

#### Conclusion
**Fix Verified** - Underpaid transactions cannot verify as paid, low/negative totals are rejected upfront, and brute-force bot floods receive HTTP `429`.
