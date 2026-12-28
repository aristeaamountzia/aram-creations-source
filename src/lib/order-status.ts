export const ORDER_STATUSES = { pending: 'Νέα', waiting_payment: 'Αναμονή πληρωμής', paid: 'Πληρωμένη', shipped: 'Απεστάλη', delivered: 'Παραδόθηκε', cancelled: 'Ακυρωμένη' };
export type OrderStatus = keyof typeof ORDER_STATUSES;

const orderTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ['waiting_payment', 'paid', 'cancelled'],
  waiting_payment: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function allowedOrderTransitions(status: string, paymentMethod = ''): OrderStatus[] {
  const targets = Object.hasOwn(orderTransitions, status) ? orderTransitions[status as OrderStatus] : [];
  if (paymentMethod === 'stripe') return targets.filter(target => target !== 'paid');
  if (paymentMethod === 'cod' && (status === 'pending' || status === 'waiting_payment')) return [...targets, 'shipped'];
  return targets;
}
