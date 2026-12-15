import { moneyFromCents, moneyToCents } from './money';

export interface ShippingSettings {
  boxnowPrice: number;
  boxnowFreeThreshold: number;
  courierPrice: number;
  courierFreeThreshold: number;
  customNotes?: string;
}

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  boxnowPrice: 2.5, boxnowFreeThreshold: 45,
  courierPrice: 4, courierFreeThreshold: 50, customNotes: ''
};

/** Remaining amount in cents, or null when the method has no free-shipping threshold. */
export function freeShippingRemaining(subtotalCents: number, threshold: number): number | null {
  const thresholdCents = moneyToCents(threshold);
  if (!Number.isFinite(thresholdCents) || thresholdCents <= 0) return null;
  return Math.max(0, thresholdCents - subtotalCents);
}

export function normalizeShippingSettings(raw?: Partial<ShippingSettings> | null): ShippingSettings {
  const amount = (value: unknown, fallback: number) => {
    const cents = moneyToCents(value);
    return Number.isSafeInteger(cents) && cents >= 0 ? moneyFromCents(cents) : fallback;
  };
  return {
    boxnowPrice: amount(raw?.boxnowPrice, DEFAULT_SHIPPING_SETTINGS.boxnowPrice),
    boxnowFreeThreshold: amount(raw?.boxnowFreeThreshold, DEFAULT_SHIPPING_SETTINGS.boxnowFreeThreshold),
    courierPrice: amount(raw?.courierPrice, DEFAULT_SHIPPING_SETTINGS.courierPrice),
    courierFreeThreshold: amount(raw?.courierFreeThreshold, DEFAULT_SHIPPING_SETTINGS.courierFreeThreshold),
    customNotes: String(raw?.customNotes || '')
  };
}
