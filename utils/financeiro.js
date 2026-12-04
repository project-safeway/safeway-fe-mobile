import { colors } from '../constants/colors';
import { localeAtual, t } from '../i18n/traduzir';

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** Nomes curtos dos meses no idioma atual (Jan..Dez). */
export function mesesCurtos() {
  const meses = t('comum:mesesCurtos', { returnObjects: true });
  return Array.isArray(meses) && meses.length === 12 ? meses : MESES_CURTOS;
}

function mesesLongos(lng) {
  const meses = t('comum:mesesLongos', { returnObjects: true, lng });
  return Array.isArray(meses) && meses.length === 12 ? meses : null;
}

const statusMensalidade = (status, color, bg) => ({
  get label() {
    return t(`financeiro:status.${status}`);
  },
  color,
  bg,
});

export const STATUS_MENSALIDADE = {
  PENDENTE: statusMensalidade('PENDENTE', colors.warning, '#FFF4E5'),
  PAGO: statusMensalidade('PAGO', colors.success, colors.successBg),
  ATRASADO: statusMensalidade('ATRASADO', colors.error, colors.errorBg),
  CANCELADO: statusMensalidade('CANCELADO', colors.textMuted, colors.borderLight),
};

// `termos` casa com descrições gravadas em português no back-end; não traduzir.
const categoriaDespesa = (key, color, termos) => ({
  key,
  get label() {
    return t(`financeiro:categorias.${key}`);
  },
  color,
  termos,
});

export const CATEGORIAS_DESPESA = [
  categoriaDespesa('combustivel', colors.primary, ['combust', 'gasolina', 'etanol', 'diesel', 'abastec', 'posto']),
  categoriaDespesa('manutencao', colors.chartBrown, ['manuten', 'oleo', 'pneu', 'revis', 'mecan', 'freio', 'peca', 'oficina']),
  categoriaDespesa('seguro', colors.primaryDark, ['seguro']),
  categoriaDespesa('outros', colors.chartLight, []),
];

const semAcento = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** O pagamento não tem categoria na API: ela é inferida pela descrição. */
export function categoriaDaDespesa(descricao) {
  const texto = semAcento(descricao);
  return (
    CATEGORIAS_DESPESA.find((c) => c.termos.some((termo) => texto.includes(termo))) ||
    CATEGORIAS_DESPESA[CATEGORIAS_DESPESA.length - 1]
  );
}

