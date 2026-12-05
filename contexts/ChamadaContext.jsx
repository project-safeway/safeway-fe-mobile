import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import * as Location from 'expo-location';
import { t } from '../i18n/traduzir';
import * as apiChamadas from '../services/chamadas';
import { carregarFilaOffline, salvarFilaOffline } from '../services/filaOfflineStorage';
import {
  drenarFilaOffline,
  ehErroDeRede,
  mesclarPendencia,
  removerPendenciasDaChamada,
} from '../utils/filaOfflinePresencas';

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
  const [filaOffline, setFilaOfflineState] = useState([]);
  const [erroSincronizacao, setErroSincronizacao] = useState(false);
  const chamadaRef = useRef(null);
  const filaOfflineRef = useRef([]);
  const sincronizandoOfflineRef = useRef(false);
  const filaRef = useRef(Promise.resolve());
  const abrindoRef = useRef(null);

  const setChamada = useCallback((atualizar) => {
    const proxima = typeof atualizar === 'function' ? atualizar(chamadaRef.current) : atualizar;
    chamadaRef.current = proxima;
    setChamadaState(proxima);
  }, []);

  const setFilaOffline = useCallback((atualizar) => {
    const proxima = typeof atualizar === 'function' ? atualizar(filaOfflineRef.current) : atualizar;
    filaOfflineRef.current = proxima;
    setFilaOfflineState(proxima);
    salvarFilaOffline(proxima);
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

  /** Tenta enviar ao servidor todas as presenças guardadas na fila offline local. */
  const sincronizarFilaOffline = useCallback(async () => {
    if (sincronizandoOfflineRef.current || !filaOfflineRef.current.length) return;
    sincronizandoOfflineRef.current = true;
    setPendentesSincronizacao((n) => n + 1);
    try {
      const { restante, erroRede } = await drenarFilaOffline(
        filaOfflineRef.current,
        (chamadaId, presencas) => apiChamadas.registrarPresencas(chamadaId, presencas)
      );
      setFilaOffline(restante);
      setErroSincronizacao(erroRede);
    } finally {
      sincronizandoOfflineRef.current = false;
      setPendentesSincronizacao((n) => Math.max(0, n - 1));
    }
  }, [setFilaOffline]);

  useEffect(() => {
    let ativo = true;
    carregarFilaOffline().then((salva) => {
      if (!ativo || !salva.length) return;
      filaOfflineRef.current = salva;
      setFilaOfflineState(salva);
      sincronizarFilaOffline();
    });
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active' && filaOfflineRef.current.length) {
        sincronizarFilaOffline();
      }
    });
    return () => {
      ativo = false;
      sub.remove();
    };
  }, [sincronizarFilaOffline]);

  useEffect(() => {
    if (!filaOffline.length) return undefined;
    const timer = setInterval(() => {
      sincronizarFilaOffline();
    }, 15000);
    return () => clearInterval(timer);
  }, [filaOffline.length, sincronizarFilaOffline]);

  // Publica GPS ao vivo durante toda a chamada ativa (inclusive fora da tela da rota e com a van parada).
  useEffect(() => {
    const attendanceId = chamada?.id;
    if (!attendanceId) return undefined;

    let ativo = true;
    let assinatura = null;
    let heartbeat = null;
    let ultimoEnvioMs = 0;
    let ultimaCoords = null;

    const enviar = (coords, { forcar = false } = {}) => {
      if (!ativo || !coords) return;
      const agora = Date.now();
      if (!forcar && agora - ultimoEnvioMs < 8000) return;
      ultimoEnvioMs = agora;
      ultimaCoords = coords;
      const speedKmh =
        typeof coords.speed === 'number' && Number.isFinite(coords.speed) && coords.speed >= 0
          ? Number((coords.speed * 3.6).toFixed(1))
          : null;
      apiChamadas
        .enviarLocalizacaoChamada(attendanceId, {
          latitude: coords.latitude,
          longitude: coords.longitude,
          speedKmh,
        })
        .catch(() => {});
    };

    (async () => {
      try {
        let { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'undetermined') {
          status = (await Location.requestForegroundPermissionsAsync()).status;
        }
        if (!ativo || status !== 'granted') return;

        try {
          const atual =
            (await Location.getLastKnownPositionAsync()) ??
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          if (atual?.coords) enviar(atual.coords, { forcar: true });
        } catch {
          // segue aguardando watchPositionAsync ou heartbeat
        }

        if (!ativo) return;

        try {
          assinatura = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.Balanced,
              timeInterval: 10000,
              distanceInterval: 15,
            },
            (posicao) => {
              if (posicao?.coords) enviar(posicao.coords);
            }
          );
        } catch (e) {
          console.warn('[chamada] watchPositionAsync indisponível:', e.message);
        }

        heartbeat = setInterval(async () => {
          if (!ativo || Date.now() - ultimoEnvioMs < 14000) return;
          try {
            const atual =
              (await Location.getLastKnownPositionAsync({ maxAge: 30000 })) ??
              (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null));
            if (atual?.coords) {
              enviar(atual.coords, { forcar: true });
              return;
            }
          } catch {
            // fallback para a última coordenada conhecida enquanto parado
          }
          if (ultimaCoords) {
            enviar(ultimaCoords, { forcar: true });
          }
        }, 15000);
      } catch (e) {
        console.warn('[chamada] envio de posição ao vivo indisponível:', e.message);
      }
    })();

    return () => {
      ativo = false;
      assinatura?.remove?.();
      if (heartbeat) clearInterval(heartbeat);
    };
  }, [chamada?.id]);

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
          // Sobrepõe eventuais marcações offline ainda pendentes desta chamada.
          for (const pendencia of filaOfflineRef.current) {
            if (pendencia.chamadaId === aberta.id && DA_API[pendencia.statusApi]) {
              registradas[pendencia.alunoId] = DA_API[pendencia.statusApi];
              marcados[pendencia.alunoId] = true;
            }
          }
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
          if (filaOfflineRef.current.length) sincronizarFilaOffline();
        })
        .finally(() => {
          if (abrindoRef.current?.promessa === promessa) abrindoRef.current = null;
        });
      abrindoRef.current = { itinerarioId: itinerario.id, promessa };
      return promessa;
    },
    [setChamada, sincronizarFilaOffline]
  );

  /**
   * Atualiza a tela na hora e grava com PUT /attendances/{id}/presences.
   * `sincronizar: false` quando a gravação já foi feita (ação da IA): só reflete na tela.
   * Em falha de rede, mantém a marcação otimista e persiste na fila offline para sincronização automática.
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
      const statusApi = PARA_API[status];
      return enfileirar(() => apiChamadas.registrarPresencas(atual.id, { [alunoId]: statusApi }))
        .then(() => {
          if (filaOfflineRef.current.some((p) => p.chamadaId === atual.id && p.alunoId === alunoId)) {
            setFilaOffline((prev) =>
              prev.filter((p) => !(p.chamadaId === atual.id && p.alunoId === alunoId))
            );
          }
          if (filaOfflineRef.current.length) sincronizarFilaOffline();
        })
        .catch((erro) => {
          if (ehErroDeRede(erro)) {
            setFilaOffline((prev) => mesclarPendencia(prev, { chamadaId: atual.id, alunoId, statusApi }));
            return;
          }
          alterar(anterior, estavaMarcado);
          Alert.alert(t('itinerarios:chamada.presencaNaoRegistrada'), erro.message);
        });
    },
    [enfileirar, setChamada, setFilaOffline, sincronizarFilaOffline]
  );

  /** Sincroniza pendências offline, lança como ABSENT quem não foi marcado e chama POST /attendances/{id}/finish. */
  const finalizarChamada = useCallback(async () => {
    const atual = chamadaRef.current;
    if (!atual) return;
    await sincronizarFilaOffline();
    await enfileirar(async () => {
      const presencasFinais = Object.fromEntries(
        Object.entries(atual.presencas).map(([alunoId, status]) => [alunoId, PARA_API[status] || 'ABSENT'])
      );
      if (Object.keys(presencasFinais).length) {
        await apiChamadas.registrarPresencas(atual.id, presencasFinais);
      }
      await apiChamadas.finalizarChamada(atual.id);
    });
    setFilaOffline((prev) => removerPendenciasDaChamada(prev, atual.id));
    setErroSincronizacao(false);
    setChamada(null);
  }, [enfileirar, setChamada, setFilaOffline, sincronizarFilaOffline]);

  /** POST /attendances/{id}/cancel */
  const cancelarChamada = useCallback(async () => {
    const atual = chamadaRef.current;
    if (!atual) return;
    await enfileirar(() => apiChamadas.cancelarChamada(atual.id));
    setFilaOffline((prev) => removerPendenciasDaChamada(prev, atual.id));
    setErroSincronizacao(false);
    setChamada(null);
  }, [enfileirar, setChamada, setFilaOffline]);

  const pendentesOffline = filaOffline.length;
  const statusSincronizacao =
    pendentesSincronizacao > 0
      ? 'sincronizando'
      : pendentesOffline > 0
        ? 'offline'
        : erroSincronizacao
          ? 'erro'
          : 'sincronizado';

  const value = useMemo(
    () => ({
      chamada,
      statusSincronizacao,
      pendentesSincronizacao,
      pendentesOffline,
      sincronizarFilaOffline,
      iniciarChamada,
      marcarPresenca,
      finalizarChamada,
      cancelarChamada,
    }),
    [
      chamada,
      statusSincronizacao,
      pendentesSincronizacao,
      pendentesOffline,
      sincronizarFilaOffline,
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
