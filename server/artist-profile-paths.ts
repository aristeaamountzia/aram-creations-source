export const ARTIST_PROFILE_PATH = 'artistProfiles/public';

export function isArtistCvKey(value: unknown): value is string {
  return typeof value === 'string' && /^artist-profile\/cv\/[\da-f-]{36}\.pdf$/.test(value);
}
