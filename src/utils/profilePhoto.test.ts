import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROFILE_PHOTO_KEY,
  PROFILE_PHOTO_MAX_BYTES,
  clearStoredProfilePhoto,
  computeResizedDimensions,
  computeSquareCrop,
  estimateDataUrlBytes,
  getStoredProfilePhoto,
  initialsForName,
  isValidPhotoDataUrl,
  setStoredProfilePhoto,
  validateProfilePhotoFile,
  type ProfilePhotoStorage,
} from './profilePhoto';

const SAMPLE_DATA_URL = `data:image/jpeg;base64,${'A'.repeat(120)}`;

function fakeStorage(): ProfilePhotoStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

test('validateProfilePhotoFile accepts images and rejects bad files', () => {
  assert.equal(validateProfilePhotoFile({ type: 'image/jpeg', size: 2048 }).ok, true);
  assert.equal(validateProfilePhotoFile({ type: 'image/png', size: 99 }).ok, true);
  // Empty MIME (some Android camera captures) is left to the decoder.
  assert.equal(validateProfilePhotoFile({ type: '', size: 2048 }).ok, true);

  const notImage = validateProfilePhotoFile({ type: 'application/pdf', size: 2048 });
  assert.equal(notImage.ok, false);
  if (!notImage.ok) assert.match(notImage.error, /not an image/i);

  const tooLarge = validateProfilePhotoFile({
    type: 'image/jpeg',
    size: PROFILE_PHOTO_MAX_BYTES + 1,
  });
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) assert.match(tooLarge.error, /too large/i);

  assert.equal(validateProfilePhotoFile({ type: 'image/jpeg', size: 0 }).ok, false);
  assert.equal(validateProfilePhotoFile(null).ok, false);
  assert.equal(validateProfilePhotoFile(undefined).ok, false);
});

test('computeSquareCrop center-crops landscape and portrait images', () => {
  assert.deepEqual(computeSquareCrop(1000, 500), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(computeSquareCrop(400, 900), { sx: 0, sy: 250, size: 400 });
  assert.deepEqual(computeSquareCrop(256, 256), { sx: 0, sy: 0, size: 256 });
  assert.deepEqual(computeSquareCrop(0, 0), { sx: 0, sy: 0, size: 1 });
});

test('computeResizedDimensions caps the longest side at 256 by default', () => {
  assert.deepEqual(computeResizedDimensions(1024, 512), { width: 256, height: 128 });
  assert.deepEqual(computeResizedDimensions(100, 2000), { width: 13, height: 256 });
  // Small images are never upscaled.
  assert.deepEqual(computeResizedDimensions(120, 80), { width: 120, height: 80 });
  assert.deepEqual(computeResizedDimensions(800, 600, 400), { width: 400, height: 300 });
});

test('initialsForName builds a two-letter fallback', () => {
  assert.equal(initialsForName('Vel Kumar'), 'VK');
  assert.equal(initialsForName('vel'), 'V');
  assert.equal(initialsForName('  a  b  c '), 'AB');
  assert.equal(initialsForName(''), 'S');
  assert.equal(initialsForName(null), 'S');
  assert.equal(initialsForName(undefined), 'S');
});

test('data URL validation and size estimation', () => {
  assert.equal(isValidPhotoDataUrl(SAMPLE_DATA_URL), true);
  assert.equal(isValidPhotoDataUrl('https://example.com/a.jpg'), false);
  assert.equal(isValidPhotoDataUrl('data:image/jpeg;base64,AA'), false);
  assert.equal(isValidPhotoDataUrl(42), false);
  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
  assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAA='), 2);
  assert.equal(estimateDataUrlBytes('no-comma'), 0);
});

test('stored photo round-trips through injected storage', () => {
  const storage = fakeStorage();
  assert.equal(getStoredProfilePhoto(storage), '');
  assert.equal(setStoredProfilePhoto(SAMPLE_DATA_URL, storage), true);
  assert.equal(storage.map.get(PROFILE_PHOTO_KEY), SAMPLE_DATA_URL);
  assert.equal(getStoredProfilePhoto(storage), SAMPLE_DATA_URL);
  // Invalid values are refused / ignored rather than shown as a broken avatar.
  assert.equal(setStoredProfilePhoto('not-a-data-url', storage), false);
  storage.map.set(PROFILE_PHOTO_KEY, 'garbage');
  assert.equal(getStoredProfilePhoto(storage), '');
  clearStoredProfilePhoto(storage);
  assert.equal(storage.map.has(PROFILE_PHOTO_KEY), false);
  assert.equal(getStoredProfilePhoto(null), '');
  assert.equal(setStoredProfilePhoto(SAMPLE_DATA_URL, null), false);
});
