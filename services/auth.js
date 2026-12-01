import { apiCore, definirRenovadorSessao, definirToken, obterToken } from './api';
import { obterUltimoPushToken, removerPushToken } from './pushToken';
import { carregarSessaoSegura, limparSessaoSegura, salvarSessaoSegura } from './sessaoSegura';
import { extrairRoleDoJwt, tokenJwtExpirado } from '../utils/responsavel';

let refreshTokenAtual = null;
let renovacaoEmAndamento = null;

/**
 * POST /auth/login
 * @returns {Promise<{ accessToken: string, expiresIn: number, username: string, userId: string,
 *   transportId: string, refreshToken?: string, refreshExpiresIn?: number }>}
 */
export async function entrar(email, password) {
  const resposta = await apiCore.post('/auth/login', { email, password }, { autenticado: false });
  definirToken(resposta.accessToken);
  refreshTokenAtual = resposta.refreshToken || null;
  await salvarSessaoSegura({
    accessToken: resposta.accessToken,
    refreshToken: refreshTokenAtual,
  });
  return resposta;
}

/**
 * POST /auth/refresh — renova o accessToken usando o refreshToken persistido (single-flight).
 * @returns {Promise<boolean>}
 */
export async function renovarSessao() {
  if (renovacaoEmAndamento) return renovacaoEmAndamento;

  renovacaoEmAndamento = (async () => {
    let rt = refreshTokenAtual;
    if (!rt) {
      const salva = await carregarSessaoSegura();
      rt = salva.refreshToken;
      refreshTokenAtual = rt;
    }
    if (!rt) return false;

    try {
      const resposta = await apiCore.post(
        '/auth/refresh',
        { refreshToken: rt },
        { autenticado: false }
      );
      if (!resposta?.accessToken) return false;

      definirToken(resposta.accessToken);
      refreshTokenAtual = resposta.refreshToken || rt;
      await salvarSessaoSegura({
        accessToken: resposta.accessToken,
        refreshToken: refreshTokenAtual,
      });
      return true;
    } catch (erro) {
      if (erro?.status === 401 || erro?.status === 403) {
        refreshTokenAtual = null;
        definirToken(null);
        await limparSessaoSegura();
      }
      return false;
    }
  })().finally(() => {
    renovacaoEmAndamento = null;
  });

  return renovacaoEmAndamento;
}

/**
 * Restaura a sessão criptografada ao abrir o app, renovando o JWT se estiver expirado.
 * @returns {Promise<{ autenticado: boolean, role: string | null }>}
 */
export async function restaurarSessao() {
  const { accessToken, refreshToken } = await carregarSessaoSegura();
  refreshTokenAtual = refreshToken;

  if (accessToken && !tokenJwtExpirado(accessToken)) {
    definirToken(accessToken);
    return { autenticado: true, role: extrairRoleDoJwt(accessToken) };
  }

  if (refreshToken) {
    const renovou = await renovarSessao();
    if (renovou) {
      return { autenticado: true, role: extrairRoleDoJwt(obterToken()) };
    }
  }

  return { autenticado: false, role: null };
}

/**
 * POST /auth/register
 * @param {{ name: string, email: string, password: string, phoneNumber: string,
 *   transport: { licensePlate: string, model: string, capacity: number } }} body
 */
export function cadastrar(body) {
  return apiCore.post('/auth/register', body, { autenticado: false });
}

/** POST /auth/forgot-password — solicita um código de 6 dígitos para recuperação de senha. */
export function solicitarRecuperacaoSenha(email) {
  return apiCore.post('/auth/forgot-password', { email }, { autenticado: false });
}

/**
 * POST /auth/reset-password — valida o código e redefine a senha do motorista.
 * @param {{ email: string, code: string, newPassword: string }} body
 */
export function redefinirSenha(body) {
  return apiCore.post('/auth/reset-password', body, { autenticado: false });
}

export function sair() {
  if (obterToken() && obterUltimoPushToken()) {
    removerPushToken().catch(() => {});
  }
  const rt = refreshTokenAtual;
  refreshTokenAtual = null;
  definirToken(null);
  limparSessaoSegura().catch(() => {});
  if (rt) {
    apiCore.post('/auth/logout', { refreshToken: rt }, { autenticado: false }).catch(() => {});
  }
}

definirRenovadorSessao(renovarSessao);
