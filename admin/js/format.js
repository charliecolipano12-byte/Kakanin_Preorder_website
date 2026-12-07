export const PESO = '\u20B1';

export function peso(n) {
  return PESO + Math.round(Number(n) || 0).toLocaleString('en-PH');
}