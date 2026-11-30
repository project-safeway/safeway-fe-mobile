import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as apiChamadas from '../services/chamadas';

const ChamadaContext = createContext(null);

/** @typedef {'PRESENTE'|'AUSENTE'|'ENTREGUE'} StatusPresenca */
export const STATUS_PRESENCA = ['PRESENTE', 'AUSENTE', 'ENTREGUE'];

// O app (e a IA) falam português; o core, inglês (PresenceStatusEnum).
const PARA_API = { PRESENTE: 'PRESENT', AUSENTE: 'ABSENT', ENTREGUE: 'DELIVERED' };
const DA_API = { PRESENT: 'PRESENTE', ABSENT: 'AUSENTE', DELIVERED: 'ENTREGUE' };

/** Quantos alunos estão em cada status. "A bordo" = PRESENTE. */
export function contarPresencas(presencas = {}) {
  const valores = Object.values(presencas);
  return {
    aBordo: valores.filter((s) => s === 'PRESENTE').length,
    ausentes: valores.filter((s) => s === 'AUSENTE').length,
    entregues: valores.filter((s) => s === 'ENTREGUE').length,
    total: valores.length,
  };
}

/**
 * Chamada da rota em andamento: compartilhada entre a tela da rota, a barra persistente e o assistente.
 * Estado: { id, itinerarioId, nomeItinerario, createdAt, alunos: [{ id, nome }],
 *   presencas: { [alunoId]: StatusPresenca }, marcados: { [alunoId]: true } }
 * Aluno ainda não marcado conta como AUSENTE (vira ABSENT ao finalizar).
 */
