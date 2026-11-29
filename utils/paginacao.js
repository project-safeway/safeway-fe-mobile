/**
 * Normaliza respostas paginadas do Spring Data (Page clássico, PagedModel ou array puro).
 * @template T
 * @param {any} resposta
 * @param {number} [paginaSolicitada=0]
 * @returns {{ itens: T[], pagina: number, totalPaginas: number, totalItens: number, temMais: boolean }}
 */
export function extrairPagina(resposta, paginaSolicitada = 0) {
  if (Array.isArray(resposta)) {
    return {
      itens: resposta,
      pagina: 0,
      totalPaginas: resposta.length > 0 ? 1 : 0,
      totalItens: resposta.length,
      temMais: false,
    };
  }

  const itens = Array.isArray(resposta?.content) ? resposta.content : [];
  const meta = resposta?.page && typeof resposta.page === 'object' ? resposta.page : resposta;
  const pagina = Number.isFinite(meta?.number) ? meta.number : paginaSolicitada;
  const totalPaginas = Number.isFinite(meta?.totalPages) ? meta.totalPages : itens.length > 0 ? pagina + 1 : 0;
  const totalItens = Number.isFinite(meta?.totalElements) ? meta.totalElements : itens.length;

  let temMais;
  if (typeof resposta?.last === 'boolean') {
    temMais = !resposta.last;
  } else {
    temMais = pagina + 1 < totalPaginas;
  }

  return { itens, pagina, totalPaginas, totalItens, temMais };
}

/**
 * Mescla páginas evitando duplicatas por ID quando itens se deslocam entre páginas.
 * @template T
 * @param {T[]} anteriores
 * @param {T[]} novos
 * @param {(item: T) => any} [obterChave]
 * @returns {T[]}
 */
export function mesclarSemDuplicatas(anteriores, novos, obterChave = (item) => item?.id) {
  const resultado = [...anteriores];
  const indices = new Map();
  resultado.forEach((item, idx) => {
    const chave = obterChave(item);
    if (chave !== undefined && chave !== null) indices.set(String(chave), idx);
  });

  for (const item of novos) {
    const chave = obterChave(item);
    const chaveStr = chave !== undefined && chave !== null ? String(chave) : null;
    if (chaveStr !== null && indices.has(chaveStr)) {
      resultado[indices.get(chaveStr)] = item;
    } else {
      if (chaveStr !== null) indices.set(chaveStr, resultado.length);
      resultado.push(item);
    }
  }
  return resultado;
}

/**
 * Percorre todas as páginas de um endpoint paginado sem truncar em limite fixo.
 * @template T
 * @param {(page: number, size: number) => Promise<{ itens: T[], temMais: boolean }>} buscarPagina
 * @param {{ tamanhoPagina?: number, maxPaginas?: number }} [opcoes]
 * @returns {Promise<T[]>}
 */
export async function buscarTodasPaginas(buscarPagina, { tamanhoPagina = 50, maxPaginas = 100 } = {}) {
  let acumulado = [];
  for (let page = 0; page < maxPaginas; page += 1) {
    const { itens, temMais } = await buscarPagina(page, tamanhoPagina);
    acumulado = mesclarSemDuplicatas(acumulado, itens);
    if (!temMais || itens.length === 0) break;
  }
  return acumulado;
}
