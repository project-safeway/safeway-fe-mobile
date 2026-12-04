import { useEffect, useRef } from 'react';
import { Animated, Easing, View, Text, StyleSheet, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '../../constants/colors';

const LINHAS_GRADE = 4;

function topoDaEscala(maximo) {
  if (maximo <= 0) return 1;
  const bruto = maximo / LINHAS_GRADE;
  const magnitude = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((p) => p >= bruto);
  return passo * LINHAS_GRADE;
}

/**
 * Barras agrupadas (receita x despesas) por mês.
 * @param {Object} props
 * @param {Array<{ key: string, label: string, receita: number, despesas: number }>} props.data
 * @param {string} [props.selectedKey]
 * @param {(key: string) => void} [props.onSelect]
 * @param {number} [props.height]
 */
export function BarChart({ data, selectedKey, onSelect, height = 150 }) {
  const { t } = useTranslation('financeiro');
  const topo = topoDaEscala(Math.max(0, ...data.flatMap((d) => [d.receita, d.despesas])));
  const altura = (valor) => (valor > 0 ? Math.max(3, (valor / topo) * height) : 0);
  const progresso = useRef(new Animated.Value(0)).current;
  const assinaturaDados = data.map((d) => `${d.key}:${d.receita}:${d.despesas}`).join('|');

  useEffect(() => {
    progresso.setValue(0);
    const anim = Animated.timing(progresso, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [assinaturaDados, progresso]);

  return (
    <View>
      <View style={[styles.plot, { height }]}>
        {Array.from({ length: LINHAS_GRADE + 1 }, (_, i) => (
          <View key={i} style={[styles.gridLine, { bottom: (height / LINHAS_GRADE) * i }]} />
        ))}
        {data.map((d) => {
          const ativo = !selectedKey || selectedKey === d.key;
          const hReceita = progresso.interpolate({
            inputRange: [0, 1],
            outputRange: [0, altura(d.receita)],
          });
          const hDespesa = progresso.interpolate({
            inputRange: [0, 1],
            outputRange: [0, altura(d.despesas)],
          });
          return (
            <Pressable
              key={d.key}
              style={[styles.group, !ativo && styles.groupInativo]}
              onPress={() => onSelect?.(d.key)}
              accessibilityRole="button"
              accessibilityLabel={t('graficos.barraAcessivel', {
                mes: d.label,
                receita: d.receita,
                despesas: d.despesas,
              })}
            >
              <Animated.View style={[styles.bar, styles.receita, { height: hReceita }]} />
              <Animated.View style={[styles.bar, styles.despesa, { height: hDespesa }]} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels}>
        {data.map((d) => (
          <Text
            key={d.key}
            style={[styles.label, selectedKey === d.key && styles.labelAtivo]}
          >
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.backgroundAlt,
    borderRadius: 14,
    paddingHorizontal: 6,
  },
  gridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.chartGrid },
  group: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 4, height: '100%' },
  groupInativo: { opacity: 0.32 },
  bar: { width: 14, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  receita: { backgroundColor: colors.primary },
  despesa: { backgroundColor: colors.chartBrown },
  labels: { flexDirection: 'row', paddingHorizontal: 6, marginTop: 8 },
  label: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  labelAtivo: { color: colors.primaryDark },
});
