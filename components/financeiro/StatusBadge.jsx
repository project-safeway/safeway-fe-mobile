import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { STATUS_MENSALIDADE } from '../../utils/financeiro';

export function StatusBadge({ status }) {
  const { t } = useTranslation('financeiro');
  const chave = STATUS_MENSALIDADE[status] ? status : 'PENDENTE';
  const config = STATUS_MENSALIDADE[chave];
  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Text style={[styles.text, { color: config.color }]}>{t(`status.${chave}`)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  text: { fontSize: 12, fontWeight: '700' },
});
