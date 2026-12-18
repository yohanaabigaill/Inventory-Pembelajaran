const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const SESSION_EXPIRED_KEY = 'auth_session_expired';
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

const AUTH_STORAGE_KEYS = [
  'auth_token',
  'user_id',
  'user_role',
  'user_email',
  'user_name',
  'user_phone',
  'role',
];

function getActiveAuthStorage() {
  if (typeof window === 'undefined') return null;
  if (sessionStorage.getItem('auth_token')) return sessionStorage;
  if (localStorage.getItem('auth_token')) return localStorage;
  return null;
}

export function getAuthToken() {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token');
}

export function getAuthItem(key) {
  const storage = getActiveAuthStorage();
  if (storage) return storage.getItem(key);
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(key) || localStorage.getItem(key);
}

export function markSessionExpired() {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(SESSION_EXPIRED_KEY, '1');
}

export function hasSessionExpiredFlag() {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1';
}

export function clearSessionExpiredFlag() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SESSION_EXPIRED_KEY);
}

export function setAuthSession(token, user = {}, rememberMe = false) {
  if (typeof window === 'undefined') return;
  clearAuthSession();
  clearSessionExpiredFlag();

  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem('auth_token', token);
  if (user.role) storage.setItem('user_role', user.role);
  if (user.email) storage.setItem('user_email', user.email);
  storage.setItem('user_name', user.nama || '');
  if (user.id !== undefined && user.id !== null) {
    storage.setItem('user_id', String(user.id));
  }
  if (user.no_hp) {
    storage.setItem('user_phone', user.no_hp);
  }
}

export function updateAuthUser(user = {}) {
  const storage = getActiveAuthStorage();
  if (!storage) return;

  if (user.role !== undefined) storage.setItem('user_role', user.role || '');
  if (user.email !== undefined) storage.setItem('user_email', user.email || '');
  if (user.nama !== undefined) storage.setItem('user_name', user.nama || '');
  if (user.id !== undefined && user.id !== null) {
    storage.setItem('user_id', String(user.id));
  }
  if (user.no_hp !== undefined) {
    if (user.no_hp) {
      storage.setItem('user_phone', user.no_hp);
    } else {
      storage.removeItem('user_phone');
    }
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  for (const key of AUTH_STORAGE_KEYS) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
}

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function isTokenValid(token) {
  const payload = parseJwtPayload(token);
  if (!payload || !payload.exp || !payload.role) return false;
  return payload.exp * 1000 > Date.now();
}

export async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    const err = new Error('Tidak dapat terhubung ke server backend. Pastikan server sedang berjalan.');
    err.status = 0;
    throw err;
  }

  let data = null;
  let invalidJsonResponse = false;
  if (response.status !== 204) {
    const rawText = await response.text();
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        invalidJsonResponse = true;
      }
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token && !path.startsWith('/api/auth/login')) {
      markSessionExpired();
      clearAuthSession();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
      }
    }
    const err = new Error(data?.message || 'Terjadi kesalahan pada permintaan ke server.');
    err.status = response.status;
    err.field = data?.field;
    err.data = data;
    throw err;
  }

  if (invalidJsonResponse) {
    const err = new Error('Respons server tidak valid (bukan JSON). Pastikan server backend berjalan.');
    err.status = response.status;
    throw err;
  }

  return data;
}

export async function addOrderItemsToKeranjang(items = []) {
  const addedIds = [];
  const failedItems = [];
  for (const item of items) {
    const modulId = Number(item?.modul_id ?? item?.id);
    const jumlah = Math.max(1, Number(item?.qty ?? item?.jumlah ?? 1));
    const nama = item?.nama || item?.judul_modul || `Modul #${modulId}`;
    if (!Number.isInteger(modulId) || modulId <= 0) continue;
    try {
      await apiRequest('/api/keranjang', {
        method: 'POST',
        body: JSON.stringify({ modul_id: modulId, jumlah }),
      });
      addedIds.push(modulId);
    } catch (err) {
      failedItems.push({
        modulId,
        nama,
        message: err?.message || 'Gagal menambahkan modul ke keranjang.',
      });
    }
  }
  return { addedIds, failedItems };
}
