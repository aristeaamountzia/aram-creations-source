import { usePublicLanguage } from "../lib/use-public-language";
import React, { useEffect, useState } from 'react';
import { compatibleVideoUrl, videoLink } from '../lib/video-links';

export function VideoPlayer({ url, title, poster, autoPlay = false, background = false, onError }: { url: string; title: string; poster?: string; autoPlay?: boolean; background?: boolean; onError?: () => void }) {
  const { t } = usePublicLanguage();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const link = videoLink(url);
  if (link) {
    const embed = new URL(link.embed);
    embed.searchParams.set('autoplay', autoPlay ? '1' : '0');
    if (link.provider === 'youtube') {
      embed.searchParams.set('playsinline', '1'); embed.searchParams.set('rel', '0');
      embed.searchParams.set('mute', background ? '1' : '0');
      if (background) { embed.searchParams.set('controls', '0'); embed.searchParams.set('loop', '1'); embed.searchParams.set('playlist', link.id); embed.searchParams.set('disablekb', '1'); }
    } else if (link.provider === 'vimeo' && background) { embed.searchParams.set('background', '1'); embed.searchParams.set('muted', '1'); embed.searchParams.set('loop', '1'); }
    return <iframe key={embed.href} src={embed.href} title={title} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen tabIndex={background ? -1 : undefined} aria-hidden={background || undefined} className={`h-full w-full border-0 ${background ? 'pointer-events-none' : ''}`} />;
  }
  if (failed && !background) {
    let safeLink = '';
    try { const parsed = new URL(url, typeof window === 'undefined' ? 'https://aramcreationsofficial.netlify.app' : window.location.origin); if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password) safeLink = parsed.href; } catch { /* Invalid links are not displayed. */ }
    return <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white bg-stone-900"><span>{t("Αυτό το βίντεο δεν μπορεί να αναπαραχθεί σε αυτό το πρόγραμμα περιήγησης.", "This video cannot play in this browser.")}</span>{safeLink && <a className="underline" href={safeLink} target="_blank" rel="noopener noreferrer">{t('Άνοιγμα αρχικού βίντεο', 'Open original video')}</a>}</div>;
  }
  return <video key={url} src={compatibleVideoUrl(url)} poster={poster} controls={!background} autoPlay={autoPlay} muted={background} loop={background} playsInline preload="metadata" referrerPolicy="no-referrer" onLoadedData={event => { if (!background && !event.currentTarget.videoWidth) { setFailed(true); onError?.(); } }} onError={() => {setFailed(true); onError?.();}} aria-hidden={background || undefined} className={`h-full w-full ${background ? 'object-cover' : 'object-contain'}`} />;
}
