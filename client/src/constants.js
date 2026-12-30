/** Listing types, partner types and the grading scale (mirrors server/src/constants.js). */

export const PROPERTY_TYPES = [
  { value: 'abode', label: 'Abode', plural: 'Abodes', badge: 'badge-abode', blurb: 'A welcoming home — house, flat or apartment' },
  { value: 'villa', label: 'Villa', plural: 'Villas', badge: 'badge-villa', blurb: 'A luxurious home with space to spare' },
  { value: 'casa', label: 'Casa', plural: 'Casas', badge: 'badge-casa', blurb: 'A distinct home-style stay, apart from an Abode or Villa' },
  { value: 'inn', label: 'Inn', plural: 'Inns', badge: 'badge-inn', blurb: 'A hotel or guesthouse with rooms and services' },
];

export const TYPE_VALUES = PROPERTY_TYPES.map((t) => t.value);

export function typeInfo(value) {
  return (
    PROPERTY_TYPES.find((t) => t.value === value) || {
      value,
      label: value || 'Stay',
      plural: 'Stays',
      badge: 'badge-neutral',
      blurb: '',
    }
  );
}

export const typeLabel = (value) => typeInfo(value).label;
export const typeBadge = (value) => typeInfo(value).badge;

/** Which listing types each partner account may publish. */
export const PARTNER_TYPE_TYPES = {
  abode: ['abode', 'villa', 'casa'],
  inn: ['inn'],
};

export const PARTNER_TYPES = [
  { value: 'abode', label: 'Abode host', desc: 'List an Abode, Villa or Casa', icon: '🏡', badge: 'badge-abode' },
  { value: 'inn', label: 'Inn partner', desc: 'List your inn rooms', icon: '🏨', badge: 'badge-inn' },
];

export const partnerLabel = (value) => (value === 'inn' ? 'Inn partner' : 'Abode host');
export const partnerBadge = (value) => (value === 'inn' ? 'badge-inn' : 'badge-abode');

/** Official grading scale — assigned only by the StayDirect grading team (admins). */
export const GRADES = [
  { value: 1, name: 'Basic' },
  { value: 2, name: 'Standard' },
  { value: 3, name: 'Comfort' },
  { value: 4, name: 'Premium' },
  { value: 5, name: 'Signature' },
];

export function gradeName(grade) {
  const g = GRADES.find((x) => x.value === Number(grade));
  return g ? g.name : '';
}

export function gradeLabel(grade) {
  return grade ? `Grade ${grade} · ${gradeName(grade)}` : 'Not yet graded';
}

/** Integrated payment gateways offered at checkout (mirrors server/src/payments.js — 22 methods). */
const EEA = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE',
  'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH',
];

