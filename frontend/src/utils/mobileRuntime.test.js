import test from 'node:test';
import assert from 'node:assert/strict';
import {
  API_URL_STORAGE_KEY,
  DEFAULT_ANDROID_API_URL,
  DEFAULT_WEB_API_URL,
  isCapacitorNative,
  normalizeServerUrl,
  persistApiBaseUrl,
  resetPersistedApiBaseUrl,
  resolveInitialApiBaseUrl,
} from './mobileRuntime.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('isCapacitorNative detects Capacitor native platform safely', () => {
  assert.equal(isCapacitorNative(undefined), false);
  assert.equal(isCapacitorNative({}), false);
  assert.equal(isCapacitorNative({ Capacitor: { isNativePlatform: () => false } }), false);
  assert.equal(isCapacitorNative({ Capacitor: { isNativePlatform: () => true } }), true);
});

test('normalizeServerUrl cleans trailing slashes, prepends http for bare IP, and rejects unsafe schemes', () => {
  assert.equal(normalizeServerUrl('http://10.0.2.2:8000/'), 'http://10.0.2.2:8000');
  assert.equal(normalizeServerUrl('https://api.lexit.vn/v1///'), 'https://api.lexit.vn/v1');
  assert.equal(normalizeServerUrl('192.168.1.15:8000'), 'http://192.168.1.15:8000');
  assert.equal(normalizeServerUrl('javascript:alert(1)'), '');
  assert.equal(normalizeServerUrl('ftp://192.168.1.15:8000'), '');
  assert.equal(normalizeServerUrl('   '), '');
});

test('resolveInitialApiBaseUrl picks persisted URL, Android Emulator default, or Web default', () => {
  const store = createMemoryStorage();

  assert.equal(
    resolveInitialApiBaseUrl({ isNative: false, storage: store }),
    DEFAULT_WEB_API_URL
  );
  assert.equal(
    resolveInitialApiBaseUrl({ isNative: true, storage: store }),
    DEFAULT_ANDROID_API_URL
  );
  assert.equal(
    resolveInitialApiBaseUrl({
      isNative: true,
      mobileEnvUrl: 'http://192.168.1.20:8000/',
      storage: store,
    }),
    'http://192.168.1.20:8000'
  );

  const saved = persistApiBaseUrl('192.168.1.99:8000/', store);
  assert.equal(saved, 'http://192.168.1.99:8000');
  assert.equal(store.getItem(API_URL_STORAGE_KEY), 'http://192.168.1.99:8000');
  assert.equal(
    resolveInitialApiBaseUrl({ isNative: true, storage: store }),
    'http://192.168.1.99:8000'
  );

  resetPersistedApiBaseUrl(store);
  assert.equal(store.getItem(API_URL_STORAGE_KEY), null);
  assert.equal(
    resolveInitialApiBaseUrl({ isNative: true, storage: store }),
    DEFAULT_ANDROID_API_URL
  );
});
