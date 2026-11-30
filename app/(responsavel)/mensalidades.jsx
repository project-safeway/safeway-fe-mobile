import { useCallback, useState } from 'react';
import { Alert, FlatList, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../components/Card';
import { EstadoCarregamento } from '../../components/EstadoCarregamento';
import { StatusBadge } from '../../components/financeiro/StatusBadge';
import { ScreenHeader } from '../../components/ScreenHeader';
import { colors } from '../../constants/colors';
import { listarMensalidadesFilhos } from '../../services/responsavel';
import { formatCurrency, isoToBR } from '../../utils/formatters';

export default function ResponsavelMensalidadesScreen() {
  const [mensalidades, setMensalidades] = useState(null);
  const [erro, setErro] = useState(null);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const lista = await listarMensalidadesFilhos();
      setMensalidades(Array.isArray(lista) ? lista : []);
    } catch (e) {
      setErro(e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar])
  );

  const compartilharPix = async (item) => {
    if (!item.motoristaChavePix) return;
    try {
      await Share.share({
        title: `Chave Pix — ${item.motoristaNome || 'Transporte Escolar'}`,
        message: item.motoristaChavePix,
      });
    } catch {
      Alert.alert('Chave Pix', item.motoristaChavePix);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={mensalidades || []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <ScreenHeader
            eyebrow="Financeiro"
            title="Mensalidades"
            subtitle="Acompanhe vencimentos, comprovantes e chave Pix do motorista"
          />
        }
        ListEmptyComponent={
          !mensalidades ? (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          ) : (
            <Card style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={38} color={colors.border} />
              <Text style={styles.emptyTitle}>Nenhuma mensalidade encontrada</Text>
              <Text style={styles.emptyText}>
                As mensalidades e comprovantes dos seus filhos aparecerão aqui.
              </Text>
            </Card>
          )
        }
        renderItem={({ item }) => {
          const emAberto = item.status === 'PENDENTE' || item.status === 'ATRASADO';
          return (
            <Card style={styles.card}>
              <View style={styles.rowTop}>
                <Text style={styles.aluno} numberOfLines={1}>
                  {item.nomeAluno}
                </Text>
                <StatusBadge status={item.status} />
              </View>

              <Text style={styles.valor}>{formatCurrency(item.valorMensalidade)}</Text>
              <Text style={styles.meta}>
                Vencimento: {isoToBR(item.dataVencimento)}
                {item.dataPagamento ? ` • Pago em ${isoToBR(item.dataPagamento)}` : ''}
              </Text>

              {item.status === 'PAGO' ? (
                <View style={styles.recibo}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.successAlt} />
                  <Text style={styles.reciboTexto}>
                    Pagamento confirmado ({formatCurrency(item.valorPago ?? item.valorMensalidade)})
                  </Text>
                </View>
              ) : null}

              {emAberto && item.motoristaChavePix ? (
                <View style={styles.pixBox}>
                  <View style={styles.flex}>
                    <Text style={styles.pixLabel}>
                      Chave Pix ({item.motoristaNome || 'Motorista'})
                    </Text>
                    <Text style={styles.pixChave} selectable>
                      {item.motoristaChavePix}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.pixBtn}
                    onPress={() => compartilharPix(item)}
                    accessibilityRole="button"
                    accessibilityLabel="Compartilhar ou copiar chave Pix"
                  >
                    <Ionicons name="copy-outline" size={15} color={colors.primaryDark} />
                    <Text style={styles.pixBtnTexto}>Pix</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  flex: { flex: 1 },
  card: { gap: 6 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  aluno: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  valor: { fontSize: 18, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  recibo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    backgroundColor: colors.successSoft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  reciboTexto: { fontSize: 12, fontWeight: '600', color: colors.successAlt },
  pixBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pixLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  pixChave: { marginTop: 2, fontSize: 13, fontWeight: '700', color: colors.text },
  pixBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pixBtnTexto: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
