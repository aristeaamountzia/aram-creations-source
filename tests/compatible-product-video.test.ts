import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny';

test('the compatible product video retains a decodable picture, audio and full duration', async () => {
  const bytes = await readFile(new URL('../public/assets/compatible/geranium-process-h264.mp4', import.meta.url));
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    assert.ok(video);
    assert.equal(await video.getCodec(), 'avc');
    assert.equal(await video.getDisplayWidth(), 720);
    assert.equal(await video.getDisplayHeight(), 1280);
    assert.equal(await audio?.getCodec(), 'aac');
    const duration = await input.computeDuration();
    assert.ok(duration > 34 && duration < 36);
  } finally { input.dispose(); }
});
