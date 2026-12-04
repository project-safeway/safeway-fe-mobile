import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '../constants/colors';
import { linkLocalizacao } from '../utils/mensagens';

const DELTA_BBOX = 0.005;

/**
 * Mini-mapa interativo da van escolar para Web via OpenStreetMap embed (sem chave de API).
 * @param {Object} props
 * @param {number} props.latitude
 * @param {number} props.longitude
 * @param {string} [props.titulo]
 */
export function MapaVanAoVivo({ latitude, longitude, titulo }) {
  const { t } = useTranslation('responsavel');
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const bbox = [
    (longitude - DELTA_BBOX).toFixed(6),
    (latitude - DELTA_BBOX).toFixed(6),
    (longitude + DELTA_BBOX).toFixed(6),
    (latitude + DELTA_BBOX).toFixed(6),
  ].join(',');
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude.toFixed(6)},${longitude.toFixed(6)}`;

  const abrirNoMaps = () => {
    Linking.openURL(linkLocalizacao({ latitude, longitude })).catch(() => {});
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.mapBox}>
        <iframe
          title={titulo || t('mapa.localizacaoVan')}
          src={embedUrl}
          style={{ width: '100%', height: '100%', border: 0 }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </View>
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
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundAlt,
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
