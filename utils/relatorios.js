import { categoriaDaDespesa, composicaoDespesas, STATUS_MENSALIDADE } from './financeiro';
import { formatCurrency, isoToBR } from './formatters';
import { STATUS_CHAMADA_LABELS } from './constants';
import { t } from '../i18n/traduzir';

function escaparCsv(valor) {
  const texto = String(valor ?? '').replace(/\r?\n/g, ' ');
  if (/[;"]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

const valorCsv = (numero) => (Number(numero) || 0).toFixed(2).replace('.', ',');

/**
 * Gera CSV (UTF-8 com BOM, separador `;`) de fluxo de caixa mensal pronto para Excel/Google Sheets/MEI.
 * @param {{ mensalidades: object[], pagamentos: object[], periodoLabel: string }} dados
 */
export function gerarCsvFinanceiro({ mensalidades = [], pagamentos = [], periodoLabel = '' }) {
  const pagas = mensalidades.filter((m) => m.status === 'PAGO');
  const abertas = mensalidades.filter((m) => m.status === 'PENDENTE' || m.status === 'ATRASADO');
  const receita = pagas.reduce((acc, m) => acc + (Number(m.valorPago ?? m.valorMensalidade) || 0), 0);
  const aReceber = abertas.reduce((acc, m) => acc + (Number(m.valorMensalidade) || 0), 0);
  const despesas = pagamentos.reduce((acc, p) => acc + (Number(p.valorPagamento) || 0), 0);
  const saldo = receita - despesas;

  const csv = (chave) => t(`financeiro:relatorios.csvFinanceiro.${chave}`);
  const linhas = [
    `${csv('titulo')};${escaparCsv(periodoLabel)}`,
    `${csv('receitaRecebida')};${valorCsv(receita)}`,
    `${csv('aReceber')};${valorCsv(aReceber)}`,
    `${csv('despesasTotais')};${valorCsv(despesas)}`,
    `${csv('saldoLiquido')};${valorCsv(saldo)}`,
    '',
    csv('mensalidades'),
    csv('cabecalhoMensalidades'),
    ...mensalidades.map((m) =>
      [
        isoToBR(m.dataVencimento),
        escaparCsv(m.nomeAluno),
        STATUS_MENSALIDADE[m.status]?.label ?? m.status ?? '',
        valorCsv(m.valorMensalidade),
        isoToBR(m.dataPagamento),
        m.valorPago !== null && m.valorPago !== undefined ? valorCsv(m.valorPago) : '',
      ].join(';')
    ),
    '',
    csv('despesas'),
    csv('cabecalhoDespesas'),
    ...pagamentos.map((p) =>
      [
        isoToBR(p.dataPagamento),
        escaparCsv(categoriaDaDespesa(p.descricao).label),
        escaparCsv(p.descricao),
        valorCsv(p.valorPagamento),
      ].join(';')
    ),
  ];

  return `\uFEFF${linhas.join('\r\n')}`;
}

/**
 * Gera resumo textual formatado de fluxo de caixa (útil para compartilhar com contador / MEI / PDF).
 */
export function gerarResumoTextoFinanceiro({ mensalidades = [], pagamentos = [], periodoLabel = '' }) {
  const pagas = mensalidades.filter((m) => m.status === 'PAGO');
  const atrasadas = mensalidades.filter((m) => m.status === 'ATRASADO');
  const pendentes = mensalidades.filter((m) => m.status === 'PENDENTE');
  const receita = pagas.reduce((acc, m) => acc + (Number(m.valorPago ?? m.valorMensalidade) || 0), 0);
  const aReceber = [...pendentes, ...atrasadas].reduce((acc, m) => acc + (Number(m.valorMensalidade) || 0), 0);
  const despesas = pagamentos.reduce((acc, p) => acc + (Number(p.valorPagamento) || 0), 0);
  const saldo = receita - despesas;
  const composicao = composicaoDespesas(pagamentos);

  const texto = (chave, opcoes) => t(`financeiro:relatorios.textoFinanceiro.${chave}`, opcoes);
  const linhas = [
    texto('titulo', { periodo: periodoLabel }),
    '',
    texto('receita', { valor: formatCurrency(receita), quantidade: pagas.length }),
    texto('aReceber', {
      valor: formatCurrency(aReceber),
      pendentes: pendentes.length,
      atrasadas: atrasadas.length,
    }),
    texto('despesas', { valor: formatCurrency(despesas), quantidade: pagamentos.length }),
    texto('saldo', { valor: formatCurrency(saldo) }),
  ];

  if (composicao.total > 0) {
    linhas.push('', texto('porCategoria'));
    composicao.fatias
      .filter((f) => f.valor > 0)
      .forEach((f) => linhas.push(`- ${f.label}: ${formatCurrency(f.valor)} (${f.percentualInteiro}%)`));
  }

  if (atrasadas.length > 0) {
    linhas.push('', texto('emAtraso'));
    atrasadas.forEach((m) =>
      linhas.push(
        texto('itemAtraso', {
          nome: m.nomeAluno,
          valor: formatCurrency(m.valorMensalidade),
          data: isoToBR(m.dataVencimento),
        })
      )
    );
  }

  return linhas.join('\n');
}

/**
 * Gera CSV (UTF-8 com BOM) de frequência escolar a partir dos registros do histórico de chamadas.
 * @param {{ registros: object[], nomeItinerario?: string }} dados
 */
export function gerarCsvFrequencia({ registros = [], nomeItinerario = '' }) {
  const porAluno = new Map();
  for (const r of registros) {
    const chave = `${r.nomeAluno}||${r.escola}`;
    const item = porAluno.get(chave) || {
      nomeAluno: r.nomeAluno,
      escola: r.escola,
      presentes: 0,
      entregues: 0,
      ausentes: 0,
    };
    if (r.statusPresenca === 'PRESENTE') item.presentes += 1;
    else if (r.statusPresenca === 'ENTREGUE') item.entregues += 1;
    else item.ausentes += 1;
    porAluno.set(chave, item);
  }

  const resumoAlunos = [...porAluno.values()].sort((a, b) => a.nomeAluno.localeCompare(b.nomeAluno));
  const csv = (chave) => t(`financeiro:relatorios.csvFrequencia.${chave}`);
  const linhas = [
    `${csv('titulo')};${escaparCsv(nomeItinerario)}`,
    csv('resumoPorAluno'),
    csv('cabecalhoResumo'),
    ...resumoAlunos.map((a) => {
      const comparecimentos = a.presentes + a.entregues;
      const total = comparecimentos + a.ausentes;
      const pct = total ? Math.round((comparecimentos / total) * 100) : 0;
      return [escaparCsv(a.nomeAluno), escaparCsv(a.escola), comparecimentos, a.ausentes, `${pct}%`].join(';');
    }),
    '',
    csv('registros'),
    csv('cabecalhoRegistros'),
    ...registros.map((r) =>
      [
        escaparCsv(r.data),
        escaparCsv(r.horarioRegistro),
        escaparCsv(r.nomeAluno),
        escaparCsv(r.escola),
        escaparCsv(r.sala),
        escaparCsv(r.responsavel),
        escaparCsv(r.statusPresenca),
        escaparCsv(STATUS_CHAMADA_LABELS[r.statusChamada] ?? r.statusChamada ?? ''),
      ].join(';')
    ),
  ];

  return `\uFEFF${linhas.join('\r\n')}`;
}

/** Gera resumo textual de frequência por aluno para compartilhamento rápido. */
export function gerarResumoTextoFrequencia({ registros = [], nomeItinerario = '' }) {
  const porAluno = new Map();
  for (const r of registros) {
    const atual = porAluno.get(r.nomeAluno) || { escola: r.escola, comparecimentos: 0, ausentes: 0 };
    if (r.statusPresenca === 'PRESENTE' || r.statusPresenca === 'ENTREGUE') atual.comparecimentos += 1;
    else atual.ausentes += 1;
    porAluno.set(r.nomeAluno, atual);
  }

  const texto = (chave, opcoes) => t(`financeiro:relatorios.textoFrequencia.${chave}`, opcoes);
  const linhas = [
    texto('titulo', { nome: nomeItinerario || texto('itinerarioPadrao') }),
    texto('totalRegistros', { total: registros.length }),
    '',
  ];
  [...porAluno.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([nome, stats]) => {
      const total = stats.comparecimentos + stats.ausentes;
      const pct = total ? Math.round((stats.comparecimentos / total) * 100) : 0;
      linhas.push(
        texto('item', { nome, escola: stats.escola, comparecimentos: stats.comparecimentos, total, pct })
      );
    });
  return linhas.join('\n');
}
