import Constants from 'expo-constants';
import { router } from 'expo-router';
import { t } from '../i18n/traduzir';
import { ErroApi, definirToken, obterToken } from './api';
import { obterDashboardMock, responderMock } from './iaMock';

/**
 * Ações devolvidas pela ia-api (ver CONTRATO-IA.md na pasta raiz dos repositórios).
 *
 * @typedef {Object} AcaoMarcarPresenca a API já gravou na core-api; o app só reflete na tela
 * @property {'MARCAR_PRESENCA'} tipo
 * @property {string} alunoId
 * @property {string} nomeAluno
 * @property {'PRESENTE'|'AUSENTE'|'ENTREGUE'} status
 *
 * @typedef {Object} AcaoEnviarMensagem rascunho: nada foi enviado; o motorista confirma no WhatsApp
 * @property {'ENVIAR_MENSAGEM_RESPONSAVEL'} tipo
 * @property {'ATRASO_GERAL'|'ATRASO_ALUNO'} motivo
 * @property {string} alunoId
 * @property {string} nomeAluno
 * @property {string} responsavelNome
 * @property {string} telefone só dígitos, com DDI 55
 * @property {string} mensagem
 *
 * @typedef {Object} Posto
 * @property {string} revenda
 * @property {string} bandeira
 * @property {string} endereco
 * @property {string} bairro
 * @property {string} municipio
 * @property {number} precoVenda
 *
 * @typedef {Object} AcaoSugerirPostos
 * @property {'SUGERIR_POSTOS'} tipo
 * @property {string} produto
 * @property {string} municipio
 * @property {string} dataColeta "AAAA-MM-DD"
 * @property {Posto[]} postos
 *
 * @typedef {AcaoMarcarPresenca|AcaoEnviarMensagem|AcaoSugerirPostos} AcaoIA
 */

/**
 * @typedef {Object} RespostaIA
 * @property {string} conversaId
 * @property {string} resposta texto curto, próprio para leitura em voz alta
 * @property {AcaoIA[]} acoes
 */

// O modelo pode encadear várias ferramentas (core-api, preços) antes de responder.
const TEMPO_LIMITE_IA_MS = 60000;

const apiUrl = () => {
  const url = Constants.expoConfig?.extra?.ia?.apiUrl;
  return typeof url === 'string' && url ? url : null;
};

export const usandoMockIA = () => !apiUrl();

/**
 * POST /ia/mensagens — com `Authorization: Bearer` (JWT da core-api).
 * @param {{ conversaId: string|null, texto: string, itinerarioId: string|null,
 *           localizacao: { latitude: number, longitude: number } | null }} body
 * @param {Object} contextoLocal dados das telas, usados só pelo mock (a API real consulta a core-api)
 * @returns {Promise<RespostaIA>}
 */
export async function enviarMensagem(body, contextoLocal) {
  const url = apiUrl();
  if (!url) {
    console.log('[mock] POST /ia/mensagens', body);
    return responderMock(body, contextoLocal);
  }

  const token = obterToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEMPO_LIMITE_IA_MS);
  let response;
  try {
    response = await fetch(`${url}/ia/mensagens`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (erro) {
    throw new ErroApi(
      erro.name === 'AbortError' ? t('assistente:erros.demorou') : t('assistente:erros.semConexao'),
      0
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    definirToken(null);
    router.replace('/login');
    throw new ErroApi(t('assistente:erros.sessaoExpirada'), 401);
  }
  if (!response.ok) {
    throw new ErroApi(
      data?.detail || t('assistente:erros.apiRespondeu', { status: response.status }),
      response.status
    );
  }

  return {
    conversaId: data.conversaId ?? body.conversaId,
    resposta: data.resposta ?? '',
    acoes: Array.isArray(data.acoes) ? data.acoes : [],
  };
}

/**
 * GET /ia/dashboard/insights — agrega o dataset da ANP (precos_combustiveis) e retorna 03 insights gerados por IA.
 * @param {{ municipio?: string, produto?: string, forcar?: boolean }} [params]
 */
export async function buscarDashboardIA({ municipio = 'São Paulo', produto = 'GASOLINA', forcar = false } = {}) {
  const url = apiUrl();
  if (!url) {
    console.log('[mock] GET /ia/dashboard/insights', { municipio, produto, forcar });
    return obterDashboardMock({ municipio, produto });
  }

  const query = new URLSearchParams({
    municipio,
    produto,
    ...(forcar ? { forcar: 'true' } : {}),
  }).toString();

  const token = obterToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEMPO_LIMITE_IA_MS);
  let response;
  try {
    response = await fetch(`${url}/ia/dashboard/insights?${query}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
  } catch (erro) {
    throw new ErroApi(
      erro.name === 'AbortError' ? t('assistente:erros.demorou') : t('assistente:erros.semConexao'),
      0
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    definirToken(null);
    router.replace('/login');
    throw new ErroApi(t('assistente:erros.sessaoExpirada'), 401);
  }
  if (!response.ok) {
    throw new ErroApi(
      data?.detail || t('assistente:erros.apiRespondeu', { status: response.status }),
      response.status
    );
  }

  return data;
}
