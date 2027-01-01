/**
 * Profile photo helpers (AI StudyMate v7, part B).
 *
 * The photo is stored ONLY in localStorage on this device:
 * `updateUserSettings` in AppContext does not accept a `photoURL` patch, and
 * the Firestore profile writer truncates `photoURL` to 500 characters, so a
 * JPEG data URL cannot round-trip through the cloud profile. Components read
 * the stored photo and listen for PROFILE_PHOTO_EVENT (same tab) plus the
 * native `storage` event (other tabs) to refresh avatars live.
 */

export const PROFILE_PHOTO_KEY = 'studymate-profile-photo';
export const PROFILE_PHOTO_EVENT = 'studymate-profile-photo-changed';

/** Avatars are center-cropped square and resized to at most this many px. */
export const PROFILE_PHOTO_MAX_PX = 256;
/** Reject source files larger than this before decoding (10 MB). */
export const PROFILE_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/** JPEG quality used when re-encoding the resized avatar. */
export const PROFILE_PHOTO_JPEG_QUALITY = 0.85;

export interface ProfilePhotoFileLike {
  type: string;
  size: number;
  name?: string;
}

export type ProfilePhotoValidation =
  | { ok: true }
  | { ok: false; error: string };

/** Pure validation for a picked/captured file. */
export function validateProfilePhotoFile(
  file: ProfilePhotoFileLike | null | undefined
): ProfilePhotoValidation {
  if (!file) return { ok: false, error: 'No image was selected. Please try again.' };
  // Some Android camera captures report an empty MIME type; accept those and
  // let the decoder be the judge. A non-empty non-image type is rejected.
  if (file.type && !file.type.startsWith('image/')) {
    return {
      ok: false,
      error: 'That file is not an image. Please choose a JPG or PNG photo.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'That image looks empty. Please choose another photo.' };
  }
  if (file.size > PROFILE_PHOTO_MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `That image is too large (${mb} MB). Please choose a photo under 10 MB.`,
    };
  }
  return { ok: true };
}

/** Center square crop rectangle for a source image of the given size. */
export function computeSquareCrop(
  width: number,
  height: number
): { sx: number; sy: number; size: number } {
  const w = Math.max(1, Math.floor(width) || 1);
  const h = Math.max(1, Math.floor(height) || 1);
  const size = Math.min(w, h);
  return {
    sx: Math.floor((w - size) / 2),
    sy: Math.floor((h - size) / 2),
    size,
  };
}

/** Aspect-preserving resize so the longest side is at most `maxPx`. */
export function computeResizedDimensions(
  width: number,
  height: number,
  maxPx: number = PROFILE_PHOTO_MAX_PX
): { width: number; height: number } {
  const w = Math.max(1, Math.floor(width) || 1);
  const h = Math.max(1, Math.floor(height) || 1);
  const cap = Math.max(1, Math.floor(maxPx) || PROFILE_PHOTO_MAX_PX);
  const scale = Math.min(1, cap / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Fallback avatar initials, e.g. "Vel Kumar" -> "VK", "" -> "S". */
export function initialsForName(name: string | null | undefined): string {
  const initials = (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || 'S';
}

export function isValidPhotoDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('data:image/') &&
    value.includes(';base64,') &&
    value.length > 32
  );
}

/** Approximate decoded byte size of a base64 data URL. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return 0;
  const base64 = dataUrl.slice(comma + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export interface ProfilePhotoStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): ProfilePhotoStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function announceProfilePhotoChanged(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(PROFILE_PHOTO_EVENT));
    }
  } catch {
    // Non-browser environment (tests): nothing to announce to.
  }
}

/** Read the stored avatar data URL, or '' when none/invalid/unavailable. */
export function getStoredProfilePhoto(
  storage: ProfilePhotoStorage | null = defaultStorage()
): string {
  try {
    const value = storage?.getItem(PROFILE_PHOTO_KEY) ?? '';
    return isValidPhotoDataUrl(value) ? value : '';
  } catch {
    return '';
  }
}

/** Persist an avatar data URL and notify listeners in this tab. */
export function setStoredProfilePhoto(
  dataUrl: string,
  storage: ProfilePhotoStorage | null = defaultStorage()
): boolean {
  if (!isValidPhotoDataUrl(dataUrl) || !storage) return false;
  try {
    storage.setItem(PROFILE_PHOTO_KEY, dataUrl);
  } catch {
    return false; // quota exceeded etc. — caller shows an error
  }
  announceProfilePhotoChanged();
  return true;
}

/** Remove the stored avatar and notify listeners in this tab. */
export function clearStoredProfilePhoto(
  storage: ProfilePhotoStorage | null = defaultStorage()
): void {
  try {
    storage?.removeItem(PROFILE_PHOTO_KEY);
  } catch {
    // ignore — the in-memory state is cleared by the caller regardless
  }
  announceProfilePhotoChanged();
}

/**
 * Decode an image file, center-crop it square, resize to <=256px and return
 * a JPEG data URL. DOM-only; throws with a user-readable message on failure.
 */
export async function fileToProfilePhotoDataUrl(file: File): Promise<string> {
  const validation = validateProfilePhotoFile(file);
  if (!validation.ok) throw new Error(validation.error);

  let source: ImageBitmap | HTMLImageElement;
  let objectUrl = '';
  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      source = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () =>
          reject(new Error('That image could not be read. Please try another photo.'));
        img.src = objectUrl;
      });
    }
  } catch (err) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (err instanceof Error && err.message.includes('could not be read')) throw err;
    throw new Error('That image could not be read. Please try a JPG or PNG photo.');
  }

  try {
    const srcWidth = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const srcHeight = 'naturalHeight' in source ? source.naturalHeight : source.height;
    if (!srcWidth || !srcHeight) {
      throw new Error('That image could not be read. Please try another photo.');
    }
    const crop = computeSquareCrop(srcWidth, srcHeight);
    const target = Math.min(PROFILE_PHOTO_MAX_PX, crop.size);
    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Photo processing is not supported on this device.');
    // JPEG has no transparency: paint a white backdrop first (PNG logos etc.).
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(source, crop.sx, crop.sy, crop.size, crop.size, 0, 0, target, target);
    const dataUrl = canvas.toDataURL('image/jpeg', PROFILE_PHOTO_JPEG_QUALITY);
    if (!isValidPhotoDataUrl(dataUrl)) {
      throw new Error('That image could not be processed. Please try another photo.');
    }
    return dataUrl;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if ('close' in source && typeof source.close === 'function') source.close();
  }
}
