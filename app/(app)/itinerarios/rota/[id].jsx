import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BotaoAnimado, PontoPulsante } from '../../../../components/Animacoes';
import { Button } from '../../../../components/Button';
import { BackHeader } from '../../../../components/BackHeader';
import { ChecklistFinalizacaoModal } from '../../../../components/ChecklistFinalizacaoModal';
import { EstadoCarregamento } from '../../../../components/EstadoCarregamento';
import MapView, { Marker, Polyline } from '../../../../components/MapaNativo';
import { ParadaRotaCard } from '../../../../components/ParadaRotaCard';
import { colors } from '../../../../constants/colors';
import { useCarregar } from '../../../../hooks/useCarregar';
import { buscarAluno } from '../../../../services/alunos';
import { buscarItinerario, buscarParadas, otimizarRota } from '../../../../services/itinerarios';
import { enviarLocalizacaoChamada } from '../../../../services/chamadas';
import { listarFaltasDaRota } from '../../../../services/responsavel';
import { buscarUsuario } from '../../../../services/usuario';
import { buildTrajeto } from '../../../../utils/trajeto';
import { formatEndereco, horaCurta } from '../../../../utils/formatters';
import { TIPO_VIAGEM_LABELS } from '../../../../utils/constants';
import { buscarCaminhoPelasRuas } from '../../../../services/rotas';
import { contarPresencas, useChamada } from '../../../../contexts/ChamadaContext';
import { useFinanceiro } from '../../../../contexts/FinanceiroContext';
import { selecionarResponsavelCobranca } from '../../../../utils/cobranca';
import {
  montarLinkChegandoWhatsApp,
  montarLinkGoogleMapsNavegacao,
  montarLinkWazeNavegacao,
  proximaParadaDaRota,
} from '../../../../utils/navegacao';
import { aplicarOrdemOtimizada, montarRequisicaoOtimizacao } from '../../../../utils/otimizacaoRota';
import { filtrarParadasSemFaltantes } from '../../../../utils/responsavel';
import { alunosAindaNaVan } from '../../../../utils/rotaAtiva';

// Sem GOOGLE_MAPS_API_KEY (ou no web), usa o fallback sem mapa nativo.
const MAPA_DISPONIVEL = Boolean(MapView) && Boolean(Constants.expoConfig?.extra?.googleMaps?.apiKey);

const SAO_PAULO = { latitude: -23.5613, longitude: -46.6565, latitudeDelta: 0.06, longitudeDelta: 0.06 };

function coordenada(endereco) {
  const latitude = parseFloat(endereco?.latitude);
  const longitude = parseFloat(endereco?.longitude);
  if (isNaN(latitude) || isNaN(longitude)) return null;
  return { latitude, longitude };
}

export default function RotaScreen() {
  const { id } = useLocalSearchParams();
  const { dados, erro, recarregar } = useCarregar(async () => {
    const [itinerario, paradas, faltasHoje] = await Promise.all([
      buscarItinerario(id),
      buscarParadas(id),
      listarFaltasDaRota(id).catch(() => []),
    ]);
    return { itinerario, paradas, faltasHoje: Array.isArray(faltasHoje) ? faltasHoje : [] };
  }, [id]);

  if (!dados) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.list}>
          <BackHeader title="Rota" subtitle="Mapa e chamada de presença" />
          <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <RotaEmAndamento
      itinerario={dados.itinerario}
      paradasApi={dados.paradas}
      faltasHoje={dados.faltasHoje}
    />
  );
}

