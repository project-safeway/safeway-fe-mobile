import { brToISO } from './formatters';
import { hojeISO } from './financeiro';

export const CATEGORIAS_LEMBRETE = {
  OIL_CHANGE: { label: 'Troca de óleo', icone: 'water-outline', recorrenciaSugerida: 6 },
  MAINTENANCE: { label: 'Revisão / Manutenção', icone: 'build-outline', recorrenciaSugerida: 6 },
  SCHOOL_INSPECTION: { label: 'Vistoria escolar (DETRAN)', icone: 'shield-checkmark-outline', recorrenciaSugerida: 6 },
  LICENSING: { label: 'Licenciamento / IPVA', icone: 'document-text-outline', recorrenciaSugerida: 12 },
  DRIVER_LICENSE: { label: 'CNH / Curso escolar', icone: 'card-outline', recorrenciaSugerida: 60 },
  INSURANCE: { label: 'Seguro da van', icone: 'umbrella-outline', recorrenciaSugerida: 12 },
  OTHER: { label: 'Outro', icone: 'notifications-outline', recorrenciaSugerida: null },
};

export const OPCOES_CATEGORIA_LEMBRETE = Object.entries(CATEGORIAS_LEMBRETE).map(([value, info]) => ({
  value,
  label: info.label,
}));

function diasEntreISO(inicioIso, fimIso) {
  const [a1, m1, d1] = inicioIso.split('-').map(Number);
  const [a2, m2, d2] = fimIso.split('-').map(Number);
  const t1 = Date.UTC(a1, m1 - 1, d1);
  const t2 = Date.UTC(a2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

/**
 * Classifica urgência de um lembrete pela data de vencimento:
 * 'vencido' (< hoje), 'proximo' (hoje até +15 dias) ou 'em_dia'.
 * @param {{ dueDate?: string|null }} lembrete
 * @param {string} [dataHojeIso]
 */
export function classificarUrgenciaLembrete(lembrete, dataHojeIso = hojeISO()) {
  if (!lembrete?.dueDate) {
    return { nivel: 'em_dia', diasRestantes: null, rotulo: 'Por quilometragem' };
  }
  const dias = diasEntreISO(dataHojeIso, lembrete.dueDate);
  if (dias < 0) {
    const atraso = Math.abs(dias);
    return {
      nivel: 'vencido',
      diasRestantes: dias,
      rotulo: atraso === 1 ? 'Vencido há 1 dia' : `Vencido há ${atraso} dias`,
    };
  }
  if (dias === 0) {
    return { nivel: 'proximo', diasRestantes: 0, rotulo: 'Vence hoje' };
  }
  if (dias <= 15) {
    return {
      nivel: 'proximo',
      diasRestantes: dias,
      rotulo: dias === 1 ? 'Vence amanhã' : `Vence em ${dias} dias`,
    };
  }
  return { nivel: 'em_dia', diasRestantes: dias, rotulo: `Em ${dias} dias` };
}

/** Resume quantos lembretes estão vencidos ou vencendo nos próximos 15 dias. */
export function resumirLembretesUrgentes(lembretes = [], dataHojeIso = hojeISO()) {
  let vencidos = 0;
  let proximos = 0;
  for (const item of lembretes || []) {
    const { nivel } = classificarUrgenciaLembrete(item, dataHojeIso);
    if (nivel === 'vencido') vencidos += 1;
    else if (nivel === 'proximo') proximos += 1;
  }
  const totalUrgentes = vencidos + proximos;
  let resumo = null;
  if (vencidos > 0 && proximos > 0) {
    resumo = `${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'} • ${proximos} ${proximos === 1 ? 'vence em breve' : 'vencem em breve'}`;
  } else if (vencidos > 0) {
    resumo = `${vencidos} ${vencidos === 1 ? 'item vencido' : 'itens vencidos'}`;
  } else if (proximos > 0) {
    resumo = `${proximos} ${proximos === 1 ? 'item vence em breve' : 'itens vencem em breve'}`;
  }
  return { vencidos, proximos, totalUrgentes, resumo };
}

/** Valida formulário de lembrete de manutenção/documento. */
export function validarLembreteForm({ category, title, dueDate, dueMileage, recurrenceMonths }) {
  const erros = {};
  if (!category || !(category in CATEGORIAS_LEMBRETE)) erros.category = 'Selecione a categoria';
  if (!String(title || '').trim()) erros.title = 'Informe o título do lembrete';

  const temData = Boolean(String(dueDate || '').trim());
  const temKm = Boolean(String(dueMileage || '').trim());
  if (!temData && !temKm) {
    erros.dueDate = 'Informe a data de vencimento ou a quilometragem';
  } else if (temData && !brToISO(dueDate)) {
    erros.dueDate = 'Data inválida (DD/MM/AAAA)';
  }

  if (temKm) {
    const km = Number(String(dueMileage).replace(/\D/g, ''));
    if (!Number.isFinite(km) || km < 0) erros.dueMileage = 'Quilometragem inválida';
  }

  if (String(recurrenceMonths || '').trim()) {
    const meses = Number(recurrenceMonths);
    if (!Number.isInteger(meses) || meses < 1 || meses > 60) {
      erros.recurrenceMonths = 'Informe entre 1 e 60 meses';
    }
  }

  return erros;
}

/** Monta payload para `POST/PUT /transports/reminders`. */
export function montarPayloadLembrete({ category, title, dueDate, dueMileage, recurrenceMonths, notes }) {
  const kmDigitos = String(dueMileage || '').replace(/\D/g, '');
  const mesesDigitos = String(recurrenceMonths || '').replace(/\D/g, '');
  return {
    category,
    title: String(title || '').trim(),
    dueDate: brToISO(dueDate) || null,
    dueMileage: kmDigitos ? Number(kmDigitos) : null,
    recurrenceMonths: mesesDigitos ? Number(mesesDigitos) : null,
    notes: String(notes || '').trim() || null,
  };
}
