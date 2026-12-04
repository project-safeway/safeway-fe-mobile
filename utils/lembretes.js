import { brToISO } from './formatters';
import { hojeISO } from './financeiro';
import { t } from '../i18n/traduzir';

function categoria(chave, icone, recorrenciaSugerida) {
  return {
    get label() {
      return t(`perfil:lembretes.categorias.${chave}`);
    },
    icone,
    recorrenciaSugerida,
  };
}

export const CATEGORIAS_LEMBRETE = {
  OIL_CHANGE: categoria('OIL_CHANGE', 'water-outline', 6),
  MAINTENANCE: categoria('MAINTENANCE', 'build-outline', 6),
  SCHOOL_INSPECTION: categoria('SCHOOL_INSPECTION', 'shield-checkmark-outline', 6),
  LICENSING: categoria('LICENSING', 'document-text-outline', 12),
  DRIVER_LICENSE: categoria('DRIVER_LICENSE', 'card-outline', 60),
  INSURANCE: categoria('INSURANCE', 'umbrella-outline', 12),
  OTHER: categoria('OTHER', 'notifications-outline', null),
};

export const OPCOES_CATEGORIA_LEMBRETE = Object.entries(CATEGORIAS_LEMBRETE).map(([value, info]) => ({
  value,
  get label() {
    return info.label;
  },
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
    return { nivel: 'em_dia', diasRestantes: null, rotulo: t('perfil:lembretes.urgencia.porKm') };
  }
  const dias = diasEntreISO(dataHojeIso, lembrete.dueDate);
  if (dias < 0) {
    const atraso = Math.abs(dias);
    return {
      nivel: 'vencido',
      diasRestantes: dias,
      rotulo: t('perfil:lembretes.urgencia.vencidoHa', { count: atraso }),
    };
  }
  if (dias === 0) {
    return { nivel: 'proximo', diasRestantes: 0, rotulo: t('perfil:lembretes.urgencia.venceHoje') };
  }
  if (dias <= 15) {
    return {
      nivel: 'proximo',
      diasRestantes: dias,
      rotulo:
        dias === 1
          ? t('perfil:lembretes.urgencia.venceAmanha')
          : t('perfil:lembretes.urgencia.venceEm', { dias }),
    };
  }
  return { nivel: 'em_dia', diasRestantes: dias, rotulo: t('perfil:lembretes.urgencia.emDias', { dias }) };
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
    resumo = `${t('perfil:lembretes.resumo.vencidos', { count: vencidos })} • ${t('perfil:lembretes.resumo.proximos', { count: proximos })}`;
  } else if (vencidos > 0) {
    resumo = t('perfil:lembretes.resumo.itensVencidos', { count: vencidos });
  } else if (proximos > 0) {
    resumo = t('perfil:lembretes.resumo.itensProximos', { count: proximos });
  }
  return { vencidos, proximos, totalUrgentes, resumo };
}

/** Valida formulário de lembrete de manutenção/documento. */
export function validarLembreteForm({ category, title, dueDate, dueMileage, recurrenceMonths }) {
  const erros = {};
  if (!category || !(category in CATEGORIAS_LEMBRETE)) erros.category = t('perfil:lembretes.validacao.categoria');
  if (!String(title || '').trim()) erros.title = t('perfil:lembretes.validacao.titulo');

  const temData = Boolean(String(dueDate || '').trim());
  const temKm = Boolean(String(dueMileage || '').trim());
  if (!temData && !temKm) {
    erros.dueDate = t('perfil:lembretes.validacao.dataOuKm');
  } else if (temData && !brToISO(dueDate)) {
    erros.dueDate = t('perfil:lembretes.validacao.dataInvalida');
  }

  if (temKm) {
    const km = Number(String(dueMileage).replace(/\D/g, ''));
    if (!Number.isFinite(km) || km < 0) erros.dueMileage = t('perfil:lembretes.validacao.kmInvalida');
  }

  if (String(recurrenceMonths || '').trim()) {
    const meses = Number(recurrenceMonths);
    if (!Number.isInteger(meses) || meses < 1 || meses > 60) {
      erros.recurrenceMonths = t('perfil:lembretes.validacao.recorrencia');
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
