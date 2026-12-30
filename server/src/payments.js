import crypto from 'node:crypto';

/**
 * Integrated payment gateways — international coverage.
 *
 * This assessment project ships sandbox ("test mode") adapters: the gateway validates the
 * instrument details exactly like a hosted checkout would (Luhn check, expiry, IBAN, UPI ID,
 * phone, email…) and issues a payment reference, but no real money moves. Each transaction is
 * persisted in the `payments` table so guests and hosts share the same receipt.
 *
 * Each method declares:
 *   group     card | wallet | mobile_money | bank | local
 *   countries 'global' or the ISO 3166-1 alpha-2 countries where it is offered (used by the
 *             checkout to show the methods that make sense for the stay's country — in sandbox
 *             mode any method stays technically accepted so tests and demos are not blocked)
 *   fields    instrument inputs the checkout must collect
 *   prefix    prefix of the payment reference (SD-<PREFIX>-XXXXXXXXXX)
 */

const EEA = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE',
  'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH',
];

export const PAYMENT_GATEWAYS = [
  /* --------------------------- Cards & wallets --------------------------- */
  {
    id: 'card', name: 'Card', tagline: 'Visa · Mastercard · Amex · UnionPay', badge: 'VISA / MC',
    group: 'card', countries: 'global', fields: ['cardName', 'cardNumber', 'expiry', 'cvv'], prefix: 'CARD',
  },
  {
    id: 'apple_pay', name: 'Apple Pay', tagline: 'Pay with Face ID or Touch ID', badge: 'Pay',
    group: 'wallet', countries: 'global', fields: [], prefix: 'APAY',
  },
  {
    id: 'google_pay', name: 'Google Pay', tagline: 'Pay with your Google Wallet', badge: 'G Pay',
    group: 'wallet', countries: 'global', fields: [], prefix: 'GPAY',
  },
  {
    id: 'paypal', name: 'PayPal', tagline: 'Pay with your PayPal balance', badge: 'PayPal',
    group: 'wallet', countries: 'global', fields: ['email'], prefix: 'PP',
  },

  /* ---------------------------- Mobile money ---------------------------- */
  {
    id: 'mpesa', name: 'M-Pesa', tagline: 'Safaricom mobile money', badge: 'M-PESA',
    group: 'mobile_money', countries: ['KE', 'TZ', 'MZ', 'CD', 'GH', 'EG', 'LS'],
    fields: ['phone'], prefix: 'MPESA',
  },
  {
    id: 'mtn_momo', name: 'MTN MoMo', tagline: 'MTN Mobile Money', badge: 'MoMo',
    group: 'mobile_money', countries: ['GH', 'UG', 'RW', 'CM', 'CI', 'ZM', 'NG', 'ZA', 'ET', 'GN', 'BJ', 'LR'],
    fields: ['phone'], prefix: 'MOMO',
  },
  {
    id: 'airtel_money', name: 'Airtel Money', tagline: 'Airtel mobile money', badge: 'Airtel',
    group: 'mobile_money', countries: ['KE', 'TZ', 'UG', 'RW', 'ZM', 'NG', 'MW', 'MG', 'CD', 'NE', 'TD', 'GA', 'CG'],
    fields: ['phone'], prefix: 'AIRTEL',
  },
  {
    id: 'orange_money', name: 'Orange Money', tagline: 'Orange mobile money', badge: 'Orange',
    group: 'mobile_money', countries: ['SN', 'CI', 'CM', 'ML', 'BF', 'GN', 'MG', 'NE', 'TD', 'SL', 'LR', 'BW'],
    fields: ['phone'], prefix: 'ORANGE',
  },

  /* ------------------------- Bank & local methods ------------------------- */
  {
    id: 'sepa', name: 'SEPA bank transfer', tagline: 'SEPA direct debit (IBAN)', badge: 'SEPA',
    group: 'bank', countries: EEA, fields: ['accountName', 'iban'], prefix: 'SEPA',
  },
  {
    id: 'ideal', name: 'iDEAL', tagline: 'Pay with your Dutch bank', badge: 'iDEAL',
    group: 'bank', countries: ['NL'], fields: ['bank'], prefix: 'IDEAL',
  },
  {
    id: 'bancontact', name: 'Bancontact', tagline: 'Belgian bank card scheme', badge: 'Bancontact',
    group: 'bank', countries: ['BE'], fields: [], prefix: 'BANCO',
  },
  {
    id: 'blik', name: 'BLIK', tagline: 'Pay with a BLIK code from your Polish bank app', badge: 'BLIK',
    group: 'bank', countries: ['PL'], fields: [], prefix: 'BLIK',
  },
  {
    id: 'klarna', name: 'Klarna', tagline: 'Pay now or in instalments', badge: 'Klarna',
    group: 'local', countries: ['SE', 'NO', 'DK', 'FI', 'DE', 'NL', 'AT', 'BE', 'ES', 'IT', 'PL', 'GB', 'US', 'AU'],
    fields: ['email'], prefix: 'KLARNA',
  },
  {
    id: 'upi', name: 'UPI', tagline: 'Unified Payments Interface (India)', badge: 'UPI',
    group: 'local', countries: ['IN'], fields: ['upiId'], prefix: 'UPI',
  },
  {
    id: 'alipay', name: 'Alipay', tagline: 'Alipay wallet', badge: 'Alipay',
    group: 'local', countries: ['CN', 'HK', 'MO'], fields: [], prefix: 'ALIPAY',
  },
  {
    id: 'wechat_pay', name: 'WeChat Pay', tagline: 'WeChat Pay wallet', badge: 'WeChat',
    group: 'local', countries: ['CN'], fields: [], prefix: 'WECHAT',
  },
  {
    id: 'paynow', name: 'PayNow', tagline: 'PayNow transfer (Singapore)', badge: 'PayNow',
    group: 'local', countries: ['SG'], fields: ['phone'], prefix: 'PAYNOW',
  },
  {
    id: 'pix', name: 'Pix', tagline: 'Instant payment (Brazil)', badge: 'Pix',
    group: 'local', countries: ['BR'], fields: ['pixKey'], prefix: 'PIX',
  },
  {
    id: 'boleto', name: 'Boleto Bancário', tagline: 'Bank slip, paid in any Brazilian bank', badge: 'Boleto',
    group: 'local', countries: ['BR'], fields: [], prefix: 'BOLETO',
  },
  {
    id: 'mercadopago', name: 'Mercado Pago', tagline: 'Mercado Pago wallet', badge: 'Mercado Pago',
    group: 'local', countries: ['AR', 'BR', 'MX', 'CL', 'CO', 'PE', 'UY'], fields: ['email'], prefix: 'MPAGO',
  },
  {
    id: 'mada', name: 'mada', tagline: 'Saudi debit card network', badge: 'mada',
    group: 'card', countries: ['SA'], fields: ['cardName', 'cardNumber', 'expiry', 'cvv'], prefix: 'MADA',
  },
  {
    id: 'fawry', name: 'Fawry', tagline: 'Pay at any Fawry outlet or with the app', badge: 'Fawry',
    group: 'local', countries: ['EG'], fields: ['phone'], prefix: 'FAWRY',
  },
];

