import { apiCore } from './api';
import { buscarTodasPaginas, extrairPagina } from '../utils/paginacao';

export const TAMANHO_PAGINA_CHAMADAS = 20;

/**
 * @typedef {Object} Chamada
 * @property {string} id
 * @property {Object} route
 * @property {'IN_PROGRESS'|'FINISHED'|'CANCELLED'} status
 * @property {string} createdAt
 * @property {{ studentId: string, studentName: string, schoolName: string, classroom: string,
 *   presence: 'PRESENT'|'ABSENT'|'DELIVERED', date: string }[]} presences
 */

/**
 * POST /routes/{routeId}/attendances — devolve a chamada em andamento, se já existir.
 * @returns {Promise<Chamada>}
 */
export function abrirChamada(routeId) {
  return apiCore.post(`/routes/${routeId}/attendances`);
}

/**
 * GET /routes/{routeId}/attendances (paginado)
 * @param {string} routeId
 * @param {{ page?: number, size?: number, sort?: string, status?: string }} [params]
 */
export async function listarChamadasPaginadas(
  routeId,
  { page = 0, size = TAMANHO_PAGINA_CHAMADAS, sort = 'createdAt,desc', status } = {}
) {
  const resposta = await apiCore.get(`/routes/${routeId}/attendances`, {
    page,
    size,
    sort,
    status: status || undefined,
  });
  return extrairPagina(resposta, page);
}

/**
 * GET /routes/{routeId}/attendances — percorre todas as páginas quando a lista completa for necessária.
 * @returns {Promise<Chamada[]>}
 */
export function listarChamadas(routeId, filtros = {}) {
  return buscarTodasPaginas(
    (page, size) => listarChamadasPaginadas(routeId, { ...filtros, page, size }),
    { tamanhoPagina: TAMANHO_PAGINA_CHAMADAS }
  );
}

/**
 * PUT /attendances/{id}/presences
 * @param {Record<string, 'PRESENT'|'ABSENT'|'DELIVERED'>} presencas studentId → status
 */
export function registrarPresencas(attendanceId, presencas) {
  return apiCore.put(`/attendances/${attendanceId}/presences`, presencas);
}

/**
 * POST /attendances/{id}/location — publica a última posição da van no Redis (TTL curto, sem histórico).
 * @param {string} attendanceId
 * @param {{ latitude: number, longitude: number, speedKmh?: number | null }} coords
 */
export function enviarLocalizacaoChamada(attendanceId, { latitude, longitude, speedKmh } = {}) {
  return apiCore.post(`/attendances/${attendanceId}/location`, {
    latitude,
    longitude,
    ...(Number.isFinite(speedKmh) && speedKmh >= 0 ? { speedKmh } : {}),
  });
}

/** POST /attendances/{id}/finish */
export function finalizarChamada(attendanceId) {
  return apiCore.post(`/attendances/${attendanceId}/finish`);
}

/** POST /attendances/{id}/cancel */
export function cancelarChamada(attendanceId) {
  return apiCore.post(`/attendances/${attendanceId}/cancel`);
}
