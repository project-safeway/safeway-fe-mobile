import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { PontoPulsante } from '../../../../components/Animacoes';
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
import { formatEndereco } from '../../../../utils/formatters';
import { buscarCaminhoPelasRuas } from '../../../../services/rotas';
import { contarPresencas, useChamada } from '../../../../contexts/ChamadaContext';
import { useFinanceiro } from '../../../../contexts/FinanceiroContext';
import { selecionarResponsavelCobranca } from '../../../../utils/cobranca';
import {
  MAX_PARADAS_GOOGLE_MAPS,
  montarLinkChegandoWhatsApp,
  montarLinkGoogleMapsNavegacao,
  montarLinkGoogleMapsRotaCompleta,
  montarLinkWazeNavegacao,
  paradasRestantesDaRota,
  proximaParadaDaRota,
} from '../../../../utils/navegacao';
import { aplicarOrdemOtimizada, montarRequisicaoOtimizacao } from '../../../../utils/otimizacaoRota';
import { filtrarParadasSemFaltantes } from '../../../../utils/responsavel';
import { alunosAindaNaVan } from '../../../../utils/rotaAtiva';

// Sem GOOGLE_MAPS_API_KEY (ou no web), usa o fallback sem mapa nativo.
const MAPA_DISPONIVEL = Boolean(MapView) && Boolean(Constants.expoConfig?.extra?.googleMaps?.apiKey);

const SAO_PAULO = { latitude: -23.5613, longitude: -46.6565, latitudeDelta: 0.06, longitudeDelta: 0.06 };

// Sobrevive à remontagem da tela (voltar do assistente), para não redesenhar a linha reta enquanto busca de novo.
const caminhosEmCache = new Map();

function coordenada(endereco) {
  const latitude = parseFloat(endereco?.latitude);
  const longitude = parseFloat(endereco?.longitude);
  if (isNaN(latitude) || isNaN(longitude)) return null;
  return { latitude, longitude };
}