export function ChamadaProvider({ children }) {
  const [chamada, setChamadaState] = useState(null);
  const [pendentesSincronizacao, setPendentesSincronizacao] = useState(0);
  const [erroSincronizacao, setErroSincronizacao] = useState(false);
  const chamadaRef = useRef(null);
  const filaRef = useRef(Promise.resolve());
  const abrindoRef = useRef(null);

  const setChamada = useCallback((atualizar) => {
    const proxima = typeof atualizar === 'function' ? atualizar(chamadaRef.current) : atualizar;
    chamadaRef.current = proxima;
    setChamadaState(proxima);
  }, []);

  /** As presenças precisam chegar na ordem dos toques, então os envios saem um de cada vez. */
  const enfileirar = useCallback((tarefa) => {
    setPendentesSincronizacao((n) => n + 1);
    const execucao = filaRef.current
      .then(tarefa)
      .then((resultado) => {
        setErroSincronizacao(false);
        return resultado;
      })
      .catch((erro) => {
        setErroSincronizacao(true);
        throw erro;
      })
      .finally(() => {
        setPendentesSincronizacao((n) => Math.max(0, n - 1));
      });
    filaRef.current = execucao.catch(() => {});
    return execucao;
  }, []);

  /**
   * Abre (ou retoma) a chamada do itinerário: POST /routes/{id}/attendances.
   * @param {{ id: string, name: string }} itinerario RouteResponse
   * @param {{ id: string, nome: string }[]} alunos alunos do trajeto, na ordem das paradas
   */
  const iniciarChamada = useCallback(
    (itinerario, alunos) => {
      if (chamadaRef.current?.itinerarioId === itinerario.id) return Promise.resolve();
      if (abrindoRef.current?.itinerarioId === itinerario.id) return abrindoRef.current.promessa;

      const promessa = apiChamadas
        .abrirChamada(itinerario.id)
        .then((aberta) => {
          const registradas = Object.fromEntries(
            (aberta.presences || []).map((p) => [p.studentId, DA_API[p.presence]])
          );
          const marcados = Object.fromEntries((aberta.presences || []).map((p) => [p.studentId, true]));
          setErroSincronizacao(false);
          setChamada({
            id: aberta.id,
            itinerarioId: itinerario.id,
            nomeItinerario: itinerario.name,
            createdAt: aberta.createdAt ?? new Date().toISOString(),
            alunos,
            presencas: Object.fromEntries(alunos.map((a) => [a.id, registradas[a.id] ?? 'AUSENTE'])),
            marcados,
          });
        })
        .finally(() => {
          if (abrindoRef.current?.promessa === promessa) abrindoRef.current = null;
        });
      abrindoRef.current = { itinerarioId: itinerario.id, promessa };
      return promessa;
    },
    [setChamada]
  );

  /**
   * Atualiza a tela na hora e grava com PUT /attendances/{id}/presences.
   * `sincronizar: false` quando a gravação já foi feita (ação da IA): só reflete na tela.
   * Se a gravação falhar, volta ao status anterior e avisa.
   * @param {string} alunoId
   * @param {StatusPresenca} status
   */
  const marcarPresenca = useCallback(
    (alunoId, status, { sincronizar = true } = {}) => {
      const atual = chamadaRef.current;
      if (!atual || !(alunoId in atual.presencas) || !STATUS_PRESENCA.includes(status)) return Promise.resolve();
      const anterior = atual.presencas[alunoId];
      const estavaMarcado = Boolean(atual.marcados?.[alunoId]);
      const alterar = (valor, marcado) =>
        setChamada((c) => {
          if (c?.id !== atual.id) return c;
          const proximosMarcados = { ...(c.marcados || {}) };
          if (marcado) proximosMarcados[alunoId] = true;
          else delete proximosMarcados[alunoId];
          return {
            ...c,
            presencas: { ...c.presencas, [alunoId]: valor },
            marcados: proximosMarcados,
          };
        });

      alterar(status, true);
      if (!sincronizar) return Promise.resolve();
      return enfileirar(() => apiChamadas.registrarPresencas(atual.id, { [alunoId]: PARA_API[status] })).catch(
        (erro) => {
          alterar(anterior, estavaMarcado);
          Alert.alert('Presença não registrada', erro.message);
        }
      );
    },
    [enfileirar, setChamada]
  );

  /** Lança como ABSENT quem não foi marcado e depois POST /attendances/{id}/finish. */
  const finalizarChamada = useCallback(async () => {
    const atual = chamadaRef.current;
    if (!atual) return;
    await enfileirar(async () => {
      const ausencias = Object.fromEntries(
        Object.entries(atual.presencas)
          .filter(([, status]) => status === 'AUSENTE')
          .map(([alunoId]) => [alunoId, 'ABSENT'])
      );
      if (Object.keys(ausencias).length) await apiChamadas.registrarPresencas(atual.id, ausencias);
      await apiChamadas.finalizarChamada(atual.id);
    });
    setErroSincronizacao(false);
    setChamada(null);
  }, [enfileirar, setChamada]);

  /** POST /attendances/{id}/cancel */
  const cancelarChamada = useCallback(async () => {
    const atual = chamadaRef.current;
    if (!atual) return;
    await enfileirar(() => apiChamadas.cancelarChamada(atual.id));
    setErroSincronizacao(false);
    setChamada(null);
  }, [enfileirar, setChamada]);

  const statusSincronizacao = pendentesSincronizacao > 0 ? 'sincronizando' : erroSincronizacao ? 'erro' : 'sincronizado';

  const value = useMemo(
    () => ({
      chamada,
      statusSincronizacao,
      pendentesSincronizacao,
      iniciarChamada,
      marcarPresenca,
      finalizarChamada,
      cancelarChamada,
    }),
    [
      chamada,
      statusSincronizacao,
      pendentesSincronizacao,
      iniciarChamada,
      marcarPresenca,
      finalizarChamada,
      cancelarChamada,
    ]
  );

  return <ChamadaContext.Provider value={value}>{children}</ChamadaContext.Provider>;
}

export function useChamada() {
  const context = useContext(ChamadaContext);
  if (!context) throw new Error('useChamada precisa estar dentro de <ChamadaProvider>');
  return context;
}
