import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../constants/colors';
import { formatCurrency } from '../../utils/formatters';

/**
 * Gráfico de barras horizontais para comparar preço médio por bandeira no dataset ANP.
 * @param {Object} props
 * @param {Array<{ bandeira: string, precoMedio: number, precoMinimo: number, postos: number }>} props.data
 * @param {(count: number) => string} [props.formatarPostos]
 */
export function HorizontalBarChart({ data = [], formatarPostos }) {
  if (!data.length) return null;

  const valores = data.map((d) => d.precoMedio);
  const maximo = Math.max(...valores, 0.01);
  const minimo = Math.min(...valores);
  const baseEscala = Math.max(0, minimo * 0.85);
  const faixa = Math.max(maximo - baseEscala, 0.05);

  return (
    <View style={styles.lista}>
      {data.map((item, indice) => {
        const maisBarata = indice === 0;
        const pct = Math.max(18, Math.min(100, ((item.precoMedio - baseEscala) / faixa) * 100));
        return (
          <View key={`${item.bandeira}-${indice}`} style={styles.item}>
            <View style={styles.topo}>
              <Text style={styles.nome} numberOfLines={1}>
                {item.bandeira}
              </Text>
              <Text style={styles.meta}>
                {formatarPostos ? formatarPostos(item.postos) : `${item.postos}`}
              </Text>
              <Text style={[styles.valor, maisBarata && styles.valorDestaque]}>
                {formatCurrency(item.precoMedio)}
              </Text>
            </View>
            <View style={styles.trilha}>
              <View
                style={[
                  styles.barra,
                  {
                    width: `${pct}%`,
                    backgroundColor: maisBarata ? colors.successAlt : colors.primary,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  lista: { gap: 12 },
  item: { gap: 5 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  meta: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  valor: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    minWidth: 64,
    textAlign: 'right',
  },
  valorDestaque: { color: colors.successAlt },
  trilha: {
    height: 10,
    backgroundColor: colors.surfaceWarm,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barra: {
    height: '100%',
    borderRadius: 999,
  },
});
