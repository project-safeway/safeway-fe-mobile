import Constants from 'expo-constants';
import { router } from 'expo-router';

const PORTA_CORE = 8080;
const PORTA_FINANCEIRO = 8081;
const TEMPO_LIMITE_MS = 15000;

let token = null;
let renovadorSessao = null;

export function definirToken(novoToken) {
  token = novoToken;
}

/** Registra o callback de renovação automática (injetado por `services/auth.js`). */
export function definirRenovadorSessao(fn) {
  renovadorSessao = typeof fn === 'function' ? fn : null;
}

/** JWT do login, repassado à API da IA (ela valida com a mesma chave pública do core). */
export const obterToken = () => token;

export class ErroApi extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

const SERVICOS = {
  core: { chaveUrl: 'coreUrl', porta: PORTA_CORE },
  financial: { chaveUrl: 'financialUrl', porta: PORTA_FINANCEIRO },
};

const textoNaoVazio = (valor) => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

export function resolverBaseUrl(servico) {
  const api = Constants.expoConfig?.extra?.api;
  const config = SERVICOS[servico];
  if (!config) return null;

  const urlExplicita = textoNaoVazio(api?.[config.chaveUrl]);
  if (urlExplicita) return urlExplicita.replace(/\/+$/, '');

  const ip = textoNaoVazio(api?.host);
  return ip ? `http://${ip}:${config.porta}` : null;
}

function montarQuery(query) {
  const partes = Object.entries(query || {})
    .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
    .flatMap(([chave, valor]) => (Array.isArray(valor) ? valor : [valor]).map((v) => [chave, v]))
    .map(([chave, valor]) => `${encodeURIComponent(chave)}=${encodeURIComponent(valor)}`);
  return partes.length ? `?${partes.join('&')}` : '';
}

/** O core responde erros em texto puro; a API financeira e o Spring respondem JSON com `message`. */
function detalheDoErro(texto) {
  try {
    const json = JSON.parse(texto);
    return json?.message || json?.error || '';
  } catch {
    return texto || '';
  }
}

function mensagemDeErro(status, detalhe) {
  if (/coordinates|address could not be found/i.test(detalhe)) {
    return 'Não foi possível localizar o endereço no mapa. Confira rua, número, bairro, cidade e CEP.';
  }
  if (status === 401) return 'E-mail ou senha inválidos.';
  if (status === 404) return 'Registro não encontrado.';
  if (status === 409) return 'E-mail ou placa já cadastrados.';
  if (status >= 500) return 'Erro no servidor. Tente novamente em instantes.';
  return detalhe || `A API respondeu com erro ${status}.`;
}

async function requisicao(
  servico,
  caminho,
  { method = 'GET', body, query, autenticado = true, binario = false, _tentouRenovar = false } = {}
) {
  const baseUrl = resolverBaseUrl(servico);
  if (!baseUrl) {
    throw new ErroApi(
      'Configure CORE_API_URL/FINANCIAL_API_URL (ou API_HOST para rede local) no .env e reinicie o Expo.',
      0
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEMPO_LIMITE_MS);
  const multipart = body instanceof FormData;
  let response;
  try {
    response = await fetch(`${baseUrl}${caminho}${montarQuery(query)}`, {
      method,
      headers: {
        Accept: binario ? 'image/jpeg, image/png' : 'application/json',
        ...(body !== undefined && !multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(autenticado && token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? (multipart ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal,
    });
  } catch (erro) {
    console.warn(`[api] ${method} ${caminho} → falha no envio`, erro?.name, erro?.message);
    if (controller.signal.aborted) {
      throw new ErroApi('O tempo limite de 15 segundos foi excedido. Tente novamente.', 0);
    }
    throw new ErroApi(
      `Não foi possível conectar ao servidor em ${baseUrl}. Confira se o back-end está ativo e a conexão está disponível.`,
      0
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.ok && binario) {
    return new Uint8Array(await response.arrayBuffer());
  }

  const texto = await response.text();

  if (!response.ok) {
    console.warn(`[api] ${method} ${caminho} → ${response.status}`, texto.slice(0, 300));
    if (response.status === 401 && autenticado && !_tentouRenovar && renovadorSessao) {
      const renovou = await renovadorSessao().catch(() => false);
      if (renovou) {
        return requisicao(servico, caminho, {
          method,
          body,
          query,
          autenticado,
          binario,
          _tentouRenovar: true,
        });
      }
    }
    if (response.status === 401 && autenticado && servico === 'financial') {
      throw new ErroApi(
        'A API financeira recusou o login. Ela precisa usar o mesmo par de chaves RSA da API core.',
        401
      );
    }
    if (response.status === 401 && autenticado) {
      definirToken(null);
      router.replace('/login');
      throw new ErroApi('Sua sessão expirou. Entre novamente.', 401);
    }
    throw new ErroApi(mensagemDeErro(response.status, detalheDoErro(texto)), response.status);
  }

  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

const cliente = (servico) => ({
  get: (caminho, query, opcoes) => requisicao(servico, caminho, { query, ...opcoes }),
  getBinario: (caminho) => requisicao(servico, caminho, { binario: true }),
  post: (caminho, body, opcoes) => requisicao(servico, caminho, { method: 'POST', body, ...opcoes }),
  put: (caminho, body) => requisicao(servico, caminho, { method: 'PUT', body }),
  patch: (caminho, body, query) => requisicao(servico, caminho, { method: 'PATCH', body, query }),
  delete: (caminho, query) => requisicao(servico, caminho, { method: 'DELETE', query }),
});

/** API core (Java/Spring): usuários, alunos, escolas, itinerários e chamadas. */
export const apiCore = cliente('core');

/** API financeira: mensalidades e pagamentos (despesas). */
export const apiFinanceiro = cliente('financial');
