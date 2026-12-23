import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../public/aram-hero-scenes/', import.meta.url);
const source = readFileSync(new URL('scene-language.js', root), 'utf8');

test('both scene documents initialize language before animation scripts', () => {
  for (const [file, languageScript, animation] of [
    ['index.html', 'src="/aram-hero-scenes/scene-language.js"', 'src="/aram-hero-scenes/motion.js"'],
    ['portfolio/index.html', 'src="/aram-hero-scenes/scene-language.js"', 'src="/aram-hero-scenes/portfolio/scene.js"'],
  ]) {
    const html = readFileSync(new URL(file, root), 'utf8');
    assert.ok(html.indexOf(languageScript) > html.indexOf('</main>'));
    assert.ok(html.indexOf(animation) > html.indexOf(languageScript));
    assert.doesNotMatch(html, /(?:src|href)="(?:\.\.\/)?(?:stage\.css|preview\.css|scene-language\.js|motion\.js|materials\.js|guitar\.js|scene\.js|media\/front\.webp|poster\.webp|fresh-uv\.webp|logo\.webp)"/);
  }
});

test('English initial and subsequent sound/progress labels translate without a frame delay; Greek stays Greek', () => {
  for (const locale of ['en', 'el']) {
    let callback: (() => void) | undefined;
    const attrs: Record<string, string> = { 'aria-label': 'Ενεργοποίηση ήχου' };
    const sound = { childNodes: [{ nodeType: 3, nodeValue: 'Ενεργοποίηση ήχου' }], getAttribute: (a: string) => attrs[a], setAttribute: (a: string, v: string) => { attrs[a] = v; } };
    const progressAttrs: Record<string, string> = { 'aria-label': 'Πορεία της δημιουργίας' };
    const progress = { childNodes: [], getAttribute: (a: string) => progressAttrs[a], setAttribute: (a: string, v: string) => { progressAttrs[a] = v; } };
    const doc = { documentElement: { lang: locale }, title: '', body: {}, getElementById: () => ({}), querySelector: () => null, querySelectorAll: () => [sound, progress] };
    class Observer { constructor(cb: () => void) { callback = cb; } observe() {} }
    const context: Record<string, any> = { document: doc, location: { search: '' }, URLSearchParams, MutationObserver: Observer };
    runInNewContext(source, context);
    assert.equal(context.aramSceneProgress(locale, 'guitar', 1, 5.9, 44, 'ελληνικά'), locale === 'en' ? 'White primer · 5 of 44 seconds' : 'ελληνικά');
    assert.equal(context.aramSceneProgress(locale, 'orchid', 2, 8.5, 38, 'ελληνικά'), locale === 'en' ? 'Clear resin · 8 seconds' : 'ελληνικά');
    assert.equal(attrs['aria-label'], locale === 'en' ? 'Enable sound' : 'Ενεργοποίηση ήχου');
    assert.equal(progressAttrs['aria-label'], locale === 'en' ? 'Creation progress' : 'Πορεία της δημιουργίας');
    if (locale === 'en') {
      attrs['aria-label'] = 'Σίγαση';
      callback!();
      assert.equal(attrs['aria-label'], 'Mute');
    } else assert.equal(callback, undefined);
  }
});