export const PAYMENT_GATEWAYS = [
  { id: 'card', name: 'Card', tagline: 'Visa · Mastercard · Amex · UnionPay', badge: 'VISA / MC', group: 'card', countries: 'global', fields: ['cardName', 'cardNumber', 'expiry', 'cvv'] },
  { id: 'apple_pay', name: 'Apple Pay', tagline: 'Pay with Face ID or Touch ID', badge: 'Pay', group: 'wallet', countries: 'global', fields: [] },
  { id: 'google_pay', name: 'Google Pay', tagline: 'Pay with your Google Wallet', badge: 'G Pay', group: 'wallet', countries: 'global', fields: [] },
  { id: 'paypal', name: 'PayPal', tagline: 'Pay with your PayPal balance', badge: 'PayPal', group: 'wallet', countries: 'global', fields: ['email'] },
  { id: 'mpesa', name: 'M-Pesa', tagline: 'Safaricom mobile money', badge: 'M-PESA', group: 'mobile_money', countries: ['KE', 'TZ', 'MZ', 'CD', 'GH', 'EG', 'LS'], fields: ['phone'] },
  { id: 'mtn_momo', name: 'MTN MoMo', tagline: 'MTN Mobile Money', badge: 'MoMo', group: 'mobile_money', countries: ['GH', 'UG', 'RW', 'CM', 'CI', 'ZM', 'NG', 'ZA', 'ET', 'GN', 'BJ', 'LR'], fields: ['phone'] },
  { id: 'airtel_money', name: 'Airtel Money', tagline: 'Airtel mobile money', badge: 'Airtel', group: 'mobile_money', countries: ['KE', 'TZ', 'UG', 'RW', 'ZM', 'NG', 'MW', 'MG', 'CD', 'NE', 'TD', 'GA', 'CG'], fields: ['phone'] },
  { id: 'orange_money', name: 'Orange Money', tagline: 'Orange mobile money', badge: 'Orange', group: 'mobile_money', countries: ['SN', 'CI', 'CM', 'ML', 'BF', 'GN', 'MG', 'NE', 'TD', 'SL', 'LR', 'BW'], fields: ['phone'] },
  { id: 'sepa', name: 'SEPA bank transfer', tagline: 'SEPA direct debit (IBAN)', badge: 'SEPA', group: 'bank', countries: EEA, fields: ['accountName', 'iban'] },
  { id: 'ideal', name: 'iDEAL', tagline: 'Pay with your Dutch bank', badge: 'iDEAL', group: 'bank', countries: ['NL'], fields: ['bank'] },
  { id: 'bancontact', name: 'Bancontact', tagline: 'Belgian bank card scheme', badge: 'Bancontact', group: 'bank', countries: ['BE'], fields: [] },
  { id: 'blik', name: 'BLIK', tagline: 'Pay with a BLIK code from your Polish bank app', badge: 'BLIK', group: 'bank', countries: ['PL'], fields: [] },
  { id: 'klarna', name: 'Klarna', tagline: 'Pay now or in instalments', badge: 'Klarna', group: 'local', countries: ['SE', 'NO', 'DK', 'FI', 'DE', 'NL', 'AT', 'BE', 'ES', 'IT', 'PL', 'GB', 'US', 'AU'], fields: ['email'] },
  { id: 'upi', name: 'UPI', tagline: 'Unified Payments Interface (India)', badge: 'UPI', group: 'local', countries: ['IN'], fields: ['upiId'] },
  { id: 'alipay', name: 'Alipay', tagline: 'Alipay wallet', badge: 'Alipay', group: 'local', countries: ['CN', 'HK', 'MO'], fields: [] },
  { id: 'wechat_pay', name: 'WeChat Pay', tagline: 'WeChat Pay wallet', badge: 'WeChat', group: 'local', countries: ['CN'], fields: [] },
  { id: 'paynow', name: 'PayNow', tagline: 'PayNow transfer (Singapore)', badge: 'PayNow', group: 'local', countries: ['SG'], fields: ['phone'] },
  { id: 'pix', name: 'Pix', tagline: 'Instant payment (Brazil)', badge: 'Pix', group: 'local', countries: ['BR'], fields: ['pixKey'] },
  { id: 'boleto', name: 'Boleto Bancário', tagline: 'Bank slip, paid in any Brazilian bank', badge: 'Boleto', group: 'local', countries: ['BR'], fields: [] },
  { id: 'mercadopago', name: 'Mercado Pago', tagline: 'Mercado Pago wallet', badge: 'Mercado Pago', group: 'local', countries: ['AR', 'BR', 'MX', 'CL', 'CO', 'PE', 'UY'], fields: ['email'] },
  { id: 'mada', name: 'mada', tagline: 'Saudi debit card network', badge: 'mada', group: 'card', countries: ['SA'], fields: ['cardName', 'cardNumber', 'expiry', 'cvv'] },
  { id: 'fawry', name: 'Fawry', tagline: 'Pay at any Fawry outlet or with the app', badge: 'Fawry', group: 'local', countries: ['EG'], fields: ['phone'] },
];

export function gatewayInfo(id) {
  return PAYMENT_GATEWAYS.find((g) => g.id === id) || { id, name: id || 'Payment', tagline: '', badge: 'PAY', group: 'local', countries: [], fields: [] };
}

/** Short value label for a coupon: "10% off" or "¥50 off". */
export function couponValueLabel(coupon) {
  if (!coupon) return '';
  return coupon.kind === 'percent' ? `${coupon.value}% off` : `¥${Number(coupon.value).toLocaleString('en-US')} off`;
}
