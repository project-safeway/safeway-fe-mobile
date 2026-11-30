import { apiCore } from './api';

/**
 * GET /transports/reminders
 * → [{ id, category, title, dueDate, dueMileage, recurrenceMonths, lastCompletedAt, notes }]
 */
export function listarLembretes() {
  return apiCore.get('/transports/reminders');
}

/**
 * POST /transports/reminders
 * @param {{ category: string, title: string, dueDate?: string|null, dueMileage?: number|null,
 *   recurrenceMonths?: number|null, notes?: string|null }} body
 */
export function criarLembrete(body) {
  return apiCore.post('/transports/reminders', body);
}

/** PUT /transports/reminders/{id} */
export function atualizarLembrete(id, body) {
  return apiCore.put(`/transports/reminders/${id}`, body);
}

/** PATCH /transports/reminders/{id}/complete — marca como concluído e avança `dueDate` se recorrente. */
export function concluirLembrete(id) {
  return apiCore.patch(`/transports/reminders/${id}/complete`);
}

/** DELETE /transports/reminders/{id} */
export function excluirLembrete(id) {
  return apiCore.delete(`/transports/reminders/${id}`);
}
