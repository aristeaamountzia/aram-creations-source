(() => {
  function showUnavailablePhoto(event) {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const frame = image.closest('.public-photo');
    const fallback = frame?.querySelector('[data-photo-unavailable]');
    if (!fallback) return;
    const original = image.dataset.originalSrc;
    if (original) {
      delete image.dataset.originalSrc;
      image.closest('picture')?.querySelectorAll('source').forEach(source => source.remove());
      image.removeAttribute('srcset');
      image.src = original;
      return;
    }
    image.closest('picture')?.setAttribute('hidden', '');
    image.hidden = true;
    fallback.hidden = false;
  }

  document.addEventListener('error', showUnavailablePhoto, true);
  // An eager image may fail before this deferred script has loaded.
  for (const image of document.querySelectorAll('.public-photo img')) {
    if (image.complete && !image.naturalWidth) showUnavailablePhoto({ target: image });
  }
})();
