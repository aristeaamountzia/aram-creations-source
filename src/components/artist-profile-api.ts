export type Profile = { biography: string; biographyEn?: string; cvName: string; hasCv: boolean };

export async function readProfile(signal?: AbortSignal): Promise<Profile> {
  const response = await fetch('/api/artist-profile', { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Δεν φορτώθηκε η παρουσίαση.');
  return data;
}
