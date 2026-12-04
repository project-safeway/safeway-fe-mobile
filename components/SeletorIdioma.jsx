import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/colors';
import { IDIOMAS, trocarIdioma } from '../i18n';

/**
 * Botões PT / EN / ES que trocam o idioma do app e salvam a escolha.
 * @param {Object} props
 * @param {boolean} [props.compacto] só as siglas, sem o ícone (ex.: canto da tela de login)
 * @param {import('react-native').StyleProp<import('react-native').ViewStyle>} [props.style]
 */
export function SeletorIdioma({ compacto = false, style }) {
  const { t, i18n } = useTranslation();
  const atual = i18n.resolvedLanguage ?? i18n.language;

  return (
    <View style={[styles.linha, style]} accessibilityRole="radiogroup" accessibilityLabel={t('idioma.titulo')}>
      {compacto ? null : <Ionicons name="language-outline" size={18} color={colors.textSecondary} />}
      <View style={styles.grupo}>
        {IDIOMAS.map((idioma) => {
          const ativo = atual === idioma.codigo;
          return (
            <TouchableOpacity
              key={idioma.codigo}
              style={[styles.opcao, ativo && styles.opcaoAtiva]}
              onPress={() => trocarIdioma(idioma.codigo)}
              accessibilityRole="radio"
              accessibilityState={{ selected: ativo }}
              accessibilityLabel={idioma.nome}
              hitSlop={4}
            >
              <Text style={[styles.texto, ativo && styles.textoAtivo]}>{idioma.sigla}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grupo: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceWarm,
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  opcao: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  opcaoAtiva: {
    backgroundColor: colors.primary,
  },
  texto: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  textoAtivo: {
    color: colors.white,
  },
});
