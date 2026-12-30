/**
 * Shared vocabulary for listing types, partner types and grades.
 * Keep this file in sync with client/src/constants.js.
 */

// Abode = a home, Villa = a luxurious home, Casa = a distinct home-style stay, Inn = a hotel.
export const PROPERTY_TYPES = ['abode', 'villa', 'casa', 'inn'];

export const TYPE_LABELS = {
  abode: 'Abode',
  villa: 'Villa',
  casa: 'Casa',
  inn: 'Inn',
};

// Which listing types each partner account may publish.
export const PARTNER_TYPE_TYPES = {
  abode: ['abode', 'villa', 'casa'],
  inn: ['inn'],
};

export const PARTNER_TYPE_LABELS = {
  abode: 'Abode host',
  inn: 'Inn partner',
};

// Official grades: 1 (Basic) .. 5 (Signature). Assigned only by platform admins.
export const GRADES = [1, 2, 3, 4, 5];

export const GRADE_NAMES = {
  1: 'Basic',
  2: 'Standard',
  3: 'Comfort',
  4: 'Premium',
  5: 'Signature',
};

export function isValidGrade(value) {
  return Number.isInteger(value) && GRADES.includes(value);
}
