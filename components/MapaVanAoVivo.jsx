import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import MapView, { Marker, Polyline } from './MapaNativo';
import { colors } from '../constants/colors';
import { buscarCaminhoPelasRuas } from '../services/rotas';
import { coordenadaValida, linkMapaTrajetoResponsavel } from '../utils/responsavel';

const MAPA_DISPONIVEL = Boolean(MapView) && Boolean(Constants.expoConfig?.extra?.googleMaps?.apiKey);
const rotasEmCache = new Map();

function chavePontos(pontos) {
  return pontos
    .map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`)
    .join('|');
}

/**
 * Mapa ao vivo da van escolar e do trajeto completo (casa ↔ escola) para o responsável (Android/iOS).
 * @param {Object} props
 * @param {number|null} [props.latitude]
 * @param {number|null} [props.longitude]
 * @param {{ latitude: number, longitude: number } | null} [props.casa]
 * @param {{ latitude: number, longitude: number } | null} [props.escola]
 * @param {string|null} [props.nomeEscola]
 * @param {'TO_SCHOOL'|'FROM_SCHOOL'|null} [props.tipoRota]
 * @param {'WAITING'|'PRESENT'|'DELIVERED'|'ABSENT'|null} [props.statusViagem]
 * @param {string} [props.titulo]
 * @param {string} [props.subtitulo]
 */
export function MapaVanAoVivo({
  latitude,
  longitude,
  casa = null,
  escola = null,
  nomeEscola = null,
  tipoRota = null,
  statusViagem = null,
  titulo,
  subtitulo,
}) {
  const { t } = useTranslation('responsavel');
  const mapRef = useRef(null);
  const [mapaPronto, setMapaPronto] = useState(false);
  const [caminhoRuas, setCaminhoRuas] = useState(null);

  const van = useMemo(() => coordenadaValida(latitude, longitude), [latitude, longitude]);
  const pontoCasa = useMemo(() => coordenadaValida(casa?.latitude, casa?.longitude), [casa?.latitude, casa?.longitude]);
  const pontoEscola = useMemo(
    () => coordenadaValida(escola?.latitude, escola?.longitude),
    [escola?.latitude, escola?.longitude]
  );

  const ehVolta = tipoRota === 'FROM_SCHOOL';
  const origem = ehVolta ? pontoEscola : pontoCasa;
  const destino = ehVolta ? pontoCasa : pontoEscola;
  const proximoDestino = ehVolta
    ? statusViagem === 'PRESENT'
      ? pontoCasa
      : pontoEscola
    : statusViagem === 'PRESENT'
      ? pontoEscola
      : pontoCasa;

  const pontosTrajeto = useMemo(() => {
    if (origem && destino) return [origem, destino];
    return [];
  }, [origem, destino]);

  const chaveTrajeto = useMemo(
    () => (pontosTrajeto.length === 2 ? chavePontos(pontosTrajeto) : ''),
    [pontosTrajeto]
  );

  useEffect(() => {
    if (!MAPA_DISPONIVEL || !chaveTrajeto) {
      setCaminhoRuas(null);
      return undefined;
    }
    const emCache = rotasEmCache.get(chaveTrajeto);
    if (emCache) {
      setCaminhoRuas(emCache);
      return undefined;
    }
    let ativo = true;
    buscarCaminhoPelasRuas(pontosTrajeto)
      .then((res) => {
        if (!res?.coordenadas?.length) return;
        rotasEmCache.set(chaveTrajeto, res.coordenadas);
        if (ativo) setCaminhoRuas(res.coordenadas);
      })
      .catch(() => {
        if (ativo) setCaminhoRuas(null);
      });
    return () => {
      ativo = false;
    };
  }, [chaveTrajeto, pontosTrajeto]);

  const pontosEnquadramento = useMemo(() => {
    const lista = [];
    if (van) lista.push(van);
    if (pontoCasa) lista.push(pontoCasa);
    if (pontoEscola) lista.push(pontoEscola);
    if (caminhoRuas?.length) {
      lista.push(caminhoRuas[0], caminhoRuas[Math.floor(caminhoRuas.length / 2)], caminhoRuas[caminhoRuas.length - 1]);
    }
    return lista;
  }, [van, pontoCasa, pontoEscola, caminhoRuas]);

  const enquadrar = useCallback(
    (animated = true) => {
      if (!MAPA_DISPONIVEL || !mapRef.current || !pontosEnquadramento.length) return;
      if (pontosEnquadramento.length >= 2) {
        mapRef.current.fitToCoordinates(pontosEnquadramento, {
          edgePadding: { top: 44, right: 44, bottom: 44, left: 44 },
          animated,
        });
        return;
      }
      const unico = pontosEnquadramento[0];
      mapRef.current.animateToRegion(
        {
          latitude: unico.latitude,
          longitude: unico.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        },
        animated ? 500 : 0
      );
    },
    [pontosEnquadramento]
  );

  useEffect(() => {
    if (!mapaPronto) return;
    enquadrar(true);
  }, [mapaPronto, enquadrar]);

  const centroInicial = van || origem || destino;
  if (!centroInicial) return null;

  const urlMaps = linkMapaTrajetoResponsavel({ van, origem, destino, proximoDestino });
  const temTrajetoCompleto = Boolean(origem && destino);

  const abrirNoMaps = () => {
    if (!urlMaps) return;
    Linking.openURL(urlMaps).catch(() => {});
  };

  return (
    <View style={styles.wrap}>
      {MAPA_DISPONIVEL ? (
        <View style={styles.mapBox}>
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={{
              latitude: centroInicial.latitude,
              longitude: centroInicial.longitude,
              latitudeDelta: 0.018,
              longitudeDelta: 0.018,
            }}
            onMapReady={() => {
              setMapaPronto(true);
              enquadrar(false);
            }}
            pitchEnabled={false}
            rotateEnabled={false}
          >
            {caminhoRuas?.length > 1 ? (
              <Polyline
                key={`trajeto-${chaveTrajeto}`}
                coordinates={caminhoRuas}
                strokeColor={colors.primary}
                strokeWidth={4}
              />
            ) : pontosTrajeto.length === 2 ? (
              <Polyline
                key={`reta-${chaveTrajeto}`}
                coordinates={pontosTrajeto}
                strokeColor={colors.primary}
                strokeWidth={3.5}
                lineDashPattern={[8, 6]}
              />
            ) : null}

            {van && proximoDestino && !temTrajetoCompleto ? (
              <Polyline
                coordinates={[van, proximoDestino]}
                strokeColor={colors.info}
                strokeWidth={3}
                lineDashPattern={[6, 5]}
              />
            ) : null}

            {pontoCasa ? (
              <Marker
                coordinate={pontoCasa}
                title={t('mapa.casa')}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={[styles.pinBase, styles.pinCasa]}>
                  <Ionicons name="home" size={14} color={colors.white} />
                </View>
              </Marker>
            ) : null}

            {pontoEscola ? (
              <Marker
                coordinate={pontoEscola}
                title={nomeEscola || t('mapa.escola')}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={[styles.pinBase, styles.pinEscola]}>
                  <Ionicons name="school" size={14} color={colors.white} />
                </View>
              </Marker>
            ) : null}

            {van ? (
              <Marker
                coordinate={van}
                title={titulo || t('mapa.vanEscolar')}
                description={subtitulo || t('mapa.posicaoAtual')}
                zIndex={10}
                anchor={{ x: 0.5, y: 0.5 }}
              >
                <View style={styles.pinVan}>
                  <Ionicons name="bus" size={16} color={colors.white} />
                </View>
              </Marker>
            ) : null}
          </MapView>
        </View>
      ) : null}

      {van || pontoCasa || pontoEscola ? (
        <View style={styles.legenda}>
          {van ? (
            <View style={styles.legendaItem}>
              <View style={[styles.legendaDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.legendaTexto}>{t('mapa.van')}</Text>
            </View>
          ) : null}
          {pontoCasa ? (
            <View style={styles.legendaItem}>
              <View style={[styles.legendaDot, { backgroundColor: colors.info }]} />
              <Text style={styles.legendaTexto}>{t('mapa.casa')}</Text>
            </View>
          ) : null}
          {pontoEscola ? (
            <View style={styles.legendaItem}>
              <View style={[styles.legendaDot, { backgroundColor: colors.success }]} />
              <Text style={styles.legendaTexto}>{t('mapa.escola')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {urlMaps ? (
        <TouchableOpacity style={styles.linkBtn} onPress={abrirNoMaps} activeOpacity={0.75}>
          <Ionicons name="map-outline" size={14} color={colors.info} />
          <Text style={styles.linkText}>
            {van && (proximoDestino || destino) ? t('mapa.abrirRotaNoMaps') : t('mapa.abrirNoMaps')}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  mapBox: {
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  map: { flex: 1 },
  pinBase: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCasa: { backgroundColor: colors.info },
  pinEscola: { backgroundColor: colors.success },
  pinVan: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    borderWidth: 2.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legenda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 2,
  },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendaDot: { width: 8, height: 8, borderRadius: 4 },
  legendaTexto: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  linkText: { fontSize: 12, fontWeight: '700', color: colors.info },
});
