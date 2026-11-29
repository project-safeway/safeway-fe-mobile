import { apiFinanceiro } from './api';
import { buscarTodasPaginas, extrairPagina } from '../utils/paginacao';

export const TAMANHO_PAGINA_FINANCEIRO = 30;
const TAMANHO_LOTE_AGREGACAO = 50;

/**
 * GET /api/v1/mensalidades (paginado)
 * @param {{ page?: number, size?: number, sort?: string, dataInicio?: string, dataFim?: string,
 *   status?: string[], alunoId?: string }} [params]
 */
export async function listarMensalidadesPaginadas({
  page = 0,
  size = TAMANHO_PAGINA_FINANCEIRO,
  sort = 'dataVencimento,desc',
  dataInicio,
  dataFim,
  status,
  alunoId,
} = {}) {
  const resposta = await apiFinanceiro.get('/api/v1/mensalidades', {
    page,
    size,
    sort,
    dataInicio,
    dataFim,
    status: Array.isArray(status) && status.length ? status : undefined,
    alunoId,
  });
  return extrairPagina(resposta, page);
}

/** GET /api/v1/mensalidades → percorre todas as páginas do filtro (usado em gráficos/agregações). */
export function listarMensalidades(filtros = {}) {
  return buscarTodasPaginas(
    (page, size) => listarMensalidadesPaginadas({ ...filtros, page, size }),
    { tamanhoPagina: TAMANHO_LOTE_AGREGACAO }
  );
}

/** PATCH /api/v1/mensalidades/pagar/{id} */
export function pagarMensalidade(id) {
  return apiFinanceiro.patch(`/api/v1/mensalidades/pagar/${id}`);
}

/** PATCH /api/v1/mensalidades/cancelar/{id} */
export function cancelarMensalidade(id) {
  return apiFinanceiro.patch(`/api/v1/mensalidades/cancelar/${id}`);
}

/** PATCH /api/v1/mensalidades/desconto/{id}?valorDesconto= */
export function aplicarDescontoMensalidade(id, valorDesconto) {
  return apiFinanceiro.patch(`/api/v1/mensalidades/desconto/${id}`, undefined, { valorDesconto });
}

/**
 * POST /api/v1/mensalidades/criar
 * @param {{ alunoId: string, valorMensalidade: number, dataVencimento: string,
 *   status: 'PENDENTE'|'ATRASADO'|'PAGO', valorPago: number|null, dataPagamento: string|null }} body
 */
export function criarMensalidade(body) {
  return apiFinanceiro.post('/api/v1/mensalidades/criar', body);
}

/**
 * GET /api/v1/pagamentos (paginado)
 * @param {{ page?: number, size?: number, sort?: string, dataInicio?: string, dataFim?: string,
 *   descricao?: string, valorMinimo?: number, valorMaximo?: number }} [params]
 */
export async function listarPagamentosPaginados({
  page = 0,
  size = TAMANHO_PAGINA_FINANCEIRO,
  sort = 'dataPagamento,desc',
  dataInicio,
  dataFim,
  descricao,
  valorMinimo,
  valorMaximo,
} = {}) {
  const resposta = await apiFinanceiro.get('/api/v1/pagamentos', {
    page,
    size,
    sort,
    dataInicio,
    dataFim,
    descricao,
    valorMinimo,
    valorMaximo,
  });
  return extrairPagina(resposta, page);
}

/** GET /api/v1/pagamentos → percorre todas as páginas do filtro (usado em gráficos/agregações). */
export function listarPagamentos(filtros = {}) {
  return buscarTodasPaginas(
    (page, size) => listarPagamentosPaginados({ ...filtros, page, size }),
    { tamanhoPagina: TAMANHO_LOTE_AGREGACAO }
  );
}

/** POST /api/v1/pagamentos/registrar — body: { dataPagamento, valorPagamento, descricao } */
export function registrarPagamento(body) {
  return apiFinanceiro.post('/api/v1/pagamentos/registrar', body);
}

/** PATCH /api/v1/pagamentos/{id} — body: { dataPagamento, valorPagamento, descricao } */
export function atualizarPagamento(id, body) {
  return apiFinanceiro.patch(`/api/v1/pagamentos/${id}`, body);
}

/** DELETE /api/v1/pagamentos/{id} */
export function excluirPagamento(id) {
  return apiFinanceiro.delete(`/api/v1/pagamentos/${id}`);
}
