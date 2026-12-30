/**
 * Currency data for local-currency price display.
 * Keep in sync with server/src/currencies.js.
 *
 * - All listing prices are stored in base CNY (cents).
 * - Each stay is displayed in the local currency of the country its city belongs to.
 * - `rate` = units of the local currency per 1 CNY (indicative rates for the demo).
 */

export const BASE_CURRENCY = 'CNY';

export const CURRENCIES = {
  CNY: { name: 'Chinese yuan', symbol: '¥', rate: 1, decimals: 2 },
  USD: { name: 'US dollar', symbol: '$', rate: 0.14, decimals: 2 },
  EUR: { name: 'Euro', symbol: '€', rate: 0.128, decimals: 2 },
  GBP: { name: 'British pound', symbol: '£', rate: 0.109, decimals: 2 },
  JPY: { name: 'Japanese yen', symbol: '¥', rate: 20.5, decimals: 0 },
  KRW: { name: 'South Korean won', symbol: '₩', rate: 190, decimals: 0 },
  INR: { name: 'Indian rupee', symbol: '₹', rate: 11.8, decimals: 0 },
  HKD: { name: 'Hong Kong dollar', symbol: 'HK$', rate: 1.09, decimals: 2 },
  // The table continues below; the server's /api/intl/currencies response registers the full
  // live set (166 currencies) at runtime via setCurrencies().
  SGD: { name: 'Singapore dollar', symbol: 'S$', rate: 0.188, decimals: 2 },
  AUD: { name: 'Australian dollar', symbol: 'A$', rate: 0.215, decimals: 2 },
  NZD: { name: 'New Zealand dollar', symbol: 'NZ$', rate: 0.235, decimals: 2 },
  CAD: { name: 'Canadian dollar', symbol: 'C$', rate: 0.195, decimals: 2 },
  CHF: { name: 'Swiss franc', symbol: 'CHF', rate: 0.124, decimals: 2 },
  SEK: { name: 'Swedish krona', symbol: 'kr', rate: 1.47, decimals: 2 },
  NOK: { name: 'Norwegian krone', symbol: 'kr', rate: 1.5, decimals: 2 },
  DKK: { name: 'Danish krone', symbol: 'kr', rate: 0.955, decimals: 2 },
  PLN: { name: 'Polish złoty', symbol: 'zł', rate: 0.55, decimals: 2 },
  TRY: { name: 'Turkish lira', symbol: '₺', rate: 4.9, decimals: 0 },
  RUB: { name: 'Russian ruble', symbol: '₽', rate: 13.5, decimals: 0 },
  AED: { name: 'UAE dirham', symbol: 'AED', rate: 0.514, decimals: 2 },
  SAR: { name: 'Saudi riyal', symbol: 'SAR', rate: 0.525, decimals: 2 },
  THB: { name: 'Thai baht', symbol: '฿', rate: 4.8, decimals: 0 },
  IDR: { name: 'Indonesian rupiah', symbol: 'Rp', rate: 2230, decimals: 0 },
  MYR: { name: 'Malaysian ringgit', symbol: 'RM', rate: 0.62, decimals: 2 },
  MXN: { name: 'Mexican peso', symbol: 'MX$', rate: 2.6, decimals: 0 },
  BRL: { name: 'Brazilian real', symbol: 'R$', rate: 0.79, decimals: 2 },
  ARS: { name: 'Argentine peso', symbol: 'AR$', rate: 140, decimals: 0 },
  PKR: { name: 'Pakistani rupee', symbol: 'Rs', rate: 39, decimals: 0 },
  BDT: { name: 'Bangladeshi taka', symbol: '৳', rate: 16.8, decimals: 0 },
  VND: { name: 'Vietnamese đồng', symbol: '₫', rate: 3550, decimals: 0 },
  PHP: { name: 'Philippine peso', symbol: '₱', rate: 8.1, decimals: 0 },
  KES: { name: 'Kenyan shilling', symbol: 'KSh', rate: 18.2, decimals: 0 },
  NGN: { name: 'Nigerian naira', symbol: '₦', rate: 211, decimals: 0 },
  ZAR: { name: 'South African rand', symbol: 'R', rate: 2.56, decimals: 2 },
  MAD: { name: 'Moroccan dirham', symbol: 'DH', rate: 1.39, decimals: 2 },
  EGP: { name: 'Egyptian pound', symbol: 'E£', rate: 6.83, decimals: 0 },
  GHS: { name: 'Ghanaian cedi', symbol: 'GH₵', rate: 2.18, decimals: 0 },
  TZS: { name: 'Tanzanian shilling', symbol: 'TSh', rate: 366, decimals: 0 },
  UGX: { name: 'Ugandan shilling', symbol: 'USh', rate: 521, decimals: 0 },
  RWF: { name: 'Rwandan franc', symbol: 'FRw', rate: 190, decimals: 0 },
  ETB: { name: 'Ethiopian birr', symbol: 'Br', rate: 17.6, decimals: 0 },
  XOF: { name: 'West African CFA franc', symbol: 'CFA', rate: 84, decimals: 0 },
  XAF: { name: 'Central African CFA franc', symbol: 'FCFA', rate: 84, decimals: 0 },
  DZD: { name: 'Algerian dinar', symbol: 'DA', rate: 18.9, decimals: 0 },
  AOA: { name: 'Angolan kwanza', symbol: 'Kz', rate: 128, decimals: 0 },
  BWP: { name: 'Botswana pula', symbol: 'P', rate: 1.93, decimals: 2 },
  BIF: { name: 'Burundian franc', symbol: 'FBu', rate: 408, decimals: 0 },
  CVE: { name: 'Cape Verdean escudo', symbol: 'Esc', rate: 14.1, decimals: 0 },
  KMF: { name: 'Comorian franc', symbol: 'CF', rate: 63, decimals: 0 },
  CDF: { name: 'Congolese franc', symbol: 'FC', rate: 401, decimals: 0 },
  DJF: { name: 'Djiboutian franc', symbol: 'Fdj', rate: 25, decimals: 0 },
  ERN: { name: 'Eritrean nakfa', symbol: 'Nfk', rate: 2.11, decimals: 2 },
  SZL: { name: 'Eswatini lilangeni', symbol: 'E', rate: 2.56, decimals: 2 },
  GMD: { name: 'Gambian dalasi', symbol: 'D', rate: 9.86, decimals: 0 },
  GNF: { name: 'Guinean franc', symbol: 'FG', rate: 1211, decimals: 0 },
  LSL: { name: 'Lesotho loti', symbol: 'L', rate: 2.56, decimals: 2 },
  LRD: { name: 'Liberian dollar', symbol: 'L$', rate: 26.8, decimals: 0 },
  LYD: { name: 'Libyan dinar', symbol: 'LD', rate: 0.68, decimals: 2 },
  MGA: { name: 'Malagasy ariary', symbol: 'Ar', rate: 634, decimals: 0 },
  MWK: { name: 'Malawian kwacha', symbol: 'MK', rate: 245, decimals: 0 },
  MRU: { name: 'Mauritanian ouguiya', symbol: 'UM', rate: 5.6, decimals: 0 },
  MUR: { name: 'Mauritian rupee', symbol: 'Rs', rate: 6.5, decimals: 2 },
  MZN: { name: 'Mozambican metical', symbol: 'MT', rate: 9.0, decimals: 0 },
  NAD: { name: 'Namibian dollar', symbol: 'N$', rate: 2.56, decimals: 2 },
  SCR: { name: 'Seychellois rupee', symbol: 'SR', rate: 1.97, decimals: 2 },
  SLE: { name: 'Sierra Leonean leone', symbol: 'Le', rate: 3.17, decimals: 0 },
  SOS: { name: 'Somali shilling', symbol: 'Sh', rate: 80.4, decimals: 0 },
  SSP: { name: 'South Sudanese pound', symbol: 'SSP', rate: 183, decimals: 0 },
  SDG: { name: 'Sudanese pound', symbol: 'SDG', rate: 84.5, decimals: 0 },
  STN: { name: 'São Tomé dobra', symbol: 'Db', rate: 3.14, decimals: 2 },
  TND: { name: 'Tunisian dinar', symbol: 'DT', rate: 0.437, decimals: 2 },
  ZMW: { name: 'Zambian kwacha', symbol: 'ZK', rate: 3.8, decimals: 0 },
  ZWG: { name: 'Zimbabwe Gold', symbol: 'ZiG', rate: 3.66, decimals: 2 },
};

