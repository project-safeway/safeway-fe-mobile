import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../constants/colors';

export function RodapePaginacao({ carregando, temMais, carregados = 0, total = 0, onCarregarMais }) {
  if (!carregando && !temMais) return null;

  return (
    <View style={styles.container}>
      {carregando ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.info}>Carregando mais...</Text>
        </View>
      ) : (
        <TouchableOpacity style={styles.botao} onPress={onCarregarMais} activeOpacity={0.7}>
          <Text style={styles.botaoTexto}>Carregar mais</Text>
          {total > carregados ? (
            <Text style={styles.subtitulo}>
              ({carregados} de {total})
            </Text>
          ) : null}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingVertical: 14 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  info: { fontSize: 13, color: colors.textMuted },
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  botaoTexto: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  subtitulo: { fontSize: 12, color: colors.textSecondary },
});
