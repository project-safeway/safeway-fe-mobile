import { apiCore } from './api';

let ultimoPushToken = null;

export function obterUltimoPushToken() {
  return ultimoPushToken;
}

/**
 * POST /users/me/push-token — registra o Expo Push Token do aparelho atual na core-api.
 * @param {{ token: string, platform?: string | null }} dados
 */
export async function registrarPushToken({ token, platform } = {}) {
  const limpo = String(token || '').trim();
  if (!limpo) return null;
  await apiCore.post('/users/me/push-token', {
    token: limpo,
    ...(platform ? { platform } : {}),
  });
  ultimoPushToken = limpo;
  return limpo;
}

/**
 * DELETE /users/me/push-token — desativa o token do aparelho ao encerrar a sessão.
 * @param {string | null} [token]
 */
export async function removerPushToken(token = ultimoPushToken) {
  const alvo = String(token || '').trim();
  ultimoPushToken = null;
  if (!alvo) return;
  await apiCore.delete('/users/me/push-token', { token: alvo });
}