/**
 * Every supported city → { country, currency }.
 * The 54 African main cities, popular extra African cities used by listings, the Chinese cities,
 * and a set of major world cities so prices always show in the local currency of the state.
 */
export const CITY_INFO = {
  // --- Africa: 54 countries and their main cities ---
  Algiers: { country: 'Algeria', currency: 'DZD' },
  Luanda: { country: 'Angola', currency: 'AOA' },
  'Porto-Novo': { country: 'Benin', currency: 'XOF' },
  Gaborone: { country: 'Botswana', currency: 'BWP' },
  Ouagadougou: { country: 'Burkina Faso', currency: 'XOF' },
  Gitega: { country: 'Burundi', currency: 'BIF' },
  Praia: { country: 'Cabo Verde', currency: 'CVE' },
  Yaoundé: { country: 'Cameroon', currency: 'XAF' },
  Bangui: { country: 'Central African Republic', currency: 'XAF' },
  "N'Djamena": { country: 'Chad', currency: 'XAF' },
  Moroni: { country: 'Comoros', currency: 'KMF' },
  Kinshasa: { country: 'Democratic Republic of the Congo', currency: 'CDF' },
  Brazzaville: { country: 'Republic of the Congo', currency: 'XAF' },
  Yamoussoukro: { country: "Côte d'Ivoire", currency: 'XOF' },
  Djibouti: { country: 'Djibouti', currency: 'DJF' },
  Cairo: { country: 'Egypt', currency: 'EGP' },
  Malabo: { country: 'Equatorial Guinea', currency: 'XAF' },
  Asmara: { country: 'Eritrea', currency: 'ERN' },
  Mbabane: { country: 'Eswatini', currency: 'SZL' },
  'Addis Ababa': { country: 'Ethiopia', currency: 'ETB' },
  Libreville: { country: 'Gabon', currency: 'XAF' },
  Banjul: { country: 'Gambia', currency: 'GMD' },
  Accra: { country: 'Ghana', currency: 'GHS' },
  Conakry: { country: 'Guinea', currency: 'GNF' },
  Bissau: { country: 'Guinea-Bissau', currency: 'XOF' },
  Nairobi: { country: 'Kenya', currency: 'KES' },
  Maseru: { country: 'Lesotho', currency: 'LSL' },
  Monrovia: { country: 'Liberia', currency: 'LRD' },
  Tripoli: { country: 'Libya', currency: 'LYD' },
  Antananarivo: { country: 'Madagascar', currency: 'MGA' },
  Lilongwe: { country: 'Malawi', currency: 'MWK' },
  Bamako: { country: 'Mali', currency: 'XOF' },
  Nouakchott: { country: 'Mauritania', currency: 'MRU' },
  'Port Louis': { country: 'Mauritius', currency: 'MUR' },
  Rabat: { country: 'Morocco', currency: 'MAD' },
  Maputo: { country: 'Mozambique', currency: 'MZN' },
  Windhoek: { country: 'Namibia', currency: 'NAD' },
  Niamey: { country: 'Niger', currency: 'XOF' },
  Abuja: { country: 'Nigeria', currency: 'NGN' },
  Kigali: { country: 'Rwanda', currency: 'RWF' },
  'São Tomé': { country: 'São Tomé and Príncipe', currency: 'STN' },
  Dakar: { country: 'Senegal', currency: 'XOF' },
  Victoria: { country: 'Seychelles', currency: 'SCR' },
  Freetown: { country: 'Sierra Leone', currency: 'SLE' },
  Mogadishu: { country: 'Somalia', currency: 'SOS' },
  Pretoria: { country: 'South Africa', currency: 'ZAR' },
  Juba: { country: 'South Sudan', currency: 'SSP' },
  Khartoum: { country: 'Sudan', currency: 'SDG' },
  Dodoma: { country: 'Tanzania', currency: 'TZS' },
  Lomé: { country: 'Togo', currency: 'XOF' },
  Tunis: { country: 'Tunisia', currency: 'TND' },
  Kampala: { country: 'Uganda', currency: 'UGX' },
  Lusaka: { country: 'Zambia', currency: 'ZMW' },
  Harare: { country: 'Zimbabwe', currency: 'ZWG' },

  // --- Extra popular African cities used by listings ---
  Marrakech: { country: 'Morocco', currency: 'MAD' },
  'Cape Town': { country: 'South Africa', currency: 'ZAR' },
  Lagos: { country: 'Nigeria', currency: 'NGN' },

  // --- China ---
  Beijing: { country: 'China', currency: 'CNY' },
  Shanghai: { country: 'China', currency: 'CNY' },
  Guangzhou: { country: 'China', currency: 'CNY' },
  Shenzhen: { country: 'China', currency: 'CNY' },
  Hangzhou: { country: 'China', currency: 'CNY' },
  Chengdu: { country: 'China', currency: 'CNY' },
  Xiamen: { country: 'China', currency: 'CNY' },
  Sanya: { country: 'China', currency: 'CNY' },

  // --- Major world cities ---
  'New York': { country: 'United States', currency: 'USD' },
  London: { country: 'United Kingdom', currency: 'GBP' },
  Paris: { country: 'France', currency: 'EUR' },
  Berlin: { country: 'Germany', currency: 'EUR' },
  Madrid: { country: 'Spain', currency: 'EUR' },
  Rome: { country: 'Italy', currency: 'EUR' },
  Amsterdam: { country: 'Netherlands', currency: 'EUR' },
  Zurich: { country: 'Switzerland', currency: 'CHF' },
  Stockholm: { country: 'Sweden', currency: 'SEK' },
  Oslo: { country: 'Norway', currency: 'NOK' },
  Copenhagen: { country: 'Denmark', currency: 'DKK' },
  Warsaw: { country: 'Poland', currency: 'PLN' },
  Istanbul: { country: 'Türkiye', currency: 'TRY' },
  Moscow: { country: 'Russia', currency: 'RUB' },
  Dubai: { country: 'United Arab Emirates', currency: 'AED' },
  Riyadh: { country: 'Saudi Arabia', currency: 'SAR' },
  Mumbai: { country: 'India', currency: 'INR' },
  Bangkok: { country: 'Thailand', currency: 'THB' },
  Singapore: { country: 'Singapore', currency: 'SGD' },
  Jakarta: { country: 'Indonesia', currency: 'IDR' },
  'Kuala Lumpur': { country: 'Malaysia', currency: 'MYR' },
  Tokyo: { country: 'Japan', currency: 'JPY' },
  Seoul: { country: 'South Korea', currency: 'KRW' },
  Sydney: { country: 'Australia', currency: 'AUD' },
  Auckland: { country: 'New Zealand', currency: 'NZD' },
  Toronto: { country: 'Canada', currency: 'CAD' },
  'Mexico City': { country: 'Mexico', currency: 'MXN' },
  'São Paulo': { country: 'Brazil', currency: 'BRL' },
  'Buenos Aires': { country: 'Argentina', currency: 'ARS' },
  Karachi: { country: 'Pakistan', currency: 'PKR' },
  Dhaka: { country: 'Bangladesh', currency: 'BDT' },
  Hanoi: { country: 'Vietnam', currency: 'VND' },
  Manila: { country: 'Philippines', currency: 'PHP' },
  'Hong Kong': { country: 'Hong Kong, China', currency: 'HKD' },
};

