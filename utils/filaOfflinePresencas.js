/**
 * Lógica pura da fila offline de presenças + adaptador de persistência em disco via `expo-file-system`.
 *
 * Cada item na fila tem o formato:
 * `{ chamadaId: string, alunoId: string, statusApi: 'PRESENT'|'ABSENT'|'DELIVERED', atualizadoEm: number }`
 */

/** Erros de conexão/timeout no `services/api.js` chegam com `status === 0` (ou sem status numérico). */
export function ehErroDeRede(erro) {
  if (!erro) return false;
  if (erro.status === 0) return true;
  if (typeof erro.status === 'number' && erro.status >= 400) return false;
  return erro.name === 'TypeError' || erro.name === 'AbortError' || /conexão|network|timeout|demorou/i.test(String(erro.message || ''));
}

/**
 * Insere ou atualiza a pendência do aluno na chamada, mantendo apenas o status mais recente por (chamadaId, alunoId).
 * @param {Array<{ chamadaId: string, alunoId: string, statusApi: string, atualizadoEm: number }>} fila
 * @param {{ chamadaId: string, alunoId: string, statusApi: string, atualizadoEm?: number }} item
 */
export function mesclarPendencia(fila = [], item) {
  const atual = Array.isArray(fila) ? fila : [];
  if (!item?.chamadaId || !item?.alunoId || !item?.statusApi) return atual;
  const registro = {
    chamadaId: String(item.chamadaId),
    alunoId: String(item.alunoId),
    statusApi: item.statusApi,
    atualizadoEm: item.atualizadoEm ?? Date.now(),
  };
  const filtrada = atual.filter(
    (p) => !(p.chamadaId === registro.chamadaId && p.alunoId === registro.alunoId)
  );
  return [...filtrada, registro];
}

/** Remove todas as pendências pertencentes à chamada informada. */
export function removerPendenciasDaChamada(fila = [], chamadaId) {
  return (Array.isArray(fila) ? fila : []).filter((p) => p.chamadaId !== String(chamadaId));
}

/**
 * Agrupa a fila por `chamadaId` no formato aceito por `PUT /attendances/{id}/presences`:
 * `[{ chamadaId, presencas: { [alunoId]: 'PRESENT'|'ABSENT'|'DELIVERED' }, total }]`.
 */
export function agruparPendenciasPorChamada(fila = []) {
  const mapa = new Map();
  for (const item of Array.isArray(fila) ? fila : []) {
    if (!item?.chamadaId || !item?.alunoId || !item?.statusApi) continue;
    const grupo = mapa.get(item.chamadaId) || {};
    grupo[item.alunoId] = item.statusApi;
    mapa.set(item.chamadaId, grupo);
  }
  return [...mapa.entries()].map(([chamadaId, presencas]) => ({
    chamadaId,
    presencas,
    total: Object.keys(presencas).length,
  }));
}

/**
 * Drena a fila agrupada por chamada usando `enviarFn(chamadaId, presencas)`.
 * Erros de rede mantêm os itens na fila; erros 4xx descartam apenas a chamada rejeitada para não travar a fila.
 * @returns {Promise<{ restante: Array, sincronizados: number, erroRede: boolean }>}
 */
export async function drenarFilaOffline(fila = [], enviarFn) {
  const grupos = agruparPendenciasPorChamada(fila);
  if (!grupos.length) return { restante: [], sincronizados: 0, erroRede: false };

  let restante = [...fila];
  let sincronizados = 0;
  let erroRede = false;

  for (const grupo of grupos) {
    try {
      await enviarFn(grupo.chamadaId, grupo.presencas);
      restante = removerPendenciasDaChamada(restante, grupo.chamadaId);
      sincronizados += grupo.total;
    } catch (erro) {
      if (ehErroDeRede(erro)) {
        erroRede = true;
        break;
      }
      // Erro definitivo (400/404/409 — ex.: chamada já encerrada no servidor): limpa para não travar sincronizações futuras.
      restante = removerPendenciasDaChamada(restante, grupo.chamadaId);
    }
  }

  return { restante, sincronizados, erroRede };
}
