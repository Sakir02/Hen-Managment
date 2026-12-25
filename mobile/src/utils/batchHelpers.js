import * as ImageManipulator from 'expo-image-manipulator';

export const MAX_BATCH_PHOTOS = 10;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function generateClientRequestId() {
  return `mob_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Restricts weight text input to valid non-negative decimal numbers (up to 3 decimal places).
 */
export function sanitizeWeightInput(raw) {
  const cleaned = String(raw || '').replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length === 1) return parts[0];
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 3)}`;
}

export function parsePositiveWeight(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 1000) / 1000;
}

export function formatKg(value) {
  const num = Number(value);
  return (Number.isFinite(num) ? num : 0).toFixed(3);
}

/**
 * Summarizes an array of weight strings into count, summed weight, valid weight list, and invalid indices.
 */
export function summarizeWeights(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const validWeights = [];
  const invalidIndices = [];
  let totalWeight = 0;

  list.forEach((raw, idx) => {
    const parsed = parsePositiveWeight(raw);
    if (parsed === null) {
      invalidIndices.push(idx);
    } else {
      validWeights.push(parsed);
      totalWeight += parsed;
    }
  });

  return {
    count: validWeights.length,
    totalWeight: Math.round(totalWeight * 1000) / 1000,
    validWeights,
    invalidIndices,
    hasBlankOrInvalid: invalidIndices.length > 0,
  };
}

/**
 * Compresses and caps resolution (max 1280px longest edge) while preserving readability.
 */
export async function compressBatchPhoto(asset, idx = 0) {
  const actions = [];
  const w = asset?.width || 0;
  const h = asset?.height || 0;
  if (w > 1280 || h > 1280) {
    if (w >= h) {
      actions.push({ resize: { width: 1280 } });
    } else {
      actions.push({ resize: { height: 1280 } });
    }
  }

  const result = await ImageManipulator.manipulateAsync(asset.uri, actions, {
    compress: 0.75,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
    mimeType: 'image/jpeg',
    name: `batch_${Date.now()}_${idx}.jpg`,
  };
}
