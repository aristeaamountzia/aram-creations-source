export interface Locker { id: string; name: string; address: string; city: string; postalCode: string }

export function validLocker(value: unknown): value is Locker {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return ['id', 'name', 'address', 'city'].every(key => typeof row[key] === 'string' && row[key].trim().length > 0 && row[key].length <= 250)
    && typeof row.postalCode === 'string' && /^\d{5}$/.test(row.postalCode);
}

export function boxNowSelection(data: any): Locker | null {
  if (!data || !['string','number'].includes(typeof data.boxnowLockerId)) return null;
  const row = { id: String(data.boxnowLockerId), name: data.boxnowLockerName, address: data.boxnowLockerAddressLine1,
    city: data.boxnowLockerAddressLine2, postalCode: String(data.boxnowLockerPostalCode || '').replace(/\s/g, '') };
  return validLocker(row) ? row : null;
}

export const lockerLabel = (row: Locker) => `${row.name} · ${row.address}, ${row.city} ${row.postalCode} · ID ${row.id}`;
