import { ORDER_STATUSES, allowedOrderTransitions, type OrderStatus } from '../src/lib/order-status';
export { ORDER_STATUSES, allowedOrderTransitions, type OrderStatus } from '../src/lib/order-status';
import acsLocations from '../src/data/acs-lockers.json';
import boxLocations from '../src/data/boxnow-lockers.json';
import type { Locker } from '../src/lib/locker';
import { inventoryStock, isAvailableForSale, isArchivedJewelry } from '../src/lib/stock-edit';
import { moneyFromCents, moneyToCents } from '../src/lib/money';
export class OrderError extends Error {
  constructor(message: string, public status = 400, public code?: string) { super(message); }
}
const locations = { 'acs-locker': new Map(acsLocations.map(row => [row.id, row])), boxnow: new Map(boxLocations.map(row => [row.id, row])) };
const shipping = { 'acs-locker': { cents: 400, free: 5000 }, boxnow: { cents: 250, free: 4500 }, courier: { cents: 400, free: 5000 } };
const field = (value: unknown, max: number, required = false) => {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) throw new OrderError('Έλεγξε τα στοιχεία επικοινωνίας και αποστολής.');
  return value.trim();
};
export function normalizeOrder(raw: any) {
  if (!raw || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(raw.requestId || '') || raw.website) throw new OrderError('Μη έγκυρο αίτημα παραγγελίας.');
  if (typeof raw.expectedTotal !== 'number' || !Number.isFinite(raw.expectedTotal) || raw.expectedTotal <= 0) throw new OrderError('Μη έγκυρο σύνολο παραγγελίας.');
  const expectedTotalCents = moneyToCents(raw.expectedTotal);
  if (!Number.isSafeInteger(expectedTotalCents) || expectedTotalCents <= 0) throw new OrderError('Μη έγκυρο σύνολο παραγγελίας.');
  if (!['boxnow', 'acs-locker'].includes(raw.shippingMethod) || !['iris', 'bank', 'stripe'].includes(raw.paymentMethod)) throw new OrderError('Επίλεξε θυρίδα BOX NOW ή ACS Smart Locker και πληρωμή με κάρτα (Stripe), IRIS ή κατάθεση.');
  if (!Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > 20) throw new OrderError('Επίλεξε από 1 έως 20 διαφορετικά προϊόντα.');
  const ids = new Set<string>();
  const items = raw.items.map((item: any) => {
    if (typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(item.id) || ids.has(item.id) || !Number.isInteger(item.quantity) || item.quantity !== 1) throw new OrderError('Μη έγκυρα προϊόντα ή ποσότητες.');
    ids.add(item.id);
    return { id: item.id as string, quantity: item.quantity as number, customInscription: field(item.customInscription ?? '', 300) };
  });
  let locker: Locker | undefined;
  if (raw.shippingMethod === 'boxnow' || raw.shippingMethod === 'acs-locker') {
    locker = locations[raw.shippingMethod as keyof typeof locations].get(raw.locker?.id);
    if (!locker) throw new OrderError('Επίλεξε έγκυρη θυρίδα αποστολής.', 400, 'LOCKER_REQUIRED');
  }
  const c = { ...raw.customer, ...(locker ? { address: locker.address, city: locker.city, postalCode: locker.postalCode } : {}) };
  const customer = { name: field(c.name, 100, true), email: field(c.email, 254, true), phone: field(c.phone, 30, true), address: field(c.address ?? '', 250, true), city: field(c.city ?? '', 100, true), postalCode: field(c.postalCode ?? '', 20), notes: field(c.notes ?? '', 1000) };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) || customer.phone.replace(/\D/g, '').length < 8) throw new OrderError('Συμπλήρωσε έγκυρο email και τηλέφωνο.');
  return { requestId: raw.requestId as string, expectedTotalCents, items, customer, ...(locker ? { locker } : {}), shippingMethod: raw.shippingMethod as keyof typeof shipping, paymentMethod: raw.paymentMethod as string };
}
export function priceOrder(input: ReturnType<typeof normalizeOrder>, catalog: Array<any | null>, customShipping?: { boxnow?: { cents: number; free: number }; courier?: { cents: number; free: number } }) {
  let subtotalCents = 0;
  const items = input.items.map((requested, index) => {
    const product = catalog[index];
    const stock = inventoryStock(product || {});
    const isReservedByCurrent = Boolean(product?.checkoutReservations?.[input.requestId]);
    const hasOtherReservation = product?.status === 'Κρατημένο' && Object.entries(product?.checkoutReservations || {}).some(([resId, q]) => resId !== input.requestId && Number(q) > 0);
    if (!product || isArchivedJewelry(product) || (!isReservedByCurrent && !isAvailableForSale(product)) || hasOtherReservation || !Number.isInteger(stock) || (!isReservedByCurrent && stock < requested.quantity)) throw new OrderError(`Το προϊόν «${product?.name || product?.title || requested.id}» δεν είναι διαθέσιμο στην ποσότητα που επέλεξες.`, 409);
    const cents = moneyToCents(product.price);
    if (!Number.isFinite(cents) || cents <= 0) throw new OrderError('Ένα προϊόν δεν έχει έγκυρη τιμή. Επικοινώνησε μαζί μας.', 409);
    subtotalCents += cents * requested.quantity;
    if (!Number.isSafeInteger(subtotalCents)) throw new OrderError('Το σύνολο προϊόντων δεν μπορεί να υπολογιστεί με ασφάλεια.', 409);
    const titleEn = typeof product.titleEn === 'string' ? product.titleEn.trim().slice(0, 160) : '';
    return { ...requested, name: String(product.name || product.title || 'Χειροποίητη δημιουργία'), ...(titleEn ? { titleEn } : {}), price: moneyFromCents(cents), imageUrl: String(product.imageUrl || product.src || '') };
  });
  const activeShipping = {
    boxnow: customShipping?.boxnow || shipping.boxnow,
    courier: customShipping?.courier || shipping.courier,
  };
  const option = activeShipping[input.shippingMethod === 'acs-locker' ? 'courier' : input.shippingMethod];
  const shippingCents = option.free > 0 && subtotalCents >= option.free ? 0 : option.cents;
  const totalCents = subtotalCents + shippingCents;
  if (!Number.isSafeInteger(totalCents)) throw new OrderError('Το σύνολο παραγγελίας δεν μπορεί να υπολογιστεί με ασφάλεια.', 409);
  return { items, subtotal: moneyFromCents(subtotalCents), shippingCost: moneyFromCents(shippingCents), total: moneyFromCents(totalCents) };
}
export function nextStatus(previous: string, next: string, paymentMethod = '') {
  if (!Object.hasOwn(ORDER_STATUSES, next) ||
      (previous !== next && !allowedOrderTransitions(previous, paymentMethod).includes(next as OrderStatus))) {
    throw new OrderError('Αυτή η αλλαγή κατάστασης δεν επιτρέπεται.', 409);
  }
}
