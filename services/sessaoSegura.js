import { requireOptionalNativeModule } from 'expo';

const CHAVE_ACCESS = 'safeway_access_token';
const CHAVE_REFRESH = 'safeway_refresh_token';

let adaptadorCustomizado = null;

function carregarSecureStore() {
  if (adaptadorCustomizado) return adaptadorCustomizado;
  if (!requireOptionalNativeModule('ExpoSecureStore')) return null;
  try {
    return require('expo-secure-store');
  } catch {
    return null;
  }
}

/** Permite injetar um storage em memória nos testes unitários. */
export function definirArmazenamentoSessao(adaptador) {
  adaptadorCustomizado = adaptador || null;
}

export async function salvarSessaoSegura({ accessToken, refreshToken } = {}) {
  const store = carregarSecureStore();
  if (!store) return false;
  try {
    if (accessToken) {
      await store.setItemAsync(CHAVE_ACCESS, accessToken);
    } else {
      await store.deleteItemAsync(CHAVE_ACCESS);
    }
    if (refreshToken) {
      await store.setItemAsync(CHAVE_REFRESH, refreshToken);
    } else {
      await store.deleteItemAsync(CHAVE_REFRESH);
    }
    return true;
  } catch {
    return false;
  }
}

export async function carregarSessaoSegura() {
  const store = carregarSecureStore();
  if (!store) return { accessToken: null, refreshToken: null };
  try {
    const [accessToken, refreshToken] = await Promise.all([
      store.getItemAsync(CHAVE_ACCESS),
      store.getItemAsync(CHAVE_REFRESH),
    ]);
    return {
      accessToken: accessToken || null,
      refreshToken: refreshToken || null,
    };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

export async function limparSessaoSegura() {
  const store = carregarSecureStore();
  if (!store) return false;
  try {
    await Promise.all([
      store.deleteItemAsync(CHAVE_ACCESS),
      store.deleteItemAsync(CHAVE_REFRESH),
    ]);
    return true;
  } catch {
    return false;
  }
}
