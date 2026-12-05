import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '../constants/colors';
import { coordenadaValida, linkMapaTrajetoResponsavel } from '../utils/responsavel';

const DELTA_BBOX = 0.006;

/**
 * Mini-mapa interativo da van escolar e do trajeto para Web via OpenStreetMap embed (sem chave de API).
 * @param {Object} props
 * @param {number|null} [props.latitude]
 * @param {number|null} [props.longitude]
 * @param {{ latitude: number, longitude: number } | null} [props.casa]
 * @param {{ latitude: number, longitude: number } | null} [props.escola]
 * @param {'TO_SCHOOL'|'FROM_SCHOOL'|null} [props.tipoRota]
 * @param {'WAITING'|'PRESENT'|'DELIVERED'|'ABSENT'|null} [props.statusViagem]
 * @param {string} [props.titulo]
 */
export function MapaVanAoVivo({
  latitude,
  longitude,
  casa = null,
  escola = null,
  tipoRota = null,
  statusViagem = null,
  titulo,
}) {
  const { t } = useTranslation('responsavel');
  const van = coordenadaValida(latitude, longitude);
  const pontoCasa = coordenadaValida(casa?.latitude, casa?.longitude);
  const pontoEscola = coordenadaValida(escola?.latitude, escola?.longitude);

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

  const marcador = van || proximoDestino || origem || destino;
  if (!marcador) return null;

  const pontos = [van, pontoCasa, pontoEscola].filter(Boolean);
  let minLat = marcador.latitude - DELTA_BBOX;
  let maxLat = marcador.latitude + DELTA_BBOX;
  let minLng = marcador.longitude - DELTA_BBOX;
  let maxLng = marcador.longitude + DELTA_BBOX;

  if (pontos.length >= 2) {
    minLat = Math.min(...pontos.map((p) => p.latitude)) - DELTA_BBOX / 2;
    maxLat = Math.max(...pontos.map((p) => p.latitude)) + DELTA_BBOX / 2;
    minLng = Math.min(...pontos.map((p) => p.longitude)) - DELTA_BBOX / 2;
    maxLng = Math.max(...pontos.map((p) => p.longitude)) + DELTA_BBOX / 2;
  }

  const bbox = [minLng.toFixed(6), minLat.toFixed(6), maxLng.toFixed(6), maxLat.toFixed(6)].join(',');
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${marcador.latitude.toFixed(6)},${marcador.longitude.toFixed(6)}`;

  const urlMaps = linkMapaTrajetoResponsavel({ van, origem, destino, proximoDestino });

  const abrirNoMaps = () => {
    if (!urlMaps) return;
    Linking.openURL(urlMaps).catch(() => {});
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

      {pontoCasa || pontoEscola ? (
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
    height: 210,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundAlt,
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