function RotaEmAndamento({ itinerario, paradasApi, faltasHoje = [] }) {
  const mapRef = useRef(null);
  const [localizacaoPermitida, setLocalizacaoPermitida] = useState(false);
  const [caminho, setCaminho] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [checklistVisivel, setChecklistVisivel] = useState(false);
  const [modoDirecao, setModoDirecao] = useState(false);
  const [pulandoFaltantes, setPulandoFaltantes] = useState(false);
  const [paradasReotimizadas, setParadasReotimizadas] = useState(null);
  const [reotimizando, setReotimizando] = useState(false);
  const [nomeMotorista, setNomeMotorista] = useState(null);
  const { contatoResponsavel } = useFinanceiro();

  useEffect(() => {
    let ativo = true;
    buscarUsuario()
      .then((perfil) => {
        if (ativo && perfil?.name) setNomeMotorista(perfil.name);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  // O recarregamento no foco devolve arrays novos; a chave evita refazer o caminho no Google sem mudança real.
  const chaveParadas = JSON.stringify(paradasApi);
  const paradasBase = useMemo(
    () =>
      buildTrajeto(JSON.parse(chaveParadas)).map((parada) => ({
        ...parada,
        endereco: formatEndereco(parada.address),
        coordenada: coordenada(parada.address),
      })),
    [chaveParadas]
  );
  const paradas = useMemo(() => {
    if (paradasReotimizadas) return paradasReotimizadas;
    if (pulandoFaltantes && faltasHoje.length) {
      return filtrarParadasSemFaltantes(paradasBase, faltasHoje);
    }
    return paradasBase;
  }, [paradasBase, paradasReotimizadas, pulandoFaltantes, faltasHoje]);
  const pontosMapa = useMemo(() => paradas.filter((p) => p.coordenada), [paradas]);

  const alternarPularFaltantes = async () => {
    if (pulandoFaltantes) {
      setPulandoFaltantes(false);
      setParadasReotimizadas(null);
      return;
    }
    const filtradas = filtrarParadasSemFaltantes(paradasBase, faltasHoje);
    setPulandoFaltantes(true);
    setReotimizando(true);
    try {
      const { payload } = montarRequisicaoOtimizacao(filtradas, {
        tipoViagem: itinerario.routeType,
      });
      if (payload) {
        const resposta = await otimizarRota(payload);
        setParadasReotimizadas(aplicarOrdemOtimizada(filtradas, resposta));
      } else {
        setParadasReotimizadas(filtradas);
      }
    } catch {
      // Mesmo se o otimizador externo estiver indisponível, mantemos os faltantes fora da rota de hoje.
      setParadasReotimizadas(filtradas);
    } finally {
      setReotimizando(false);
    }
  };

  const resumo = caminho
    ? { distanciaTotal: caminho.distanciaMetros, tempoTotal: caminho.duracaoSegundos }
    : null;

  useEffect(() => {
    let ativo = true;

    (async () => {
      let origem = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        const permitido = status === 'granted';
        if (ativo) setLocalizacaoPermitida(permitido);
        if (permitido) {
          const posicao =
            (await Location.getLastKnownPositionAsync()) ??
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          if (posicao) origem = { latitude: posicao.coords.latitude, longitude: posicao.coords.longitude };
        }
      } catch (error) {
        console.warn('[rota] localização indisponível:', error.message);
      }

      const pontos = pontosMapa.map((p) => p.coordenada);
      if (origem) pontos.unshift(origem);
      if (pontos.length < 2) return;

      try {
        const resultado = await buscarCaminhoPelasRuas(pontos);
        if (ativo) setCaminho(resultado);
      } catch (error) {
        console.warn('[rota] caminho pelas ruas indisponível:', error.message);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [pontosMapa]);

  const {
    chamada,
    pendentesOffline,
    sincronizarFilaOffline,
    iniciarChamada,
    marcarPresenca,
    finalizarChamada,
    cancelarChamada,
  } = useChamada();
  const encerradaRef = useRef(false);

  const alunosTrajeto = useMemo(
    () =>
      paradasBase
        .filter((p) => p.tipo === 'aluno')
        .map((p) => ({
          id: p.id,
          nome: p.nome,
          endereco: p.endereco,
          bairro: p.address?.neighborhood ?? null,
          rua: p.address?.street ?? null,
        })),
    [paradasBase]
  );

  const abrirChamada = useCallback(() => {
    if (encerradaRef.current) return;
    iniciarChamada(itinerario, alunosTrajeto).catch((e) =>
      Alert.alert('Não foi possível iniciar a chamada', e.message, [
        { text: 'Voltar', style: 'cancel', onPress: () => router.back() },
        { text: 'Tentar novamente', onPress: abrirChamada },
      ])
    );
  }, [itinerario, alunosTrajeto, iniciarChamada]);

  useEffect(() => {
    abrirChamada();
  }, [abrirChamada]);

  const chamadaAtiva = chamada?.itinerarioId === itinerario.id ? chamada : null;
  const presencas = chamadaAtiva?.presencas ?? {};

  useEffect(() => {
    const attendanceId = chamadaAtiva?.id;
    if (!attendanceId || !localizacaoPermitida) return undefined;

    let ativo = true;
    let assinatura = null;
    let ultimoEnvioMs = 0;

    const publicar = (coords) => {
      if (!ativo || !coords) return;
      const agora = Date.now();
      if (agora - ultimoEnvioMs < 8000) return;
      ultimoEnvioMs = agora;
      const speedKmh =
        typeof coords.speed === 'number' && Number.isFinite(coords.speed) && coords.speed >= 0
          ? Number((coords.speed * 3.6).toFixed(1))
          : null;
      enviarLocalizacaoChamada(attendanceId, {
        latitude: coords.latitude,
        longitude: coords.longitude,
        speedKmh,
      }).catch(() => {});
    };

    (async () => {
      try {
        const atual =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (atual?.coords) publicar(atual.coords);
      } catch {
        // segue aguardando eventos do watchPositionAsync
      }
      if (!ativo) return;
      try {
        assinatura = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 10000,
            distanceInterval: 25,
          },
          (posicao) => {
            if (posicao?.coords) publicar(posicao.coords);
          }
        );
      } catch (e) {
        console.warn('[rota] envio de posição ao vivo indisponível:', e.message);
      }
    })();

    return () => {
      ativo = false;
      assinatura?.remove?.();
    };
  }, [chamadaAtiva?.id, localizacaoPermitida]);
  const totalAlunos = paradas.filter((p) => p.tipo === 'aluno').length;
  const contagem = contarPresencas(presencas);
  const pendentesEntrega = useMemo(() => alunosAindaNaVan(chamadaAtiva), [chamadaAtiva]);
  const proximaParada = useMemo(
    () => proximaParadaDaRota(paradas, chamadaAtiva, itinerario.routeType),
    [paradas, chamadaAtiva, itinerario.routeType]
  );

  const abrirUrlExterna = async (url, erroMensagem) => {
    if (!url) {
      Alert.alert('Endereço indisponível', 'Esta parada não possui endereço ou coordenadas válidas.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Aplicativo indisponível', erroMensagem);
    }
  };

  const abrirNoWaze = (parada) =>
    abrirUrlExterna(montarLinkWazeNavegacao(parada), 'Não foi possível abrir o Waze neste aparelho.');

  const abrirNoMaps = (parada) =>
    abrirUrlExterna(
      montarLinkGoogleMapsNavegacao(parada),
      'Não foi possível abrir o Google Maps neste aparelho.'
    );

  const escolherAppNavegacao = (parada) => {
    Alert.alert('Abrir navegação', `Ir para ${parada.nome} usando:`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Waze', onPress: () => abrirNoWaze(parada) },
      { text: 'Google Maps', onPress: () => abrirNoMaps(parada) },
    ]);
  };

  const avisarChegando = async (parada) => {
    if (!parada || parada.tipo !== 'aluno') return;
    let contato = contatoResponsavel(parada.id);
    if (!contato?.telefone) {
      try {
        const detalhe = await buscarAluno(parada.id);
        contato = selecionarResponsavelCobranca(detalhe?.guardians);
      } catch {
        // segue para alerta amigável
      }
    }
    if (!contato?.telefone) {
      Alert.alert(
        'Responsável sem telefone',
        `Cadastre um telefone válido para o responsável de ${parada.nome} para enviar o aviso pelo WhatsApp.`
      );
      return;
    }
    const link = montarLinkChegandoWhatsApp({
      telefone: contato.telefone,
      nomeAluno: parada.nome,
      nomeResponsavel: contato.nome || parada.responsavel,
      nomeMotorista,
      minutos: 5,
      tipoViagem: itinerario.routeType,
    });
    await abrirUrlExterna(link, 'Não foi possível abrir o WhatsApp neste aparelho.');
  };

  const linhaRota = caminho?.coordenadas ?? pontosMapa.map((p) => p.coordenada);

  const enquadrarMapa = (animated = false) => {
    if (linhaRota.length < 2) return;
    mapRef.current?.fitToCoordinates(linhaRota, {
      edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
      animated,
    });
  };

  useEffect(() => {
    if (caminho) enquadrarMapa(true);
  }, [caminho]);

  const encerrar = async (acao, tituloErro, aoConcluir) => {
    setEnviando(true);
    try {
      await acao();
      encerradaRef.current = true;
      aoConcluir();
    } catch (e) {
      Alert.alert(tituloErro, e.message);
    } finally {
      setEnviando(false);
    }
  };

  const executarFinalizacao = () =>
    encerrar(finalizarChamada, 'Não foi possível finalizar', () => {
      setChecklistVisivel(false);
      Alert.alert('Chamada finalizada', 'Presenças registradas com sucesso!', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    });

  const finalizar = () => {
    if (pendentesEntrega.length > 0) {
      setChecklistVisivel(true);
      return;
    }
    Alert.alert(
      'Finalizar rota',
      `Na van: ${contagem.aBordo} | Entregues: ${contagem.entregues} | Ausentes: ${contagem.ausentes}\n\n` +
        'Quem não foi marcado fica como ausente. Deseja finalizar a chamada?',
      [
        { text: 'Voltar', style: 'cancel' },
        { text: 'Sim, finalizar', onPress: executarFinalizacao },
      ]
    );
  };

  const cancelar = () => {
    Alert.alert('Cancelar chamada', 'Tem certeza? Todos os registros serão perdidos.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Sim, cancelar',
        style: 'destructive',
        onPress: () => encerrar(cancelarChamada, 'Não foi possível cancelar', () => router.back()),
      },
    ]);
  };

  const renderParada = ({ item, index }) => (
    <ParadaRotaCard
      parada={item}
      index={index}
      statusAtual={presencas[item.id]}
      desabilitado={!chamadaAtiva || enviando}
      modoDirecao={modoDirecao}
      ehProxima={proximaParada?.key === item.key}
      onMarcarPresenca={marcarPresenca}
      onNavegar={escolherAppNavegacao}
      onAvisarChegando={avisarChegando}
    />
  );

  const etapaLabel =
    proximaParada?.etapa === 'escola'
      ? 'Próxima escola'
      : proximaParada?.etapa === 'entrega'
        ? 'Próxima entrega'
        : 'Próxima parada';

  const indiceProxima = proximaParada
    ? paradas.findIndex((p) => p.key === proximaParada.key)
    : -1;
  const statusProxima = proximaParada ? presencas[proximaParada.id] : null;
  const proximaAcaoPrincipal = statusProxima === 'PRESENTE' ? 'ENTREGUE' : 'PRESENTE';

  return (
    <SafeAreaView style={[styles.safe, modoDirecao && styles.safeDark]} edges={['top', 'bottom']}>
      {modoDirecao ? (
        <View style={styles.drivingTopBar}>
          <TouchableOpacity
            style={styles.drivingBackBtn}
            onPress={() => router.back()}
            accessibilityLabel="Voltar"
          >
            <Ionicons name="arrow-back" size={22} color={colors.drivingText} />
          </TouchableOpacity>
          <View style={styles.drivingTopInfo}>
            <Text style={styles.drivingTopTitle} numberOfLines={1}>
              {itinerario.name}
            </Text>
            <Text style={styles.drivingTopMeta}>
              Na van: {contagem.aBordo}/{totalAlunos} • Entregues: {contagem.entregues}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.drivingMicBtn}
            onPress={() =>
              router.push({ pathname: '/(app)/assistente', params: { acionarVoz: String(Date.now()) } })
            }
            accessibilityRole="button"
            accessibilityLabel="Falar com o Assistente IA"
          >
            <Ionicons name="mic" size={22} color={colors.drivingBg} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.drivingToggleBtnAtivo}
            onPress={() => setModoDirecao(false)}
            accessibilityRole="button"
            accessibilityLabel="Sair do Modo Direção"
          >
            <Ionicons name="sunny-outline" size={18} color={colors.drivingBg} />
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.topHeader}>
            <TouchableOpacity style={styles.topBackBtn} onPress={() => router.back()} accessibilityLabel="Voltar">
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </TouchableOpacity>
            <View style={styles.topHeaderInfo}>
              <Text style={styles.topHeaderTitle} numberOfLines={1}>
                {itinerario.name}
              </Text>
              <View style={styles.liveRow}>
                <View style={styles.livePill}>
                  <PontoPulsante cor={colors.success} tamanho={6} />
                  <Text style={styles.livePillText}>
                    AO VIVO • {contagem.aBordo}/{totalAlunos} na van
                  </Text>
                </View>
              </View>
            </View>
            <TouchableOpacity
              style={styles.modoDirecaoPill}
              onPress={() => setModoDirecao(true)}
              accessibilityRole="button"
              accessibilityLabel="Ativar Modo Direção"
            >
              <Ionicons name="car-sport" size={15} color={colors.white} />
              <Text style={styles.modoDirecaoBtnTexto}>Direção</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.mapWrap}>
            {MAPA_DISPONIVEL ? (
              <MapView
                ref={mapRef}
                style={StyleSheet.absoluteFill}
                initialRegion={pontosMapa[0] ? { ...SAO_PAULO, ...pontosMapa[0].coordenada } : SAO_PAULO}
                onMapReady={() => enquadrarMapa()}
                toolbarEnabled={false}
                showsUserLocation={localizacaoPermitida}
                showsMyLocationButton={localizacaoPermitida}
              >
                {linhaRota.length > 1 ? (
                  <Polyline
                    coordinates={linhaRota}
                    strokeColor={colors.primary}
                    strokeWidth={4}
                    lineDashPattern={caminho ? undefined : [8, 6]}
                  />
                ) : null}
                {pontosMapa.map((p) => {
                  const isEscola = p.tipo === 'escola';
                  return (
                    <Marker key={p.key} coordinate={p.coordenada} title={p.nome} description={p.endereco}>
                      <View style={[styles.pin, isEscola ? styles.pinEscola : styles.pinAluno]}>
                        <Text style={styles.pinText}>{paradas.indexOf(p) + 1}</Text>
                      </View>
                    </Marker>
                  );
                })}
              </MapView>
            ) : (
              <View style={styles.mapaIndisponivel}>
                <Ionicons name="map-outline" size={28} color={colors.textSecondary} />
                <Text style={styles.mapaIndisponivelTexto}>
                  Mapa indisponível neste build (sem chave do Google Maps).
                </Text>
              </View>
            )}

            {resumo ? (
              <View style={styles.mapFloatLeft}>
                <Ionicons name="time-outline" size={13} color={colors.text} />
                <Text style={styles.mapFloatText}>
                  {Math.round(resumo.tempoTotal / 60)} min • {(resumo.distanciaTotal / 1000).toFixed(1)} km
                </Text>
              </View>
            ) : null}

            {faltasHoje.length > 0 ? (
              <TouchableOpacity
                style={styles.mapFloatRight}
                onPress={alternarPularFaltantes}
                disabled={reotimizando}
                accessibilityRole="button"
              >
                <Ionicons
                  name={pulandoFaltantes ? 'refresh-outline' : 'sparkles'}
                  size={13}
                  color={colors.primaryDark}
                />
                <Text style={styles.mapFloatRightText}>
                  {reotimizando
                    ? 'Otimizando…'
                    : pulandoFaltantes
                      ? 'Mostrar todos'
                      : `Pular ${faltasHoje.length} ${faltasHoje.length === 1 ? 'falta' : 'faltas'}`}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      )}

      <FlatList
        data={paradas}
        keyExtractor={(item) => item.key}
        renderItem={renderParada}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {pendentesOffline > 0 ? (
              <TouchableOpacity
                style={styles.offlineBanner}
                onPress={sincronizarFilaOffline}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Sincronizar presenças salvas offline"
              >
                <Ionicons name="cloud-offline-outline" size={16} color={colors.warningText} />
                <Text style={styles.offlineBannerTexto}>
                  {pendentesOffline === 1
                    ? '1 presença salva offline • Toque para sincronizar'
                    : `${pendentesOffline} presenças salvas offline • Toque para sincronizar`}
                </Text>
              </TouchableOpacity>
            ) : null}
            {faltasHoje.length > 0 ? (
              <View style={styles.faltasBanner}>
                <View style={styles.faltasBannerTopo}>
                  <Ionicons name="information-circle" size={18} color={colors.info} />
                  <View style={styles.faltasBannerInfo}>
                    <Text style={styles.faltasBannerTitulo}>
                      {faltasHoje.length === 1
                        ? '1 falta avisada pelo responsável'
                        : `${faltasHoje.length} faltas avisadas pelos responsáveis`}
                    </Text>
                    <Text style={styles.faltasBannerLista} numberOfLines={2}>
                      {faltasHoje
                        .map((f) => (f.reason ? `${f.studentName} (${f.reason})` : f.studentName))
                        .join(', ')}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.reotimizarBtn}
                  onPress={alternarPularFaltantes}
                  disabled={reotimizando}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name={pulandoFaltantes ? 'refresh-outline' : 'sparkles-outline'}
                    size={15}
                    color={colors.white}
                  />
                  <Text style={styles.reotimizarTexto}>
                    {reotimizando
                      ? 'Reotimizando rota…'
                      : pulandoFaltantes
                        ? 'Faltantes pulados • Mostrar todos'
                        : 'Pular faltantes e reotimizar rota'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {!modoDirecao ? (
              <>
                <Text style={styles.title}>{itinerario.name}</Text>
                <Text style={styles.subtitle}>
                  {horaCurta(itinerario.startTime) || '--:--'} - {horaCurta(itinerario.endTime) || '--:--'} •{' '}
                  {TIPO_VIAGEM_LABELS[itinerario.routeType] ?? itinerario.routeType}
                </Text>

                <View style={styles.resumo}>
                  <View style={styles.resumoItem}>
                    <Ionicons name="car-outline" size={18} color={colors.textSecondary} />
                    <Text style={styles.resumoValue}>
                      {resumo ? `${(resumo.distanciaTotal / 1000).toFixed(2)} km` : '—'}
                    </Text>
                    <Text style={styles.resumoLabel}>Distância</Text>
                  </View>
                  <View style={styles.resumoDivider} />
                  <View style={styles.resumoItem}>
                    <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
                    <Text style={styles.resumoValue}>
                      {resumo ? `${Math.round(resumo.tempoTotal / 60)} min` : '—'}
                    </Text>
                    <Text style={styles.resumoLabel}>Duração</Text>
                  </View>
                  <View style={styles.resumoDivider} />
                  <View style={styles.resumoItem}>
                    <Ionicons name="people-outline" size={18} color={colors.textSecondary} />
                    <Text style={styles.resumoValue}>
                      {contagem.aBordo}/{totalAlunos}
                    </Text>
                    <Text style={styles.resumoLabel}>Na van</Text>
                  </View>
                </View>
              </>
            ) : null}

            {proximaParada ? (
              <View style={[styles.proximaCard, modoDirecao && styles.proximaCardDark]}>
                <View style={styles.proximaTopBar}>
                  <View style={[styles.proximaPill, modoDirecao && styles.proximaPillDark]}>
                    <Ionicons
                      name={proximaParada.tipo === 'escola' ? 'school' : 'navigate-circle'}
                      size={13}
                      color={modoDirecao ? colors.drivingBg : colors.primaryDark}
                    />
                    <Text style={[styles.proximaLabel, modoDirecao && styles.proximaLabelDark]}>
                      {indiceProxima >= 0 ? `PARADA ${indiceProxima + 1} • ` : ''}
                      {etapaLabel}
                    </Text>
                  </View>
                  {!modoDirecao ? (
                    <TouchableOpacity
                      style={styles.vozMiniBtn}
                      onPress={() =>
                        router.push({
                          pathname: '/(app)/assistente',
                          params: { acionarVoz: String(Date.now()) },
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Falar presença por voz"
                    >
                      <Ionicons name="mic" size={14} color={colors.white} />
                      <Text style={styles.vozMiniText}>Por voz</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <Text
                  style={[styles.proximaNome, modoDirecao && styles.proximaNomeDark]}
                  numberOfLines={1}
                >
                  {proximaParada.nome}
                </Text>
                {proximaParada.endereco || proximaParada.escola ? (
                  <Text
                    style={[styles.proximaEnd, modoDirecao && styles.proximaEndDark]}
                    numberOfLines={2}
                  >
                    {proximaParada.endereco || proximaParada.escola}
                  </Text>
                ) : null}

                <View style={styles.proximaAcoes}>
                  <TouchableOpacity
                    style={[styles.acaoRapidaBtn, modoDirecao && styles.acaoRapidaBtnDark]}
                    onPress={() => abrirNoWaze(proximaParada)}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir ${proximaParada.nome} no Waze`}
                  >
                    <Ionicons
                      name="navigate-outline"
                      size={modoDirecao ? 18 : 15}
                      color={modoDirecao ? colors.drivingInfo : colors.info}
                    />
                    <Text
                      style={[
                        styles.acaoRapidaTexto,
                        { color: modoDirecao ? colors.drivingInfo : colors.info },
                        modoDirecao && styles.acaoRapidaTextoDark,
                      ]}
                    >
                      Waze
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.acaoRapidaBtn, modoDirecao && styles.acaoRapidaBtnDark]}
                    onPress={() => abrirNoMaps(proximaParada)}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir ${proximaParada.nome} no Google Maps`}
                  >
                    <Ionicons
                      name="map-outline"
                      size={modoDirecao ? 18 : 15}
                      color={modoDirecao ? colors.drivingPrimary : colors.primaryDark}
                    />
                    <Text
                      style={[
                        styles.acaoRapidaTexto,
                        { color: modoDirecao ? colors.drivingPrimary : colors.primaryDark },
                        modoDirecao && styles.acaoRapidaTextoDark,
                      ]}
                    >
                      Maps
                    </Text>
                  </TouchableOpacity>
                  {proximaParada.tipo === 'aluno' ? (
                    <TouchableOpacity
                      style={[
                        styles.acaoRapidaBtn,
                        styles.acaoWhatsappBtn,
                        modoDirecao && styles.acaoRapidaBtnGrande,
                      ]}
                      onPress={() => avisarChegando(proximaParada)}
                      accessibilityRole="button"
                      accessibilityLabel={`Avisar chegando em 5 minutos para ${proximaParada.nome}`}
                    >
                      <Ionicons name="logo-whatsapp" size={modoDirecao ? 18 : 15} color={colors.white} />
                      <Text style={[styles.acaoWhatsappTexto, modoDirecao && styles.acaoRapidaTextoDark]}>
                        Chegando
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {proximaParada.tipo === 'aluno' ? (
                  <View style={styles.proximaPresencaRow}>
                    <BotaoAnimado
                      style={styles.presencaPrincipalWrap}
                      contentStyle={[
                        styles.presencaPrincipalBtn,
                        proximaAcaoPrincipal === 'ENTREGUE' && styles.presencaEntregueBtn,
                        modoDirecao && styles.presencaPrincipalBtnDark,
                      ]}
                      disabled={!chamadaAtiva || enviando}
                      onPress={() => marcarPresenca(proximaParada.id, proximaAcaoPrincipal)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        proximaAcaoPrincipal === 'ENTREGUE'
                          ? `Marcar ${proximaParada.nome} como entregue`
                          : `Marcar ${proximaParada.nome} como embarcou na van`
                      }
                    >
                      <Ionicons
                        name={proximaAcaoPrincipal === 'ENTREGUE' ? 'checkmark-done' : 'checkmark-circle'}
                        size={18}
                        color={colors.white}
                      />
                      <Text style={styles.presencaPrincipalText}>
                        {proximaAcaoPrincipal === 'ENTREGUE' ? 'Entregue' : 'Embarcou na Van'}
                      </Text>
                    </BotaoAnimado>

                    <BotaoAnimado
                      style={styles.presencaFaltouWrap}
                      contentStyle={[styles.presencaFaltouBtn, modoDirecao && styles.presencaFaltouBtnDark]}
                      disabled={!chamadaAtiva || enviando}
                      onPress={() => marcarPresenca(proximaParada.id, 'AUSENTE')}
                      accessibilityRole="button"
                      accessibilityLabel={`Marcar ${proximaParada.nome} como faltou`}
                    >
                      <Text
                        style={[
                          styles.presencaFaltouText,
                          modoDirecao && styles.presencaFaltouTextDark,
                        ]}
                      >
                        Faltou
                      </Text>
                    </BotaoAnimado>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.legenda}>
              <View style={styles.legendaItem}>
                <View style={[styles.legendaDot, { backgroundColor: colors.primary }]} />
                <Text style={[styles.legendaText, modoDirecao && styles.legendaTextDark]}>Aluno</Text>
              </View>
              <View style={styles.legendaItem}>
                <View style={[styles.legendaDot, { backgroundColor: colors.success }]} />
                <Text style={[styles.legendaText, modoDirecao && styles.legendaTextDark]}>Escola</Text>
              </View>
              <Text style={[styles.swipeHint, modoDirecao && styles.legendaTextDark]}>
                Deslize para marcar
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>Este itinerário não possui alunos ou escolas cadastradas.</Text>
        }
      />

      <View style={[styles.footer, modoDirecao && styles.footerDark]}>
        <Button
          title="Cancelar"
          variant="outline"
          onPress={cancelar}
          disabled={!chamadaAtiva || enviando}
          style={[styles.footerBtn, modoDirecao && styles.footerBtnDarkOutline]}
        />
        <Button
          title="Finalizar Rota"
          onPress={finalizar}
          loading={enviando}
          disabled={!chamadaAtiva}
          style={styles.footerBtn}
        />
      </View>

      <ChecklistFinalizacaoModal
        visible={checklistVisivel}
        alunosNaVan={pendentesEntrega}
        enviando={enviando}
        onMarcarEntregue={(alunoId) => marcarPresenca(alunoId, 'ENTREGUE')}
        onConfirmarFinalizacao={executarFinalizacao}
        onFechar={() => setChecklistVisivel(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  safeDark: { backgroundColor: colors.drivingBg },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderInfo: { flex: 1 },
  topHeaderTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  liveRow: { flexDirection: 'row', marginTop: 3 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.successBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  livePillText: { fontSize: 11, fontWeight: '800', color: colors.successAlt },
  modoDirecaoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.drivingBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 36,
  },
  mapWrap: {
    height: 220,
    backgroundColor: colors.infoBg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  mapFloatLeft: {
    position: 'absolute',
    bottom: 12,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  mapFloatText: { fontSize: 11, fontWeight: '800', color: colors.text },
  mapFloatRight: {
    position: 'absolute',
    bottom: 12,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  mapFloatRightText: { fontSize: 11, fontWeight: '800', color: colors.primaryDark },
  modoDirecaoBtnTexto: { color: colors.white, fontSize: 12, fontWeight: '700' },
  drivingTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.drivingCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.drivingBorder,
  },
  drivingBackBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.drivingCardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drivingTopInfo: { flex: 1 },
  drivingTopTitle: { fontSize: 17, fontWeight: '700', color: colors.drivingText },
  drivingTopMeta: { marginTop: 2, fontSize: 13, fontWeight: '600', color: colors.drivingPrimary },
  drivingMicBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.drivingPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drivingToggleBtnAtivo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.drivingText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  pinAluno: { backgroundColor: colors.primary },
  pinEscola: { backgroundColor: colors.success },
  pinText: { color: colors.white, fontWeight: '700', fontSize: 12 },
  list: { paddingHorizontal: 20, paddingBottom: 16 },
  listHeader: { paddingTop: 14, marginBottom: 10 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.warningBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  offlineBannerTexto: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.warningText },
  faltasBanner: {
    backgroundColor: colors.infoBg,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 10,
  },
  faltasBannerTopo: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  faltasBannerInfo: { flex: 1 },
  faltasBannerTitulo: { fontSize: 13, fontWeight: '700', color: colors.info },
  faltasBannerLista: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  reotimizarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.info,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  reotimizarTexto: { color: colors.white, fontSize: 12, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  resumo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    marginTop: 14,
  },
  resumoItem: { flex: 1, alignItems: 'center', gap: 2 },
  resumoValue: { fontSize: 15, fontWeight: '700', color: colors.text },
  resumoLabel: { fontSize: 11, color: colors.textMuted },
  resumoDivider: { width: 1, height: 36, backgroundColor: colors.borderLight },
  proximaCard: {
    marginTop: 12,
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 15,
    gap: 8,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  proximaCardDark: {
    marginTop: 0,
    backgroundColor: colors.drivingCard,
    borderColor: colors.drivingPrimary,
    borderWidth: 2,
    padding: 16,
    gap: 8,
  },
  proximaTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  proximaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  proximaPillDark: { backgroundColor: colors.drivingPrimary },
  proximaLabel: { fontSize: 11, fontWeight: '800', color: colors.primaryDark, textTransform: 'uppercase' },
  proximaLabelDark: { fontSize: 12, color: colors.drivingBg },
  vozMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  vozMiniText: { fontSize: 11, fontWeight: '800', color: colors.white },
  proximaNome: { fontSize: 19, fontWeight: '800', color: colors.text },
  proximaNomeDark: { fontSize: 22, color: colors.drivingText },
  proximaEnd: { fontSize: 13, color: colors.textSecondary },
  proximaEndDark: { fontSize: 15, color: colors.drivingTextSecondary },
  proximaAcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  proximaPresencaRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  presencaPrincipalWrap: { flex: 2 },
  presencaPrincipalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.success,
  },
  presencaEntregueBtn: { backgroundColor: colors.info },
  presencaPrincipalBtnDark: { minHeight: 54 },
  presencaPrincipalText: { fontSize: 14, fontWeight: '800', color: colors.white },
  presencaFaltouWrap: { flex: 1 },
  presencaFaltouBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.errorBg,
    backgroundColor: colors.errorBg,
  },
  presencaFaltouBtnDark: {
    minHeight: 54,
    backgroundColor: colors.drivingCardAlt,
    borderColor: colors.drivingError,
  },
  presencaFaltouText: { fontSize: 14, fontWeight: '800', color: colors.error },
  presencaFaltouTextDark: { color: colors.drivingError },
  acaoRapidaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundAlt,
  },
  acaoRapidaBtnDark: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderColor: colors.drivingBorder,
    backgroundColor: colors.drivingCardAlt,
  },
  acaoRapidaBtnGrande: { minHeight: 48, paddingHorizontal: 16 },
  acaoRapidaTexto: { fontSize: 13, fontWeight: '700' },
  acaoRapidaTextoDark: { fontSize: 15 },
  acaoWhatsappBtn: {
    flex: 1,
    backgroundColor: colors.whatsapp,
    borderColor: colors.whatsapp,
  },
  acaoWhatsappTexto: { color: colors.white, fontSize: 13, fontWeight: '700' },
  legenda: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12 },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendaDot: { width: 10, height: 10, borderRadius: 5 },
  legendaText: { fontSize: 12, color: colors.textSecondary },
  legendaTextDark: { color: colors.drivingTextSecondary },
  swipeHint: { marginLeft: 'auto', fontSize: 11, color: colors.textMuted, fontStyle: 'italic' },
  separator: { height: 8 },
  mapaIndisponivel: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 8 },
  mapaIndisponivelTexto: { color: colors.textSecondary, textAlign: 'center' },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerDark: {
    backgroundColor: colors.drivingCard,
    borderTopColor: colors.drivingBorder,
  },
  footerBtn: { flex: 1, borderRadius: 14 },
  footerBtnDarkOutline: {
    backgroundColor: colors.drivingCardAlt,
    borderColor: colors.drivingPrimary,
  },
});