export default function RotaScreen() {
  const { t } = useTranslation('itinerarios');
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
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.list}>
          <BackHeader title={t('rota.titulo')} subtitle={t('rota.subtitulo')} />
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
  const { t } = useTranslation('itinerarios');
  const mapRef = useRef(null);
  const [localizacaoPermitida, setLocalizacaoPermitida] = useState(false);
  const [caminho, setCaminho] = useState(null);
  const [caminhoFalhou, setCaminhoFalhou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [checklistVisivel, setChecklistVisivel] = useState(false);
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

  const chaveCaminho = `${itinerario.id}:${JSON.stringify(pontosMapa.map((p) => p.coordenada))}`;

  useEffect(() => {
    let ativo = true;
    const emCache = caminhosEmCache.get(chaveCaminho) ?? null;
    setCaminho(emCache);
    setCaminhoFalhou(false);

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
        const resultado = { ...(await buscarCaminhoPelasRuas(pontos)), versao: Date.now() };
        caminhosEmCache.set(chaveCaminho, resultado);
        if (ativo) setCaminho(resultado);
      } catch (error) {
        console.warn('[rota] caminho pelas ruas indisponível:', error.message);
        if (ativo && !emCache) setCaminhoFalhou(true);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [chaveCaminho]);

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
      Alert.alert(t('rota.erroIniciarChamada'), e.message, [
        { text: t('comum:acoes.voltar'), style: 'cancel', onPress: () => router.back() },
        { text: t('comum:acoes.tentarNovamente'), onPress: abrirChamada },
      ])
    );
  }, [itinerario, alunosTrajeto, iniciarChamada, t]);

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
      Alert.alert(t('rota.enderecoIndisponivelTitulo'), t('rota.enderecoIndisponivelMensagem'));
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t('rota.appIndisponivel'), erroMensagem);
    }
  };

  const abrirNoWaze = (parada) =>
    abrirUrlExterna(montarLinkWazeNavegacao(parada), t('rota.erroAbrirWaze'));

  const abrirNoMaps = (parada) =>
    abrirUrlExterna(montarLinkGoogleMapsNavegacao(parada), t('rota.erroAbrirMaps'));

  const escolherAppNavegacao = (parada) => {
    Alert.alert(t('rota.abrirNavegacaoTitulo'), t('rota.abrirNavegacaoMensagem', { nome: parada.nome }), [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      { text: 'Waze', onPress: () => abrirNoWaze(parada) },
      { text: 'Google Maps', onPress: () => abrirNoMaps(parada) },
    ]);
  };

  const abrirRotaCompleta = () => {
    const restantes = paradasRestantesDaRota(paradas, chamadaAtiva, itinerario.routeType);
    const { url, incluidas, total } = montarLinkGoogleMapsRotaCompleta(restantes);
    if (!url) {
      Alert.alert(t('rota.nadaParaNavegarTitulo'), t('rota.nadaParaNavegarMensagem'));
      return;
    }
    const proxima = restantes[0];
    const avisoLimite =
      incluidas < total
        ? `\n\n${t('rota.avisoLimite', { max: MAX_PARADAS_GOOGLE_MAPS, incluidas })}`
        : '';
    Alert.alert(
      t('rota.abrirRotaTitulo'),
      `${t('rota.abrirRotaGoogle', { count: incluidas })}\n` +
        t('rota.abrirRotaWaze', { nome: proxima.nome }) +
        avisoLimite,
      [
        { text: t('comum:acoes.cancelar'), style: 'cancel' },
        { text: 'Waze', onPress: () => abrirNoWaze(proxima) },
        {
          text: 'Google Maps',
          onPress: () => abrirUrlExterna(url, t('rota.erroAbrirMaps')),
        },
      ]
    );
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
      Alert.alert(t('rota.semTelefoneTitulo'), t('rota.semTelefoneMensagem', { nome: parada.nome }));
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
    await abrirUrlExterna(link, t('rota.erroAbrirWhatsApp'));
  };

  const linhaReta = pontosMapa.map((p) => p.coordenada);
  const linhaRota = caminho?.coordenadas ?? linhaReta;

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
    encerrar(finalizarChamada, t('rota.erroFinalizar'), () => {
      setChecklistVisivel(false);
      Alert.alert(t('rota.finalizadaTitulo'), t('rota.finalizadaMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    });

  const finalizar = () => {
    if (pendentesEntrega.length > 0) {
      setChecklistVisivel(true);
      return;
    }
    Alert.alert(
      t('rota.finalizarTitulo'),
      `${t('rota.finalizarResumo', {
        aBordo: contagem.aBordo,
        entregues: contagem.entregues,
        ausentes: contagem.ausentes,
      })}\n\n` + t('rota.finalizarMensagem'),
      [
        { text: t('comum:acoes.voltar'), style: 'cancel' },
        { text: t('rota.simFinalizar'), onPress: executarFinalizacao },
      ]
    );
  };

  const cancelar = () => {
    Alert.alert(t('rota.cancelarTitulo'), t('rota.cancelarMensagem'), [
      { text: t('comum:acoes.voltar'), style: 'cancel' },
      {
        text: t('rota.simCancelar'),
        style: 'destructive',
        onPress: () => encerrar(cancelarChamada, t('rota.erroCancelar'), () => router.back()),
      },
    ]);
  };

  const renderParada = ({ item, index }) => (
    <ParadaRotaCard
      parada={item}
      index={index}
      statusAtual={presencas[item.id]}
      desabilitado={!chamadaAtiva || enviando}
      ehProxima={proximaParada?.key === item.key}
      onMarcarPresenca={marcarPresenca}
      onNavegar={escolherAppNavegacao}
      onAvisarChegando={avisarChegando}
    />
  );

  const etapaLabel =
    proximaParada?.etapa === 'escola'
      ? t('rota.proximaEscola')
      : proximaParada?.etapa === 'entrega'
        ? t('rota.proximaEntrega')
        : t('rota.proximaParada');

  const indiceProxima = proximaParada
    ? paradas.findIndex((p) => p.key === proximaParada.key)
    : -1;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topHeader}>
        <TouchableOpacity
          style={styles.topBackBtn}
          onPress={() => router.back()}
          accessibilityLabel={t('comum:acoes.voltar')}
        >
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
                {t('rota.aoVivo', { aBordo: contagem.aBordo, total: totalAlunos })}
              </Text>
            </View>
          </View>
        </View>
        <TouchableOpacity
          style={styles.direcaoPill}
          onPress={abrirRotaCompleta}
          accessibilityRole="button"
          accessibilityLabel={t('rota.direcaoAcessibilidade')}
        >
          <Ionicons name="navigate" size={15} color={colors.white} />
          <Text style={styles.direcaoTexto}>{t('rota.direcao')}</Text>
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
            {caminho ? (
              <Polyline
                key={`ruas-${caminho.versao}`}
                coordinates={caminho.coordenadas}
                strokeColor={colors.primary}
                strokeWidth={4}
              />
            ) : caminhoFalhou && linhaReta.length > 1 ? (
              <Polyline
                key="reta"
                coordinates={linhaReta}
                strokeColor={colors.primary}
                strokeWidth={4}
                lineDashPattern={[8, 6]}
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
            <Text style={styles.mapaIndisponivelTexto}>{t('rota.mapaIndisponivel')}</Text>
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
                ? t('rota.otimizando')
                : pulandoFaltantes
                  ? t('rota.mostrarTodos')
                  : t('rota.pularFaltas', { count: faltasHoje.length })}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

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
                accessibilityLabel={t('rota.sincronizarAcessibilidade')}
              >
                <Ionicons name="cloud-offline-outline" size={16} color={colors.warningText} />
                <Text style={styles.offlineBannerTexto}>
                  {t('rota.presencasOffline', { count: pendentesOffline })}
                </Text>
              </TouchableOpacity>
            ) : null}
            {faltasHoje.length > 0 ? (
              <View style={styles.faltasBanner}>
                <View style={styles.faltasBannerTopo}>
                  <Ionicons name="information-circle" size={18} color={colors.info} />
                  <View style={styles.faltasBannerInfo}>
                    <Text style={styles.faltasBannerTitulo}>
                      {t('rota.faltasAvisadas', { count: faltasHoje.length })}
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
                      ? t('rota.reotimizando')
                      : pulandoFaltantes
                        ? t('rota.faltantesPulados')
                        : t('rota.pularFaltantes')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {proximaParada ? (
              <ParadaRotaCard
                parada={proximaParada}
                index={indiceProxima >= 0 ? indiceProxima : 0}
                statusAtual={presencas[proximaParada.id]}
                desabilitado={!chamadaAtiva || enviando}
                destaque={etapaLabel}
                onMarcarPresenca={marcarPresenca}
                onNavegar={escolherAppNavegacao}
                onAvisarChegando={avisarChegando}
              />
            ) : null}

            <View style={styles.legenda}>
              <View style={styles.legendaItem}>
                <View style={[styles.legendaDot, { backgroundColor: colors.primary }]} />
                <Text style={styles.legendaText}>{t('rota.legendaAluno')}</Text>
              </View>
              <View style={styles.legendaItem}>
                <View style={[styles.legendaDot, { backgroundColor: colors.success }]} />
                <Text style={styles.legendaText}>{t('rota.legendaEscola')}</Text>
              </View>
              <Text style={styles.swipeHint}>{t('rota.dicaDeslizar')}</Text>
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>{t('rota.vazio')}</Text>}
      />

      <View style={styles.footer}>
        <Button
          title={t('comum:acoes.cancelar')}
          variant="outline"
          onPress={cancelar}
          disabled={!chamadaAtiva || enviando}
          style={styles.footerBtn}
        />
        <Button
          title={t('rota.finalizarRota')}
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
  livePillText: { fontSize: 11, fontWeight: '800', color: colors.successAlt },
  direcaoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 36,
  },
  direcaoTexto: { color: colors.white, fontSize: 12, fontWeight: '700' },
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
  legenda: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12 },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendaDot: { width: 10, height: 10, borderRadius: 5 },
  legendaText: { fontSize: 12, color: colors.textSecondary },
  swipeHint: { marginLeft: 'auto', fontSize: 11, color: colors.textMuted, fontStyle: 'italic' },
  separator: { height: 8 },
  mapaIndisponivel: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 8 },
  mapaIndisponivelTexto: { color: colors.textSecondary, textAlign: 'center' },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerBtn: { flex: 1, borderRadius: 14 },
});