/** Info for a city; unknown cities fall back to USD so a price is always shown in a real currency. */
export function cityInfo(city) {
  return CITY_INFO[city] || { country: 'United States', currency: 'USD' };
}

export function currencyForCity(city) {
  return cityInfo(city).currency;
}

/**
 * Registers the live currency table fetched from /api/intl/currencies (166 currencies with
 * their rates per 1 CNY). `money()`, `currencyMeta()` and the switchers all read from the same
 * mutable CURRENCIES map, so one call makes every price in the app work for every currency.
 */
export function setCurrencies(list) {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const item of list) {
    const code = String(item?.code || '').toUpperCase();
    const rate = Number(item?.rate);
    if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(rate) || rate <= 0) continue;
    CURRENCIES[code] = {
      name: item.name || CURRENCIES[code]?.name || code,
      symbol: item.symbol || CURRENCIES[code]?.symbol || code,
      rate,
      decimals: Number.isInteger(item.decimals) ? item.decimals : CURRENCIES[code]?.decimals ?? 2,
    };
    n += 1;
  }
  return n;
}

/** All registered currencies as [{ code, name, symbol, rate, decimals }] sorted by code. */
export function currencyList() {
  return Object.keys(CURRENCIES)
    .sort()
    .map((code) => ({ code, ...CURRENCIES[code] }));
}

export function currencyMeta(code) {
  return CURRENCIES[code] || CURRENCIES.USD;
}

/** Converts a base-CNY amount to the local currency (optionally with a snapshotted rate). */
export function convertFromCny(amountCny, code, rate = null) {
  const meta = currencyMeta(code);
  const r = rate ?? meta.rate;
  return Number(amountCny || 0) * r;
}

/** Formats a base-CNY amount in the given local currency (used in emails and server messages). */
export function formatLocal(amountCny, code, rate = null) {
  const meta = currencyMeta(code);
  const value = convertFromCny(amountCny, code, rate);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: CURRENCIES[code] ? code : 'USD',
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    })
      .format(value)
      .replace('CN¥', '¥');
  } catch {
    return `${meta.symbol} ${value.toFixed(meta.decimals)}`;
  }
}