export const GATEWAY_IDS = PAYMENT_GATEWAYS.map((g) => g.id);

export function gatewayInfo(id) {
  return PAYMENT_GATEWAYS.find((g) => g.id === id) || null;
}

/** Public, client-safe gateway catalogue (no secrets). */
export function publicGateways() {
  return PAYMENT_GATEWAYS.map((g) => ({ ...g, mode: 'sandbox' }));
}

/** Methods offered in a country (global methods always included). Used by checkout + /api/intl. */
export function methodsForCountry(countryCode) {
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  return publicGateways().filter((g) => g.countries === 'global' || (code && g.countries.includes(code)));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Banks offered by iDEAL (key → display name). */
export const IDEAL_BANKS = {
  abn: 'ABN AMRO',
  ing: 'ING',
  rabobank: 'Rabobank',
  bunq: 'bunq',
  sns: 'SNS Bank',
  asn: 'ASN Bank',
  triodos: 'Triodos Bank',
  revolut: 'Revolut',
  knab: 'Knab',
  vanlanschot: 'Van Lanschot',
};

function luhnValid(digits) {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function cardBrand(digits) {
  if (/^4/.test(digits)) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2(2[2-9]|[3-6]|7[01]|720)/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'American Express';
  if (/^62/.test(digits)) return 'UnionPay';
  return 'Card';
}

function maskEmail(email) {
  const [user, domain] = email.split('@');
  const head = user.slice(0, 2);
  return `${head}${'•'.repeat(Math.max(2, user.length - 2))}@${domain}`;
}

function maskPhone(digits) {
  return `••• ${digits.slice(-3)}`;
}

/** Validates card-style instruments (card + mada). Returns the masked label or ''. */
function validateCardInstrument(p, fields, details, labelName) {
  const cardName = typeof p.cardName === 'string' ? p.cardName.trim() : '';
  if (cardName.length < 2 || cardName.length > 60) fields.cardName = 'Enter the name printed on the card.';

  const digits = String(p.cardNumber || '').replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) fields.cardNumber = 'Card number must be 13 to 19 digits.';
  else if (!luhnValid(digits)) fields.cardNumber = 'That card number is not valid — check the digits.';

  const expiry = String(p.expiry || '').trim();
  const m = /^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/.exec(expiry);
  if (!m) {
    fields.expiry = 'Expiry must be in MM/YY format.';
  } else {
    const month = Number(m[1]);
    const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    const now = new Date();
    const expired = year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
    if (expired) fields.expiry = 'This card has expired.';
  }

  const cvv = String(p.cvv || '').trim();
  if (!/^\d{3,4}$/.test(cvv)) fields.cvv = 'CVV must be 3 or 4 digits.';

  if (Object.keys(fields).length) return '';
  const brand = labelName || cardBrand(digits);
  details.brand = brand;
  details.last4 = digits.slice(-4);
  return `${brand} •••• ${details.last4}`;
}

/** Validates a mobile-money phone number and returns the masked label or ''. */
function validateMobilePhone(p, fields, details, label) {
  const digits = String(p.phone || '').replace(/[\s-]/g, '').replace(/^\+/, '');
  if (!/^\d{9,15}$/.test(digits)) {
    fields.phone = `Enter the ${label} phone number (with country code, e.g. 2547XXXXXXXX).`;
    return '';
  }
  details.phoneLast3 = digits.slice(-3);
  return `${label} ${maskPhone(digits)}`;
}

function validateEmailAccount(p, fields, details, label, key) {
  const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) {
    fields.email = `Enter the email address of your ${label} account.`;
    return '';
  }
  details[key] = maskEmail(email);
  return `${label} ${details[key]}`;
}

