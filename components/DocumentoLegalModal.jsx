import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { colors } from '../constants/colors';

const DOCUMENTOS = ['termos', 'privacidade'];

/**
 * Modal de leitura dos Termos de Uso ou Política de Privacidade.
 * @param {Object} props
 * @param {'termos' | 'privacidade' | null} props.documento
 * @param {() => void} props.onClose
 */
export function DocumentoLegalModal({ documento, onClose }) {
  const { t } = useTranslation('componentes');
  const insets = useSafeAreaInsets();
  const conteudo = DOCUMENTOS.includes(documento)
    ? t(`documentoLegal.${documento}`, { returnObjects: true })
    : null;
  const secoes = Array.isArray(conteudo?.secoes) ? conteudo.secoes : [];

  return (
    <Modal visible={Boolean(conteudo)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
          onPress={(e) => e.stopPropagation()}
        >
          {conteudo ? (
            <>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <Text style={styles.title}>{conteudo.titulo}</Text>
                  <Text style={styles.subtitle}>{conteudo.atualizacao}</Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  hitSlop={8}
                  accessibilityLabel={t('comum:acoes.fechar')}
                >
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
                {secoes.map((secao) => (
                  <View key={secao.titulo} style={styles.secao}>
                    <Text style={styles.secaoTitulo}>{secao.titulo}</Text>
                    <Text style={styles.secaoTexto}>{secao.texto}</Text>
                  </View>
                ))}
              </ScrollView>

              <Button title={t('comum:acoes.entendi')} onPress={onClose} style={styles.btn} />
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerText: { flex: 1 },
  title: { fontSize: 19, fontWeight: '700', color: colors.text },
  subtitle: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  body: { marginVertical: 14 },
  secao: { marginBottom: 14 },
  secaoTitulo: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 4 },
  secaoTexto: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  btn: { borderRadius: 14 },
});
