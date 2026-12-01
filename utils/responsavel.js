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

/** Monta o deep link `safeway://convite?token=...` para abertura direta do convite no app. */
export function montarLinkConvite(token) {
  const limpo = extrairTokenConvite(token);
  if (!limpo) return null;
  return `safeway://convite?token=${encodeURIComponent(limpo)}`;
}

/**
 * Extrai e normaliza o token de convite recebido por parâmetro de rota (`useLocalSearchParams`),
 * colado como link completo (`safeway://convite?token=...`) ou digitado diretamente.
 */
export function extrairTokenConvite(valor) {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (typeof bruto !== 'string') return '';
  const texto = bruto.trim();
  if (!texto) return '';

  const matchQuery = texto.match(/[?&]token=([^&#\s]+)/i);
  if (matchQuery) {
    const capturado = matchQuery[1];
    try {
      return decodeURIComponent(capturado).trim();
    } catch {
      return capturado.trim();
    }
  }

  return texto;
}

/**
 * Monta a mensagem de compartilhamento do convite com deep link direto e código manual de fallback.
 * @param {{ nomeAluno?: string | null, token: string }} params
 */
export function montarMensagemConvite({ nomeAluno, token }) {
  const codigo = extrairTokenConvite(token);
  const link = montarLinkConvite(codigo);
  const alunoTexto = String(nomeAluno || '').trim();
  const abertura = alunoTexto
    ? `Olá! Para acompanhar a van escolar de ${alunoTexto}, avisar faltas e ver mensalidades no app SafeWay:`
    : 'Olá! Para acompanhar a van escolar, avisar faltas e ver mensalidades no app SafeWay:';

  if (!codigo || !link) return abertura;

  return (
    `${abertura}\n\n` +
    `Toque no link para abrir o convite direto no app:\n${link}\n\n` +
    `Se preferir, na tela de login toque em "Sou responsável (tenho convite)" e use o código:\n${codigo}`
  );
}
