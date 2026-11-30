import { colors } from '../constants/colors';

export const STATUS_VIAGEM_HOJE = {
  WAITING: {
    rotulo: 'Aguardando embarque',
    descricao: 'A van ainda não registrou o embarque de hoje.',
    cor: colors.warningText,
    fundo: colors.warningBg,
    icone: 'time-outline',
  },
  PRESENT: {
    rotulo: 'Embarcou na van',
    descricao: 'O aluno está a bordo da van escolar agora.',
    cor: colors.successAlt,
    fundo: colors.successBg,
    icone: 'bus-outline',
  },
  DELIVERED: {
    rotulo: 'Entregue com segurança',
    descricao: 'Desembarque confirmado pelo motorista.',
    cor: colors.info,
    fundo: colors.infoBg,
    icone: 'checkmark-done-circle-outline',
  },
  ABSENT: {
    rotulo: 'Não vai hoje (Ausente)',
    descricao: 'Falta registrada para o trajeto de hoje.',
    cor: colors.error,
    fundo: colors.errorBg,
    icone: 'close-circle-outline',
  },
};

export function infoStatusViagemHoje(status) {
  return STATUS_VIAGEM_HOJE[status] ?? STATUS_VIAGEM_HOJE.WAITING;
}

/** Define a rota inicial autenticada conforme o papel do usuário. */
export function rotaInicialPorPerfil(role) {
  return String(role || '').toUpperCase() === 'GUARDIAN' ? '/(responsavel)' : '/(app)';
}

/** Extrai a claim `role` do payload de um JWT sem depender de bibliotecas externas. */
export function extrairRoleDoJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length < 2) return null;
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const json =
      typeof atob === 'function'
        ? atob(base64 + pad)
        : Buffer.from(base64 + pad, 'base64').toString('utf8');
    const payload = JSON.parse(json);
    return payload?.role ? String(payload.role).toUpperCase() : null;
  } catch {
    return null;
  }
}

/**
 * Remove paradas de alunos que já avisaram falta para a data, mantendo escolas e demais alunos
 * para reotimização de rota sem desperdício de trajeto.
 */
export function filtrarParadasSemFaltantes(paradas = [], faltas = []) {
  const ausentesIds = new Set((faltas || []).map((f) => String(f.studentId)));
  if (!ausentesIds.size) return [...paradas];
  return (paradas || []).filter((p) => !(p.tipo === 'aluno' && ausentesIds.has(String(p.id))));
}
