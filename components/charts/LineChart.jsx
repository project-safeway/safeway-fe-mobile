import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polyline, Stop } from 'react-native-svg';
import { colors } from '../../constants/colors';
import { formatCurrency } from '../../utils/formatters';

function formatarDataCurta(iso) {
  const [, mes, dia] = String(iso || '').split('-');
  return dia && mes ? `${dia}/${mes}` : String(iso || '');
}

/**
 * Gráfico de evolução de preços (média e menor preço por coleta ANP).
 * @param {Object} props
 * @param {Array<{ dataColeta: string, media: number, minimo: number, maximo: number, postos: number }>} props.data
 * @param {string|null} [props.selectedKey]
 * @param {(dataColeta: string) => void} [props.onSelect]
 * @param {number} [props.height]
 */
export function LineChart({ data = [], selectedKey = null, onSelect, height = 164 }) {
  const [largura, setLargura] = useState(0);

  if (!data.length) return null;

  const valores = data.flatMap((d) => [d.media, d.minimo]).filter((v) => Number.isFinite(v));
  const brutoMin = Math.min(...valores);
  const brutoMax = Math.max(...valores);
  const margem = Math.max((brutoMax - brutoMin) * 0.22, 0.15);
  const minEscala = Math.max(0, brutoMin - margem);
  const maxEscala = brutoMax + margem;
  const intervalo = Math.max(maxEscala - minEscala, 0.1);

  const padTop = 14;
  const padBottom = 14;
  const padH = 18;
  const plotH = height - padTop - padBottom;
  const plotW = Math.max(largura - padH * 2, 1);

  const xDe = (indice) => {
    if (data.length === 1) return padH + plotW / 2;
    return padH + (indice / (data.length - 1)) * plotW;
  };
  const yDe = (valor) => padTop + (1 - (valor - minEscala) / intervalo) * plotH;

  const pontosMedia = data.map((d, i) => ({ x: xDe(i), y: yDe(d.media), item: d }));
  const pontosMinimo = data.map((d, i) => ({ x: xDe(i), y: yDe(d.minimo), item: d }));

  const strMedia = pontosMedia.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const strMinimo = pontosMinimo.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const caminhoArea =
    pontosMedia.length > 1
      ? `M ${pontosMedia[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} ` +
        pontosMedia.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${pontosMedia[pontosMedia.length - 1].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`
      : null;

  const passosY = [maxEscala, minEscala + intervalo / 2, minEscala];

  return (
    <View>
      <View style={styles.row}>
        <View style={[styles.yAxis, { height }]}>
          {passosY.map((valor, i) => (
            <Text key={i} style={styles.yLabel}>
              {formatCurrency(valor)}
            </Text>
          ))}
        </View>
        <View
          style={[styles.canvasWrap, { height }]}
          onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
        >
          {largura > 0 ? (
            <Svg width={largura} height={height}>
              <Defs>
                <LinearGradient id="gradMedia" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.primary} stopOpacity="0.26" />
                  <Stop offset="1" stopColor={colors.primary} stopOpacity="0.02" />
                </LinearGradient>
              </Defs>

              {[0, 0.5, 1].map((f, i) => {
                const y = padTop + f * plotH;
                return (
                  <Line
                    key={i}
                    x1={0}
                    y1={y}
                    x2={largura}
                    y2={y}
                    stroke={colors.chartGrid}
                    strokeWidth={1}
                  />
                );
              })}

              {caminhoArea ? <Path d={caminhoArea} fill="url(#gradMedia)" /> : null}

              {pontosMinimo.length > 1 ? (
                <Polyline
                  points={strMinimo}
                  fill="none"
                  stroke={colors.successAlt}
                  strokeWidth={2}
                  strokeDasharray="4,4"
                />
              ) : null}

              {pontosMedia.length > 1 ? (
                <Polyline
                  points={strMedia}
                  fill="none"
                  stroke={colors.primaryDark}
                  strokeWidth={2.5}
                />
              ) : null}

              {pontosMinimo.map((p) => (
                <Circle
                  key={`min-${p.item.dataColeta}`}
                  cx={p.x}
                  cy={p.y}
                  r={selectedKey === p.item.dataColeta ? 4.5 : 3}
                  fill={colors.successAlt}
                />
              ))}

              {pontosMedia.map((p) => {
                const ativo = selectedKey === p.item.dataColeta;
                return (
                  <Circle
                    key={`med-${p.item.dataColeta}`}
                    cx={p.x}
                    cy={p.y}
                    r={ativo ? 6 : 4}
                    fill={ativo ? colors.primaryDark : colors.white}
                    stroke={colors.primaryDark}
                    strokeWidth={2.5}
                  />
                );
              })}
            </Svg>
          ) : null}
        </View>
      </View>

      <View style={styles.xLabels}>
        {data.map((d) => {
          const ativo = selectedKey === d.dataColeta;
          return (
            <Pressable
              key={d.dataColeta}
              style={styles.xBtn}
              onPress={() => onSelect?.(d.dataColeta)}
              accessibilityRole="button"
              accessibilityLabel={`${formatarDataCurta(d.dataColeta)}: ${formatCurrency(d.media)}`}
            >
              <Text style={[styles.xLabel, ativo && styles.xLabelAtivo]}>
                {formatarDataCurta(d.dataColeta)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  yAxis: {
    width: 52,
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  yLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  canvasWrap: {
    flex: 1,
    backgroundColor: colors.backgroundAlt,
    borderRadius: 14,
    overflow: 'hidden',
  },
  xLabels: {
    flexDirection: 'row',
    marginTop: 8,
    marginLeft: 58,
  },
  xBtn: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  xLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  xLabelAtivo: { color: colors.primaryDark },
});
