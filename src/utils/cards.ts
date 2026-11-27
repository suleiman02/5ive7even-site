import {CardBrand} from '../types/controlSheet';

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function detectCardBrand(rawNumber: string): CardBrand {
  const digits = digitsOnly(rawNumber);
  if (/^(506099|5061|65000[2-9]|65001|65002)/.test(digits)) {
    return 'Verve';
  }
  if (/^4/.test(digits)) {
    return 'Visa';
  }
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(digits)) {
    return 'Mastercard';
  }
  if (/^3[47]/.test(digits)) {
    return 'Amex';
  }
  return 'Card';
}

export function formatCardNumberInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function luhnCheck(rawNumber: string): boolean {
  const digits = digitsOnly(rawNumber);
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export interface ValidatedMaskedCard {
  brand: CardBrand;
  last4: string;
  expiryMonth: string;
  expiryYear: string;
  cardholderName: string;
}

export function validateCardInput(input: {
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
}):
  | {ok: true; card: ValidatedMaskedCard}
  | {ok: false; message: string} {
  const name = input.cardholderName.trim();
  if (name.length < 2 || name.length > 80) {
    return {ok: false, message: 'Enter the cardholder name (2–80 characters).'};
  }

  const digits = digitsOnly(input.cardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return {ok: false, message: 'Enter a valid 13–19 digit card number.'};
  }
  if (!luhnCheck(digits)) {
    return {ok: false, message: 'Card number check failed. Verify the digits.'};
  }

  const expDigits = digitsOnly(input.expiry);
  if (expDigits.length !== 4) {
    return {ok: false, message: 'Enter card expiry as MM/YY.'};
  }
  const mm = Number(expDigits.slice(0, 2));
  const yy = Number(expDigits.slice(2, 4));
  if (mm < 1 || mm > 12) {
    return {ok: false, message: 'Expiry month must be between 01 and 12.'};
  }
  const now = new Date();
  const currentYear = now.getFullYear() % 100;
  const currentMonth = now.getMonth() + 1;
  if (yy < currentYear || (yy === currentYear && mm < currentMonth)) {
    return {ok: false, message: 'This card appears to be expired.'};
  }

  const cvvDigits = digitsOnly(input.cvv);
  if (cvvDigits.length < 3 || cvvDigits.length > 4) {
    return {ok: false, message: 'Enter a valid 3 or 4 digit CVV.'};
  }

  return {
    ok: true,
    card: {
      brand: detectCardBrand(digits),
      last4: digits.slice(-4),
      expiryMonth: expDigits.slice(0, 2),
      expiryYear: expDigits.slice(2, 4),
      cardholderName: name,
    },
  };
}
