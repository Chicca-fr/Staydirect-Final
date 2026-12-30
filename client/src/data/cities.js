/**
 * City options for search and listing forms.
 * Africa: the 54 countries and their main city (capital).
 */

export const AFRICAN_CITIES = [
  { country: 'Algeria', city: 'Algiers' },
  { country: 'Angola', city: 'Luanda' },
  { country: 'Benin', city: 'Porto-Novo' },
  { country: 'Botswana', city: 'Gaborone' },
  { country: 'Burkina Faso', city: 'Ouagadougou' },
  { country: 'Burundi', city: 'Gitega' },
  { country: 'Cabo Verde', city: 'Praia' },
  { country: 'Cameroon', city: 'Yaoundé' },
  { country: 'Central African Republic', city: 'Bangui' },
  { country: 'Chad', city: "N'Djamena" },
  { country: 'Comoros', city: 'Moroni' },
  { country: 'Democratic Republic of the Congo', city: 'Kinshasa' },
  { country: 'Republic of the Congo', city: 'Brazzaville' },
  { country: "Côte d'Ivoire", city: 'Yamoussoukro' },
  { country: 'Djibouti', city: 'Djibouti' },
  { country: 'Egypt', city: 'Cairo' },
  { country: 'Equatorial Guinea', city: 'Malabo' },
  { country: 'Eritrea', city: 'Asmara' },
  { country: 'Eswatini', city: 'Mbabane' },
  { country: 'Ethiopia', city: 'Addis Ababa' },
  { country: 'Gabon', city: 'Libreville' },
  { country: 'Gambia', city: 'Banjul' },
  { country: 'Ghana', city: 'Accra' },
  { country: 'Guinea', city: 'Conakry' },
  { country: 'Guinea-Bissau', city: 'Bissau' },
  { country: 'Kenya', city: 'Nairobi' },
  { country: 'Lesotho', city: 'Maseru' },
  { country: 'Liberia', city: 'Monrovia' },
  { country: 'Libya', city: 'Tripoli' },
  { country: 'Madagascar', city: 'Antananarivo' },
  { country: 'Malawi', city: 'Lilongwe' },
  { country: 'Mali', city: 'Bamako' },
  { country: 'Mauritania', city: 'Nouakchott' },
  { country: 'Mauritius', city: 'Port Louis' },
  { country: 'Morocco', city: 'Rabat' },
  { country: 'Mozambique', city: 'Maputo' },
  { country: 'Namibia', city: 'Windhoek' },
  { country: 'Niger', city: 'Niamey' },
  { country: 'Nigeria', city: 'Abuja' },
  { country: 'Rwanda', city: 'Kigali' },
  { country: 'São Tomé and Príncipe', city: 'São Tomé' },
  { country: 'Senegal', city: 'Dakar' },
  { country: 'Seychelles', city: 'Victoria' },
  { country: 'Sierra Leone', city: 'Freetown' },
  { country: 'Somalia', city: 'Mogadishu' },
  { country: 'South Africa', city: 'Pretoria' },
  { country: 'South Sudan', city: 'Juba' },
  { country: 'Sudan', city: 'Khartoum' },
  { country: 'Tanzania', city: 'Dodoma' },
  { country: 'Togo', city: 'Lomé' },
  { country: 'Tunisia', city: 'Tunis' },
  { country: 'Uganda', city: 'Kampala' },
  { country: 'Zambia', city: 'Lusaka' },
  { country: 'Zimbabwe', city: 'Harare' },
];

export const CHINA_CITIES = ['Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen', 'Hangzhou', 'Chengdu', 'Xiamen', 'Sanya'];

/** Major world cities — every city's prices are displayed in the local currency of its country. */
export const WORLD_CITIES = [
  { country: 'United States', city: 'New York' },
  { country: 'United Kingdom', city: 'London' },
  { country: 'France', city: 'Paris' },
  { country: 'Germany', city: 'Berlin' },
  { country: 'Spain', city: 'Madrid' },
  { country: 'Italy', city: 'Rome' },
  { country: 'Netherlands', city: 'Amsterdam' },
  { country: 'Switzerland', city: 'Zurich' },
  { country: 'Sweden', city: 'Stockholm' },
  { country: 'Norway', city: 'Oslo' },
  { country: 'Denmark', city: 'Copenhagen' },
  { country: 'Poland', city: 'Warsaw' },
  { country: 'Türkiye', city: 'Istanbul' },
  { country: 'Russia', city: 'Moscow' },
  { country: 'United Arab Emirates', city: 'Dubai' },
  { country: 'Saudi Arabia', city: 'Riyadh' },
  { country: 'India', city: 'Mumbai' },
  { country: 'Thailand', city: 'Bangkok' },
  { country: 'Singapore', city: 'Singapore' },
  { country: 'Indonesia', city: 'Jakarta' },
  { country: 'Malaysia', city: 'Kuala Lumpur' },
  { country: 'Japan', city: 'Tokyo' },
  { country: 'South Korea', city: 'Seoul' },
  { country: 'Australia', city: 'Sydney' },
  { country: 'New Zealand', city: 'Auckland' },
  { country: 'Canada', city: 'Toronto' },
  { country: 'Mexico', city: 'Mexico City' },
  { country: 'Brazil', city: 'São Paulo' },
  { country: 'Argentina', city: 'Buenos Aires' },
  { country: 'Pakistan', city: 'Karachi' },
  { country: 'Bangladesh', city: 'Dhaka' },
  { country: 'Vietnam', city: 'Hanoi' },
  { country: 'Philippines', city: 'Manila' },
  { country: 'Hong Kong, China', city: 'Hong Kong' },
];

export const CITY_GROUPS = [
  {
    label: 'Africa — 54 main cities',
    options: AFRICAN_CITIES.map((c) => ({ value: c.city, label: `${c.city}, ${c.country}` })),
  },
  {
    label: 'China',
    options: CHINA_CITIES.map((c) => ({ value: c, label: c })),
  },
  {
    label: 'World — major cities',
    options: WORLD_CITIES.map((c) => ({ value: c.city, label: `${c.city}, ${c.country}` })),
  },
];

/** All known city names (used to show a friendly label for the selected city). */
export const ALL_CITY_NAMES = [
  ...AFRICAN_CITIES.map((c) => c.city),
  ...CHINA_CITIES,
  ...WORLD_CITIES.map((c) => c.city),
];

/** Quick city links for the landing page. */
export const FEATURED_AFRICAN_CITIES = [
  'Nairobi',
  'Lagos',
  'Accra',
  'Cairo',
  'Cape Town',
  'Marrakech',
  'Kigali',
  'Addis Ababa',
];
