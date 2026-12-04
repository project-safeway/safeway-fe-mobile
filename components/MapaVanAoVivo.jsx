import { useEffect, useRef } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import MapView, { Marker } from './MapaNativo';
import { colors } from '../constants/colors';
import { linkLocalizacao } from '../utils/mensagens';

const MAPA_DISPONIVEL = Boolean(MapView) && Boolean(Constants.expoConfig?.extra?.googleMaps?.apiKey);

/**
 * Mini-mapa com a posição atual da van escolar (Android/iOS via react-native-maps).
 * @param {Object} props
 * @param {number} props.latitude
 * @param {number} props.longitude
 * @param {string} [props.titulo]
 * @param {string} [props.subtitulo]
 */
export function MapaVanAoVivo({ latitude, longitude, titulo, subtitulo }) {
  const { t } = useTranslation('responsavel');
  const mapRef = useRef(null);

  useEffect(() => {
    if (!MAPA_DISPONIVEL || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    mapRef.current?.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      },
      500
    );
  }, [latitude, longitude]);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const abrirNoMaps = () => {
    Linking.openURL(linkLocalizacao({ latitude, longitude })).catch(() => {});
  };

  return (
    <View style={styles.wrap}>
      {MAPA_DISPONIVEL ? (
        <View style={styles.mapBox}>
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={{
              latitude,
              longitude,
              latitudeDelta: 0.012,
              longitudeDelta: 0.012,
            }}
            pitchEnabled={false}
            rotateEnabled={false}
          >
            <Marker
              coordinate={{ latitude, longitude }}
              title={titulo || t('mapa.vanEscolar')}
              description={subtitulo || t('mapa.posicaoAtual')}
            >
              <View style={styles.pin}>
                <Ionicons name="bus" size={16} color={colors.white} />
              </View>
            </Marker>
          </MapView>
        </View>
      ) : null}
      <TouchableOpacity style={styles.linkBtn} onPress={abrirNoMaps} activeOpacity={0.75}>
        <Ionicons name="map-outline" size={14} color={colors.info} />
        <Text style={styles.linkText}>{t('mapa.abrirNoMaps')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  mapBox: {
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  map: { flex: 1 },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
