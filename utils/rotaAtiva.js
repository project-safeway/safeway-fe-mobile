import { t } from '../i18n/traduzir';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Define se a barra flutuante de rota ativa deve aparecer na tela atual.
 * Fica oculta na própria tela da rota, no assistente (que já tem banner + microfone) e com o teclado aberto.
 * @param {object|null} chamada
 * @param {string} pathname
 * @param {boolean} [tecladoAberto]
 */
export function deveExibirBarraRotaAtiva(chamada, pathname, tecladoAberto = false) {
  if (!chamada?.itinerarioId || tecladoAberto) return false;
  const rota = String(pathname || '');
  if (rota.startsWith('/itinerarios/rota')) return false;
  if (rota === '/assistente' || rota.startsWith('/assistente/')) return false;
  return true;
}

/**
 * Cronômetro da rota a partir de `chamada.createdAt`: "MM:SS" ou "H:MM:SS".
 * @param {string|number|Date|null|undefined} createdAt
 * @param {number} [agoraMs]
 */
export function formatarTempoDecorrido(createdAt, agoraMs = Date.now()) {
  if (createdAt === null || createdAt === undefined || createdAt === '') return '00:00';
  const inicioMs =
    typeof createdAt === 'number'
      ? createdAt
      : createdAt instanceof Date
        ? createdAt.getTime()
        : Date.parse(createdAt);
  if (!Number.isFinite(inicioMs)) return '00:00';

  const totalSegundos = Math.max(0, Math.floor((agoraMs - inicioMs) / 1000));
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = totalSegundos % 60;
  return horas > 0 ? `${horas}:${pad(minutos)}:${pad(segundos)}` : `${pad(minutos)}:${pad(segundos)}`;
}

/**
 * Identifica o próximo aluno na ordem da rota:
 * 1) primeiro aluno ainda não marcado para embarque;
 * 2) senão, primeiro aluno a bordo (PRESENTE) aguardando entrega;
 * 3) senão, todas as paradas concluídas.
 * @param {{ alunos?: { id: string, nome: string }[], presencas?: Record<string, string>, marcados?: Record<string, boolean> }|null} chamada
 */
export function proximoAlunoDaChamada(chamada) {
  const alunos = chamada?.alunos || [];
  const presencas = chamada?.presencas || {};
  const marcados = chamada?.marcados || {};

  if (!alunos.length) {
    return { tipo: 'vazio', aluno: null, rotulo: t('itinerarios:rotaAtiva.semAlunos') };
  }

  const proximoEmbarque = alunos.find(
    (aluno) => !marcados[aluno.id] && (presencas[aluno.id] ?? 'AUSENTE') === 'AUSENTE'
  );
  if (proximoEmbarque) {
    return {
      tipo: 'embarque',
      aluno: proximoEmbarque,
      rotulo: t('itinerarios:rotaAtiva.proximo', { nome: proximoEmbarque.nome }),
    };
  }

  const proximaEntrega = alunos.find((aluno) => presencas[aluno.id] === 'PRESENTE');
  if (proximaEntrega) {
    return {
      tipo: 'entrega',
      aluno: proximaEntrega,
      rotulo: t('itinerarios:rotaAtiva.entregar', { nome: proximaEntrega.nome }),
    };
  }

  return { tipo: 'concluido', aluno: null, rotulo: t('itinerarios:rotaAtiva.concluido') };
}

/**
 * Resumo numérico e texto de progresso da chamada para a barra persistente.
 * @param {{ alunos?: { id: string, nome: string }[], presencas?: Record<string, string>, marcados?: Record<string, boolean> }|null} chamada
 */
export function resumoProgressoChamada(chamada) {
  const alunos = chamada?.alunos || [];
  const presencas = chamada?.presencas || {};
  const marcados = chamada?.marcados || {};

  const total = alunos.length;
  const aBordo = alunos.filter((a) => presencas[a.id] === 'PRESENTE').length;
  const entregues = alunos.filter((a) => presencas[a.id] === 'ENTREGUE').length;
  const embarcados = aBordo + entregues;
  const faltamEmbarcar = alunos.filter(
    (a) => !marcados[a.id] && (presencas[a.id] ?? 'AUSENTE') === 'AUSENTE'
  ).length;
  const ausentesConfirmados = alunos.filter(
    (a) => Boolean(marcados[a.id]) && presencas[a.id] === 'AUSENTE'
  ).length;

  let texto = t('itinerarios:rotaAtiva.semAlunos');
  if (total > 0) {
    if (faltamEmbarcar > 0) {
      texto = `${t('itinerarios:rotaAtiva.embarcados', { embarcados, total })} • ${t(
        'itinerarios:rotaAtiva.faltam',
        { count: faltamEmbarcar }
      )}`;
    } else if (aBordo > 0) {
      texto = t('itinerarios:rotaAtiva.naVanEntregues', { aBordo, entregues, total });
    } else {
      texto = t('itinerarios:rotaAtiva.entregues', { entregues, total });
    }
  }

  return { total, aBordo, entregues, embarcados, faltamEmbarcar, ausentesConfirmados, texto };
}

/**
 * Alunos atualmente embarcados (status PRESENTE) que ainda não foram marcados como ENTREGUE.
 * @param {{ alunos?: { id: string, nome: string }[], presencas?: Record<string, string> }|null} chamada
 */
export function alunosAindaNaVan(chamada) {
  const alunos = chamada?.alunos || [];
  const presencas = chamada?.presencas || {};
  return alunos.filter((aluno) => presencas[aluno.id] === 'PRESENTE');
}

/**
 * Próximo status ao deslizar o card de parada para a direita:
 * AUSENTE (ou não marcado) → PRESENTE; PRESENTE → ENTREGUE; ENTREGUE permanece ENTREGUE.
 * @param {'PRESENTE'|'AUSENTE'|'ENTREGUE'|undefined} statusAtual
 * @returns {'PRESENTE'|'ENTREGUE'}
 */
export function proximoStatusSwipeDireita(statusAtual) {
  return statusAtual === 'PRESENTE' || statusAtual === 'ENTREGUE' ? 'ENTREGUE' : 'PRESENTE';
}
