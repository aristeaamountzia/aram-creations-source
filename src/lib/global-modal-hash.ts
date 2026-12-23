export function globalModalForHash(hash: string): 'terms' | 'privacy' | 'returns' | 'about' | 'contact' | null {
  if (hash === '#terms' || hash === '#privacy' || hash === '#returns') return hash.slice(1) as 'terms' | 'privacy' | 'returns';
  if (hash === '#about' || hash === '#artist-profile') return 'about';
  if (hash === '#contact') return 'contact';
  return null;
}
