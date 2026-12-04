import { brToISO, isoToBR, parseMoney } from './formatters';
import { t } from '../i18n/traduzir';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Monta uma data DD/MM/AAAA no mês atual para o dia de vencimento do aluno,
 * ajustando para o último dia do mês quando necessário (ex.: dia 31 em fevereiro).
 * @param {number} dia
 * @param {Date} [base]
 */
export function sugerirVencimentoPorDia(dia, base = new Date()) {
  const numeroDia = Number(dia);
  if (!Number.isInteger(numeroDia) || numeroDia < 1 || numeroDia > 31) return '';
  const ano = base.getFullYear();
  const mes = base.getMonth();
  const ultimoDia = new Date(ano, mes + 1, 0).getDate();
  const diaAjustado = Math.min(numeroDia, ultimoDia);
  return isoToBR(`${ano}-${pad(mes + 1)}-${pad(diaAjustado)}`);
}

/**
 * Valida o valor do desconto frente ao valor atual da mensalidade.
 * Espelha AplicarDescontoUseCaseImpl (> 0 e estritamente menor que valorMensalidade).
 * @param {string} valorTexto texto formatado com maskMoney
 * @param {number} valorAtual
 * @returns {{ valorDesconto: number, erro: string | null }}
 */
export function validarDesconto(valorTexto, valorAtual) {
  const valorDesconto = parseMoney(valorTexto);
  const atual = Number(valorAtual);
  if (isNaN(valorDesconto) || valorDesconto <= 0) {
    return { valorDesconto: NaN, erro: t('financeiro:validacao.descontoMaiorQueZero') };
  }
  if (!isNaN(atual) && valorDesconto >= atual) {
    return {
      valorDesconto,
      erro: t('financeiro:validacao.descontoMenorQueValor'),
    };
  }
  return { valorDesconto, erro: null };
}

/**
 * Valida o formulário de criação de mensalidade avulsa conforme CriarMensalidadeUseCaseImpl.
 * @param {{ alunoId: string, valor: string, dataVencimento: string, status: string, valorPago: string, dataPagamento: string }} estado
 * @returns {Record<string, string>}
 */
export function validarNovaMensalidade(estado) {
  const errors = {};
  const valorMensalidade = parseMoney(estado.valor);
  const dataVencimento = brToISO(estado.dataVencimento);

  if (!estado.alunoId) errors.alunoId = t('financeiro:validacao.selecioneAluno');
  if (isNaN(valorMensalidade) || valorMensalidade <= 0) {
    errors.valor = t('financeiro:validacao.valorMaiorQueZero');
  }
  if (!dataVencimento) errors.dataVencimento = t('financeiro:validacao.dataValida');

  if (estado.status === 'PAGO') {
    const valorPago = parseMoney(estado.valorPago);
    const dataPagamento = brToISO(estado.dataPagamento);
    if (isNaN(valorPago) || valorPago < 0) {
      errors.valorPago = t('financeiro:validacao.informeValorPago');
    } else if (!isNaN(valorMensalidade) && valorPago > valorMensalidade) {
      errors.valorPago = t('financeiro:validacao.valorPagoMaior');
    }
    if (!dataPagamento) errors.dataPagamento = t('financeiro:validacao.dataPagamento');
  }

  return errors;
}

/**
 * Converte o estado do formulário para MensalidadeRequest (POST /api/v1/mensalidades/criar).
 * @param {{ alunoId: string, valor: string, dataVencimento: string, status: string, valorPago: string, dataPagamento: string }} estado
 */
export function montarPayloadMensalidade(estado) {
  const pago = estado.status === 'PAGO';
  return {
    alunoId: estado.alunoId,
    valorMensalidade: parseMoney(estado.valor),
    dataVencimento: brToISO(estado.dataVencimento),
    status: estado.status || 'PENDENTE',
    valorPago: pago ? parseMoney(estado.valorPago) : null,
    dataPagamento: pago ? brToISO(estado.dataPagamento) : null,
  };
}
