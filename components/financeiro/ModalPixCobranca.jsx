import { Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { QrCodePix } from './QrCodePix';
import { colors } from '../../constants/colors';
import { formatCurrency, isoToBR } from '../../utils/formatters';

/**
 * Modal reutilizável para exibir QR Code Pix e Pix Copia e Cola (BR Code EMV) de uma mensalidade.
 * @param {Object} props
 * @param {boolean} props.visible
 * @param {() => void} props.onClose
 * @param {string|null} props.brCode
 * @param {string|null} [props.chavePix]
 * @param {number|string|null} [props.valor]
 * @param {string|null} [props.nomeAluno]
 * @param {string|null} [props.nomeRecebedor]
 * @param {string|null} [props.dataVencimento]
 */
export function ModalPixCobranca({
  visible,
  onClose,
  brCode,
  chavePix,
  valor,
  nomeAluno,
  nomeRecebedor,
  dataVencimento,
}) {
  const { t } = useTranslation('financeiro');
  const insets = useSafeAreaInsets();

  const compartilharBrCode = async () => {
    if (!brCode) return;
    try {
      await Share.share({
        title: t('pix.compartilharTitulo', { nome: nomeAluno || t('pix.mensalidadePadrao') }),
        message: brCode,
      });
    } catch {
      Alert.alert(t('pix.copiaECola'), brCode);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.title}>{t('pix.titulo')}</Text>
              <Text style={styles.subtitle}>
                {[nomeAluno, dataVencimento ? t('pix.vencimentoCurto', { data: isoToBR(dataVencimento) }) : null]
                  .filter(Boolean)
                  .join(' • ')}
              </Text>
            </View>
            {valor !== null && valor !== undefined ? (
              <View style={styles.valorBadge}>
                <Text style={styles.valorTexto}>{formatCurrency(valor)}</Text>
              </View>
            ) : null}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {brCode ? (
              <>
                <View style={styles.qrArea}>
                  <QrCodePix valor={brCode} size={208} />
                  <Text style={styles.qrHint}>{t('pix.dicaQr')}</Text>
                </View>

                <View style={styles.codigoBox}>
                  <View style={styles.codigoHeader}>
                    <Ionicons name="qr-code-outline" size={14} color={colors.primaryDark} />
                    <Text style={styles.codigoLabel}>{t('pix.copiaEColaBrCode')}</Text>
                  </View>
                  <Text style={styles.codigoValor} selectable>
                    {brCode}
                  </Text>
                </View>
              </>
            ) : null}

            {chavePix ? (
              <View style={styles.chaveBox}>
                <Text style={styles.chaveLabel}>
                  {nomeRecebedor ? t('pix.chavePixDe', { nome: nomeRecebedor }) : t('pix.chavePix')}
                </Text>
                <Text style={styles.chaveValor} selectable>
                  {chavePix}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            <Button title={t('comum:acoes.fechar')} variant="outline" onPress={onClose} style={styles.btn} />
            {brCode ? (
              <Button
                title={t('pix.copiarEnviar')}
                onPress={compartilharBrCode}
                style={styles.btn}
              />
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '88%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  flex: { flex: 1 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  valorBadge: {
    backgroundColor: colors.successBg,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  valorTexto: { fontSize: 14, fontWeight: '700', color: colors.successAlt },
  body: { gap: 12, paddingBottom: 12 },
  qrArea: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  qrHint: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: 12 },
  codigoBox: {
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  codigoHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  codigoLabel: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  codigoValor: { fontSize: 11, color: colors.textSlate, lineHeight: 16 },
  chaveBox: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chaveLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chaveValor: { marginTop: 2, fontSize: 13, fontWeight: '700', color: colors.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, borderRadius: 14 },
});