/**
 * Validates the payment instrument for a gateway.
 * Returns { fields, gateway, methodLabel, details, reference } — `fields` is empty when valid.
 */
export function validatePayment(payment) {
  const fields = {};
  const p = payment && typeof payment === 'object' ? payment : {};
  const gateway = GATEWAY_IDS.includes(p.gateway) ? p.gateway : null;
  if (!gateway) {
    return { fields: { gateway: 'Choose a payment method.' } };
  }

  const details = {};
  let methodLabel = '';

  if (gateway === 'card' || gateway === 'mada') {
    methodLabel = validateCardInstrument(p, fields, details, gateway === 'mada' ? 'mada' : null);
  } else if (gateway === 'mpesa' || gateway === 'mtn_momo' || gateway === 'airtel_money' || gateway === 'orange_money') {
    methodLabel = validateMobilePhone(p, fields, details, gatewayInfo(gateway).name);
  } else if (gateway === 'paynow') {
    const digits = String(p.phone || '').replace(/[\s-]/g, '').replace(/^\+65/, '').replace(/^\+/, '');
    if (!/^\d{8}$/.test(digits)) fields.phone = 'Enter the 8-digit Singapore mobile number registered with PayNow.';
    else {
      details.phoneLast3 = digits.slice(-3);
      methodLabel = `PayNow ${maskPhone(digits)}`;
    }
  } else if (gateway === 'fawry') {
    methodLabel = validateMobilePhone(p, fields, details, 'Fawry');
  } else if (gateway === 'paypal') {
    methodLabel = validateEmailAccount(p, fields, details, 'PayPal', 'paypalEmail');
  } else if (gateway === 'klarna') {
    methodLabel = validateEmailAccount(p, fields, details, 'Klarna', 'klarnaEmail');
  } else if (gateway === 'mercadopago') {
    methodLabel = validateEmailAccount(p, fields, details, 'Mercado Pago', 'mercadoPagoEmail');
  } else if (gateway === 'sepa') {
    const accountName = typeof p.accountName === 'string' ? p.accountName.trim() : '';
    if (accountName.length < 2 || accountName.length > 60) fields.accountName = 'Enter the name of the account holder.';
    const iban = String(p.iban || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) fields.iban = 'Enter a valid IBAN (e.g. DE89370400440532013000).';
    if (!Object.keys(fields).length) {
      details.accountName = accountName;
      details.ibanLast4 = iban.slice(-4);
      methodLabel = `SEPA •••• ${details.ibanLast4}`;
    }
  } else if (gateway === 'ideal') {
    const bank = typeof p.bank === 'string' ? p.bank.trim().toLowerCase() : '';
    if (!IDEAL_BANKS[bank]) fields.bank = 'Choose your bank for iDEAL.';
    else {
      details.bank = bank;
      methodLabel = `iDEAL • ${IDEAL_BANKS[bank]}`;
    }
  } else if (gateway === 'upi') {
    const upiId = typeof p.upiId === 'string' ? p.upiId.trim() : '';
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) fields.upiId = 'Enter a valid UPI ID (e.g. name@bank).';
    else {
      const [name, handle] = upiId.split('@');
      details.vpa = `${name.slice(0, 2)}•••@${handle}`;
      methodLabel = `UPI • ${details.vpa}`;
    }
  } else if (gateway === 'pix') {
    const pixKey = typeof p.pixKey === 'string' ? p.pixKey.trim() : '';
    if (!/^[A-Za-z0-9@._+\-:]{3,80}$/.test(pixKey)) fields.pixKey = 'Enter a Pix key (CPF/CNPJ, email, phone or random key).';
    else {
      details.pixKeyLast4 = pixKey.slice(-4);
      methodLabel = `Pix •••• ${details.pixKeyLast4}`;
    }
  } else if (gateway === 'alipay' || gateway === 'wechat_pay') {
    const label = gatewayInfo(gateway).name;
    const account = typeof p.account === 'string' ? p.account.trim() : '';
    if (account && (account.length < 3 || account.length > 80)) {
      fields.account = 'Enter the phone number or email linked to your wallet (or leave it empty).';
    } else if (account) {
      details.account = EMAIL_RE.test(account) ? maskEmail(account) : maskPhone(account.replace(/\D/g, '') || account);
      methodLabel = `${label} • ${details.account}`;
    } else {
      methodLabel = label;
    }
  } else {
    // Wallet / redirect methods without instrument fields (Apple Pay, Google Pay, Bancontact, BLIK, Boleto).
    methodLabel = gatewayInfo(gateway).name;
    if (gateway === 'boleto') details.voucher = 'pending';
  }

  if (Object.keys(fields).length) return { fields, gateway };

  const prefix = gatewayInfo(gateway).prefix;
  const reference = `SD-${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  return { fields: {}, gateway, methodLabel, details, reference };
}

/** Builds a refund reference for a cancelled booking. */
export function refundReference(gateway) {
  const prefix = gatewayInfo(gateway)?.prefix || { card: 'CARD', mpesa: 'MPESA', mtn_momo: 'MOMO', paypal: 'PP' }[gateway] || 'PAY';
  return `RF-${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}
