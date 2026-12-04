import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { useTranslation } from 'react-i18next';
import { colors } from '../../constants/colors';

const MARGEM_MODULOS = 4;

/**
 * Renderiza um QR Code vetorial via `react-native-svg` usando apenas JS (sem módulos nativos).
 * @param {Object} props
 * @param {string} props.valor Conteúdo textual (ex.: BR Code Pix)
 * @param {number} [props.size] Tamanho quadrado em px (padrão: 208)
 * @param {'L'|'M'|'Q'|'H'} [props.nivelCorrecao] Nível de correção de erro (padrão: 'M')
 */
export function QrCodePix({ valor, size = 208, nivelCorrecao = 'M' }) {
  const { t } = useTranslation('financeiro');
  const matriz = useMemo(() => {
    const texto = String(valor || '').trim();
    if (!texto) return null;
    try {
      const qr = qrcode(0, nivelCorrecao);
      qr.addData(texto, 'Byte');
      qr.make();
      const count = qr.getModuleCount();
      const segmentos = [];
      for (let row = 0; row < count; row += 1) {
        let col = 0;
        while (col < count) {
          if (!qr.isDark(row, col)) {
            col += 1;
            continue;
          }
          const inicio = col;
          while (col < count && qr.isDark(row, col)) {
            col += 1;
          }
          const largura = col - inicio;
          segmentos.push(`M${inicio + MARGEM_MODULOS} ${row + MARGEM_MODULOS}h${largura}v1h-${largura}z`);
        }
      }
      return {
        total: count + MARGEM_MODULOS * 2,
        d: segmentos.join(''),
      };
    } catch {
      return null;
    }
  }, [valor, nivelCorrecao]);

  if (!matriz) return null;

  return (
    <View style={[styles.wrap, { width: size, height: size }]} accessible accessibilityLabel={t('pix.qrCodeAcessivel')}>
      <Svg width={size} height={size} viewBox={`0 0 ${matriz.total} ${matriz.total}`}>
        <Rect x={0} y={0} width={matriz.total} height={matriz.total} fill={colors.white} />
        <Path d={matriz.d} fill={colors.drivingBg} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
