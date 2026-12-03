export const API_URL_STORAGE_KEY = 'lexit_api_base_url_v1';
export const DEFAULT_WEB_API_URL = 'http://127.0.0.1:8000';
export const DEFAULT_ANDROID_API_URL = 'http://10.0.2.2:8000';

export function isCapacitorNative(win = globalThis.window) {
  try {
    return Boolean(win?.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function normalizeServerUrl(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (!parsed.hostname) {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function resolveInitialApiBaseUrl({
  envUrl = '',
  mobileEnvUrl = '',
  isNative = false,
  storage = globalThis.localStorage,
} = {}) {
  try {
    const stored = storage?.getItem?.(API_URL_STORAGE_KEY);
    const normalizedStored = normalizeServerUrl(stored);
    if (normalizedStored) {
      return normalizedStored;
    }
  } catch {
    // ignore storage access errors
  }

  if (isNative) {
    return normalizeServerUrl(mobileEnvUrl) || DEFAULT_ANDROID_API_URL;
  }

  return normalizeServerUrl(envUrl) || DEFAULT_WEB_API_URL;
}

export function persistApiBaseUrl(url, storage = globalThis.localStorage) {
  const normalized = normalizeServerUrl(url);
  if (!normalized) return '';
  try {
    storage?.setItem?.(API_URL_STORAGE_KEY, normalized);
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function resetPersistedApiBaseUrl(storage = globalThis.localStorage) {
  try {
    storage?.removeItem?.(API_URL_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function downloadHtmlFallback(filename, htmlString) {
  const safeName = String(filename || 'LexIT_Document.html').trim() || 'LexIT_Document.html';
  const blob = new Blob([String(htmlString || '')], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}
