import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BotaoAnimado } from '../../../components/Animacoes';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { colors } from '../../../constants/colors';
import { useCarregar } from '../../../hooks/useCarregar';
import { excluirItinerario, listarItinerarios } from '../../../services/itinerarios';
import { TIPO_VIAGEM_LABELS } from '../../../utils/constants';
import { horaCurta } from '../../../utils/formatters';

export default function ItinerariosScreen() {
  const { dados: lista, setDados: setLista, erro, recarregar } = useCarregar(listarItinerarios);

  const excluir = (id, nome) => {
    Alert.alert('Excluir itinerário', `Excluir "${nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirItinerario(id);
            setLista((prev) => prev.filter((i) => i.id !== id));
          } catch (e) {
            Alert.alert('Não foi possível excluir', e.message);
          }
        },
      },
    ]);
  };

  const total = lista?.length ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={lista ?? []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <ScreenHeader
              eyebrow="Rotas Escolares"
              title="Itinerários"
              subtitle="Organize horários, paradas e inicie a chamada ao vivo"
              right={
                lista ? (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>
                      {total} {total === 1 ? 'rota' : 'rotas'}
                    </Text>
                  </View>
                ) : null
              }
            />
            <BotaoAnimado
              contentStyle={styles.createBtn}
              onPress={() => router.push('/(app)/itinerarios/cadastrar')}
            >
              <Ionicons name="add-circle-outline" size={18} color={colors.white} />
              <Text style={styles.createText}>Cadastrar Itinerário</Text>
            </BotaoAnimado>
          </>
        }
        ListEmptyComponent={
          lista ? (
            <Card style={styles.emptyCard}>
              <Ionicons name="map-outline" size={34} color={colors.primary} />
              <Text style={styles.emptyTitle}>Nenhum itinerário cadastrado</Text>
              <Text style={styles.empty}>
                Crie uma rota de ida ou volta para começar a acompanhar embarques no mapa.
              </Text>
            </Card>
          ) : (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          )
        }
        renderItem={({ item }) => {
          const ehIda = item.routeType === 'TO_SCHOOL';
          return (
            <Card style={styles.card}>
              <View style={styles.head}>
                <View style={[styles.routeIconBox, ehIda ? styles.routeIconIda : styles.routeIconVolta]}>
                  <Ionicons
                    name={ehIda ? 'sunny-outline' : 'home-outline'}
                    size={20}
                    color={ehIda ? colors.successAlt : colors.warningText}
                  />
                </View>
                <View style={styles.headText}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <View style={styles.metaRow}>
                    <View style={[styles.badge, ehIda ? styles.badgeIda : styles.badgeVolta]}>
                      <Text style={[styles.badgeText, ehIda ? styles.badgeTextIda : styles.badgeTextVolta]}>
                        {TIPO_VIAGEM_LABELS[item.routeType] ?? item.routeType}
                      </Text>
                    </View>
                    <View style={styles.horario}>
                      <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
                      <Text style={styles.horarioText}>
                        {horaCurta(item.startTime) || '--:--'} – {horaCurta(item.endTime) || '--:--'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.actionsRow}>
                <BotaoAnimado
                  style={styles.presencaWrap}
                  contentStyle={styles.presencaBtn}
                  onPress={() => router.push(`/(app)/itinerarios/rota/${item.id}`)}
                >
                  <Ionicons name="navigate" size={16} color={colors.white} />
                  <Text style={styles.presencaText}>Iniciar Rota</Text>
                </BotaoAnimado>

                <View style={styles.icons}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => router.push(`/(app)/itinerarios/historico/${item.id}`)}
                    accessibilityLabel="Histórico"
                  >
                    <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => router.push(`/(app)/itinerarios/editar/${item.id}`)}
                    accessibilityLabel="Editar"
                  >
                    <Ionicons name="create-outline" size={18} color={colors.info} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => excluir(item.id, item.name)}
                    accessibilityLabel="Excluir"
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </TouchableOpacity>
                </View>
              </View>
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
  countPill: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  countPillText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  createBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 4,
  },
  createText: { color: colors.white, fontWeight: '800', fontSize: 14 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  empty: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
  card: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  routeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeIconIda: { backgroundColor: colors.successBg },
  routeIconVolta: { backgroundColor: colors.warningBg },
  headText: { flex: 1 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeIda: { backgroundColor: colors.successBg },
  badgeVolta: { backgroundColor: colors.warningBg },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextIda: { color: colors.successAlt },
  badgeTextVolta: { color: colors.warningText },
  horario: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  horarioText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  presencaWrap: { flex: 1 },
  presencaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 12,
    minHeight: 42,
    paddingHorizontal: 16,
  },
  presencaText: { color: colors.white, fontWeight: '800', fontSize: 13 },
  icons: { flexDirection: 'row', gap: 6 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
