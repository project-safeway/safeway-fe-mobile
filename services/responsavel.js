import { apiCore, apiFinanceiro } from './api';
import { extrairPagina } from '../utils/paginacao';

/** GET /guardian-portal/students — filhos vinculados ao responsável autenticado + status de hoje e motorista. */
export function listarMeusFilhos() {
  return apiCore.get('/guardian-portal/students');
}

/** GET /guardian-portal/students/{studentId}/attendances (paginado) */
export async function listarHistoricoFilho(studentId, { page = 0, size = 20 } = {}) {
  const resposta = await apiCore.get(`/guardian-portal/students/${studentId}/attendances`, { page, size });
  return extrairPagina(resposta, page);
}

/** GET /guardian-portal/students/{studentId}/absences — avisos futuros/hoje de falta do aluno. */
export function listarFaltasFilho(studentId) {
  return apiCore.get(`/guardian-portal/students/${studentId}/absences`);
}

/**
 * POST /guardian-portal/students/{studentId}/absences
 * @param {string} studentId
 * @param {{ absenceDate: string, reason?: string|null }} body
 */
export function avisarFaltaFilho(studentId, body) {
  return apiCore.post(`/guardian-portal/students/${studentId}/absences`, body);
}

/** DELETE /guardian-portal/students/{studentId}/absences/{absenceId} */
export function cancelarFaltaFilho(studentId, absenceId) {
  return apiCore.delete(`/guardian-portal/students/${studentId}/absences/${absenceId}`);
}

/** GET /api/v1/guardian/mensalidades — mensalidades e comprovantes dos filhos + chave Pix do motorista. */
export function listarMensalidadesFilhos(alunoId) {
  return apiFinanceiro.get('/api/v1/guardian/mensalidades', alunoId ? { alunoId } : undefined);
}

/**
 * GET /api/v1/guardian/mensalidades (paginado + filtro opcional por ano e aluno).
 * Compatível com resposta `Page` ou array simples de versões anteriores da API.
 * @param {{ alunoId?: string, ano?: number | null, page?: number, size?: number }} [filtros]
 */
export async function listarMensalidadesFilhosPaginadas({ alunoId, ano, page = 0, size = 20 } = {}) {
  const params = {
    page,
    size,
    ...(alunoId ? { alunoId } : {}),
    ...(ano ? { ano } : {}),
  };
  const resposta = await apiFinanceiro.get('/api/v1/guardian/mensalidades', params);
  return extrairPagina(resposta, page);
}

/** GET /guardian-invitations/public/{token} — consulta pública de convite do motorista. */
export function consultarConvitePublico(token) {
  return apiCore.get(`/guardian-invitations/public/${encodeURIComponent(token.trim())}`, undefined, {
    autenticado: false,
  });
}

/** POST /guardian-invitations/public/{token}/accept — aceita convite criando/vinculando conta de responsável. */
export function aceitarConvitePublico(token, body) {
  return apiCore.post(`/guardian-invitations/public/${encodeURIComponent(token.trim())}/accept`, body, {
    autenticado: false,
  });
}

/** GET /routes/{routeId}/absences — avisos de falta antecipada da rota para a data informada (perfil DRIVER). */
export function listarFaltasDaRota(routeId, date) {
  return apiCore.get(`/routes/${routeId}/absences`, date ? { date } : undefined);
}

/**
 * POST /guardian-invitations — gera convite STUDENT_SPECIFIC para o responsável acessar o app (perfil DRIVER).
 * @param {{ studentId: string, guardianId?: string }} params
 */
export function criarConviteResponsavel({ studentId, guardianId }) {
  return apiCore.post('/guardian-invitations', {
    type: 'STUDENT_SPECIFIC',
    studentId,
    ...(guardianId ? { guardianId } : {}),
  });
}

/**
 * POST /guardian-invitations — gera convite GENERIC para envio em grupo (perfil DRIVER).
 * @param {{ targetEmail?: string, targetPhoneNumber?: string }} [params]
 */
export function criarConviteGenerico({ targetEmail, targetPhoneNumber } = {}) {
  return apiCore.post('/guardian-invitations', {
    type: 'GENERIC',
    ...(targetEmail ? { targetEmail } : {}),
    ...(targetPhoneNumber ? { targetPhoneNumber } : {}),
  });
}

/** GET /guardian-invitations/pending — lista cadastros de responsáveis aguardando aprovação do motorista. */
export function listarConvitesPendentes() {
  return apiCore.get('/guardian-invitations/pending');
}

/**
 * POST /guardian-invitations/{invitationId}/approve — aprova vínculo do responsável pendente aos alunos escolhidos.
 * @param {string} invitationId
 * @param {{ studentIds: string[], preRegistrationGuardianId?: string | null }} body
 */
export function aprovarConvitePendente(invitationId, body) {
  return apiCore.post(`/guardian-invitations/${encodeURIComponent(invitationId)}/approve`, body);
}

/** DELETE /guardian-invitations/{invitationId} — cancela um convite ainda não aceito. */
export function cancelarConvite(invitationId) {
  return apiCore.delete(`/guardian-invitations/${encodeURIComponent(invitationId)}`);
}