const pad = (n) => String(n).padStart(2, '0');
const toISO = (data) => `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;

export const hojeISO = () => toISO(new Date());

/** Período no formato da API (YYYY-MM-DD) para os atalhos do web: 'mes' | 'hoje' | 'ano'. */
export function periodoAtalho(atalho, base = new Date()) {
  const ano = base.getFullYear();
  if (atalho === 'hoje') {
    const hoje = toISO(base);
    return { dataInicio: hoje, dataFim: hoje };
  }
  if (atalho === 'ano') return { dataInicio: `${ano}-01-01`, dataFim: `${ano}-12-31` };
  return {
    dataInicio: toISO(new Date(ano, base.getMonth(), 1)),
    dataFim: toISO(new Date(ano, base.getMonth() + 1, 0)),
  };
}

/** Janela ISO (YYYY-MM-DD) cobrindo os últimos `quantidade` meses até o fim do mês atual. */
export function periodoUltimosMeses(quantidade = 6, base = new Date()) {
  const inicio = new Date(base.getFullYear(), base.getMonth() - (quantidade - 1), 1);
  const fim = new Date(base.getFullYear(), base.getMonth() + 1, 0);
  return { dataInicio: toISO(inicio), dataFim: toISO(fim) };
}

export const dentroDoPeriodo = (iso, { dataInicio, dataFim }) =>
  Boolean(iso) && (!dataInicio || iso >= dataInicio) && (!dataFim || iso <= dataFim);

/** @param {{ lng?: string }} [opcoes] `lng` fixa o idioma (o assistente conversa sempre em português). */
export function mesPorExtenso(base = new Date(), { lng } = {}) {
  const mes = mesesLongos(lng)?.[base.getMonth()] ?? base.toLocaleDateString(localeAtual(), { month: 'long' });
  return t('financeiro:mesAno', { mes: `${mes.charAt(0).toUpperCase()}${mes.slice(1)}`, ano: base.getFullYear(), lng });
}

/** Mesmo cálculo dos KPIs do web: receita = mensalidades PAGAS do período; despesas = pagamentos do período. */
export function resumoDoPeriodo(mensalidades, pagamentos, periodo) {
  const pagas = mensalidades.filter((m) => m.status === 'PAGO' && dentroDoPeriodo(m.dataVencimento, periodo));
  const despesasPeriodo = pagamentos.filter((p) => dentroDoPeriodo(p.dataPagamento, periodo));
  const receita = pagas.reduce((acc, m) => acc + (Number(m.valorMensalidade) || 0), 0);
  const despesas = despesasPeriodo.reduce((acc, p) => acc + (Number(p.valorPagamento) || 0), 0);
  return { receita, despesas, saldo: receita - despesas, mensalidadesRecebidas: pagas.length };
}

/** Receita x despesas dos últimos `quantidade` meses, do mais antigo ao atual. */
export function serieMensal(mensalidades, pagamentos, quantidade = 6, base = new Date()) {
  const meses = mesesCurtos();
  return Array.from({ length: quantidade }, (_, i) => {
    const data = new Date(base.getFullYear(), base.getMonth() - (quantidade - 1 - i), 1);
    const periodo = periodoAtalho('mes', data);
    const { receita, despesas } = resumoDoPeriodo(mensalidades, pagamentos, periodo);
    return { key: periodo.dataInicio, label: meses[data.getMonth()], receita, despesas };
  });
}

export function composicaoDespesas(pagamentos) {
  const total = pagamentos.reduce((acc, p) => acc + (Number(p.valorPagamento) || 0), 0);
  const fatias = CATEGORIAS_DESPESA.map((categoria) => {
    const valor = pagamentos
      .filter((p) => categoriaDaDespesa(p.descricao).key === categoria.key)
      .reduce((acc, p) => acc + (Number(p.valorPagamento) || 0), 0);
    return { ...categoria, valor, percentual: total ? valor / total : 0 };
  });

  // Maior resto: os inteiros exibidos na legenda sempre somam 100%.
  const brutos = fatias.map((f) => f.percentual * 100);
  const inteiros = brutos.map(Math.floor);
  const faltam = total ? 100 - inteiros.reduce((a, b) => a + b, 0) : 0;
  brutos
    .map((bruto, i) => ({ i, resto: bruto - inteiros[i] }))
    .sort((a, b) => b.resto - a.resto)
    .slice(0, faltam)
    .forEach(({ i }) => (inteiros[i] += 1));

  return { total, fatias: fatias.map((f, i) => ({ ...f, percentualInteiro: inteiros[i] })) };
}

/** "Mariana Silva (Enzo)", como no protótipo; sem responsável, só o nome do aluno. */
export function tituloMensalidade(mensalidade, responsavel) {
  const primeiroNome = (mensalidade.nomeAluno || '').split(' ')[0];
  return responsavel ? `${responsavel} (${primeiroNome})` : mensalidade.nomeAluno || t('financeiro:alunoPadrao');
}

/**
 * Resume mensalidades que vencem hoje e mensalidades em atraso para o card de alertas da Home.
 * Também considera como atrasada qualquer PENDENTE com vencimento anterior à data atual.
 * @param {{ status?: string, dataVencimento?: string, valorMensalidade?: number|string }[]} [mensalidades]
 * @param {string} [dataHojeISO]
 */
export function resumirAlertasFinanceiros(mensalidades = [], dataHojeISO = hojeISO()) {
  let vencemHoje = 0;
  let emAtraso = 0;
  let valorVencemHoje = 0;
  let valorEmAtraso = 0;

  for (const m of mensalidades || []) {
    if (!m || m.status === 'PAGO' || m.status === 'CANCELADO') continue;
    const valor = Number(m.valorMensalidade) || 0;
    const atrasada =
      m.status === 'ATRASADO' ||
      (m.status === 'PENDENTE' && Boolean(m.dataVencimento) && m.dataVencimento < dataHojeISO);

    if (atrasada) {
      emAtraso += 1;
      valorEmAtraso += valor;
    } else if (m.status === 'PENDENTE' && m.dataVencimento === dataHojeISO) {
      vencemHoje += 1;
      valorVencemHoje += valor;
    }
  }

  const totalAlertas = vencemHoje + emAtraso;
  const valorTotal = valorVencemHoje + valorEmAtraso;

  let resumo = null;
  if (vencemHoje > 0 && emAtraso > 0) {
    resumo = `${t('financeiro:alertas.vencemHoje', { count: vencemHoje })} • ${t('financeiro:alertas.emAtrasoCurto', { count: emAtraso })}`;
  } else if (vencemHoje > 0) {
    resumo = t('financeiro:alertas.vencemHoje', { count: vencemHoje });
  } else if (emAtraso > 0) {
    resumo = t('financeiro:alertas.emAtraso', { count: emAtraso });
  }

  const filtroPadrao =
    emAtraso > 0 && vencemHoje === 0
      ? { status: 'ATRASADO', periodo: 'todos' }
      : vencemHoje > 0 && emAtraso === 0
        ? { status: 'PENDENTE', periodo: 'hoje' }
        : { status: 'PENDENTE,ATRASADO', periodo: 'todos' };

  return {
    vencemHoje,
    emAtraso,
    totalAlertas,
    valorVencemHoje,
    valorEmAtraso,
    valorTotal,
    resumo,
    filtroPadrao,
  };
}
