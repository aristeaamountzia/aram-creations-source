import assert from 'node:assert/strict';
import test from 'node:test';
import { wixImageFitUrl } from '../src/lib/wix-image-url';

test('Wix-hosted public raster images get a bounded WebP fit URL', () => {
  assert.equal(
    wixImageFitUrl('https://static.wixstatic.com/media/artwork~mv2.png'),
    'https://static.wixstatic.com/media/artwork~mv2.png/v1/fit/w_760,h_760/file.webp',
  );
});

test('Wix image fitting preserves query parameters and honors a valid requested size', () => {
  assert.equal(
    wixImageFitUrl('https://static.wixstatic.com/media/artwork.jpg?token=public', 1200),
    'https://static.wixstatic.com/media/artwork.jpg/v1/fit/w_1200,h_1200/file.webp?token=public',
  );
});

test('non-Wix URLs, existing transformations, animation and invalid sizes remain unchanged', () => {
  const untouched = [
    'https://firebasestorage.googleapis.com/v0/b/catalog/o/art.jpg',
    'https://images.example.com/art.png',
    'https://static.wixstatic.com/media/art.gif',
    'https://static.wixstatic.com/media/art.svg',
    'https://static.wixstatic.com/media/art.jpg/v1/fill/w_300,h_300/file.jpg',
    'http://static.wixstatic.com/media/art.jpg',
  ];
  for (const url of untouched) assert.equal(wixImageFitUrl(url), url);
  assert.equal(wixImageFitUrl('https://static.wixstatic.com/media/art.png', 5001), 'https://static.wixstatic.com/media/art.png');
});
