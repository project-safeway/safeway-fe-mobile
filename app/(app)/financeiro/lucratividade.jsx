import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BackHeader } from '../../../components/BackHeader';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { colors } from '../../../constants/colors';
import { listarMensalidades, listarPagamentos } from '../../../services/financeiro';
import { buscarParadas, listarItinerarios } from '../../../services/itinerarios';
import { TIPO_VIAGEM_LABELS } from '../../../utils/constants';
import { mesPorExtenso, periodoAtalho } from '../../../utils/financeiro';
import { formatCurrency } from '../../../utils/formatters';
import { calcularLucratividadePorRota } from '../../../utils/lucratividade';

export default function LucratividadeRotasScreen() {
  const periodo = useMemo(() => periodoAtalho('mes'), []);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const [rotas, mensalidades, pagamentos] = await Promise.all([
        listarItinerarios(),
        listarMensalidades(periodo),
        listarPagamentos(periodo),
      ]);
      const listasParadas = await Promise.all(
        (rotas || []).map((r) => buscarParadas(r.id).catch(() => []))
      );
      const paradasPorRota = Object.fromEntries(
        (rotas || []).map((r, i) => [r.id, listasParadas[i]])
      );
      setDados(calcularLucratividadePorRota({ rotas, paradasPorRota, mensalidades, pagamentos }));
    } catch (e) {
      setErro(e);
    }
  }, [periodo]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar])
  );

  if (!dados) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.content}>
          <BackHeader title="Lucratividade por Rota" subtitle={mesPorExtenso()} />
          <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
        </View>
      </SafeAreaView>
    );
  }

  const { rotasAnalisadas, totais } = dados;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <BackHeader title="Lucratividade por Rota" subtitle={mesPorExtenso()} />

        <View style={styles.kpis}>
          <Card style={styles.kpi}>
            <Text style={styles.kpiLabel}>RECEITA NAS ROTAS</Text>
            <Text style={[styles.kpiValue, { color: colors.primary }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatCurrency(totais.receitaRecebida)}
            </Text>
            <Text style={styles.kpiHint}>Prev.: {formatCurrency(totais.receitaPrevista)}</Text>
          </Card>
          <Card style={styles.kpi}>
            <Text style={styles.kpiLabel}>CUSTO TOTAL</Text>
            <Text style={[styles.kpiValue, { color: colors.error }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatCurrency(totais.custoTotal)}
            </Text>
            <Text style={styles.kpiHint}>Comb.: {formatCurrency(totais.custoCombustivel)}</Text>
          </Card>
          <Card style={styles.kpi}>
            <Text style={styles.kpiLabel}>MARGEM LÍQUIDA</Text>
            <Text
              style={[
                styles.kpiValue,
                { color: totais.margemLiquida >= 0 ? colors.successAlt : colors.error },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatCurrency(totais.margemLiquida)}
            </Text>
            <Text style={styles.kpiHint}>{totais.margemLiquida >= 0 ? 'Positiva' : 'Negativa'}</Text>
          </Card>
        </View>

        <View style={styles.nota}>
          <Ionicons name="information-circle-outline" size={16} color={colors.info} />
          <Text style={styles.notaTexto}>
            Mensalidades de alunos em mais de uma rota (ex.: Ida e Volta) são divididas igualmente entre elas, e os
            custos de combustível e manutenção são rateados pela participação de alunos.
          </Text>
        </View>

        {rotasAnalisadas.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="map-outline" size={38} color={colors.border} />
            <Text style={styles.emptyTitle}>Nenhuma rota ativa cadastrada</Text>
            <Text style={styles.emptyText}>
              Cadastre itinerários e vincule alunos para acompanhar a margem por rota.
            </Text>
          </Card>
        ) : (
          rotasAnalisadas.map((rota) => {
            const positiva = rota.margemLiquida >= 0;
            return (
              <Card key={rota.id} style={styles.rotaCard}>
                <View style={styles.rotaTop}>
                  <View style={styles.flex}>
                    <Text style={styles.rotaNome} numberOfLines={1}>
                      {rota.nome}
                    </Text>
                    <Text style={styles.rotaMeta}>
                      {TIPO_VIAGEM_LABELS[rota.routeType] ?? rota.routeType} • {rota.totalAlunos}{' '}
                      {rota.totalAlunos === 1 ? 'aluno' : 'alunos'} ({rota.pesoPercentual}% dos custos)
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: positiva ? colors.successBg : colors.errorBg }]}>
                    <Text style={[styles.badgeTexto, { color: positiva ? colors.successAlt : colors.error }]}>
                      {rota.margemPercentual >= 0 ? `+${rota.margemPercentual}%` : `${rota.margemPercentual}%`}
                    </Text>
                  </View>
                </View>

                <View style={styles.metricas}>
                  <View style={styles.metricaItem}>
                    <Text style={styles.metricaLabel}>Recebido</Text>
                    <Text style={[styles.metricaValor, { color: colors.successAlt }]}>
                      {formatCurrency(rota.receitaRecebida)}
                    </Text>
                  </View>
                  <View style={styles.metricaItem}>
                    <Text style={styles.metricaLabel}>Custo est.</Text>
                    <Text style={[styles.metricaValor, { color: colors.error }]}>
                      {formatCurrency(rota.custoTotal)}
                    </Text>
                  </View>
                  <View style={styles.metricaItem}>
                    <Text style={styles.metricaLabel}>Margem</Text>
                    <Text style={[styles.metricaValor, { color: positiva ? colors.successAlt : colors.error }]}>
                      {formatCurrency(rota.margemLiquida)}
                    </Text>
                  </View>
                </View>

                <View style={styles.detalhes}>
                  <Text style={styles.detalheTexto}>
                    Combustível: {formatCurrency(rota.custoCombustivel)} • Manutenção:{' '}
                    {formatCurrency(rota.custoManutencao)}
                  </Text>
                  <Text style={styles.detalheTexto}>
                    Por aluno: receita {formatCurrency(rota.receitaPorAluno)} • custo{' '}
                    {formatCurrency(rota.custoPorAluno)}
                  </Text>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  flex: { flex: 1 },
  kpis: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, paddingHorizontal: 10, paddingVertical: 12 },
  kpiLabel: { fontSize: 10, fontWeight: '600', color: colors.textSecondary, marginBottom: 4 },
  kpiValue: { fontSize: 15, fontWeight: '700' },
  kpiHint: { marginTop: 2, fontSize: 10, color: colors.textMuted },
  nota: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  notaTexto: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  rotaCard: { gap: 10 },
  rotaTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rotaNome: { fontSize: 16, fontWeight: '700', color: colors.text },
  rotaMeta: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeTexto: { fontSize: 12, fontWeight: '700' },
  metricas: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundAlt,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  metricaItem: { flex: 1, alignItems: 'center', gap: 2 },
  metricaLabel: { fontSize: 11, color: colors.textMuted },
  metricaValor: { fontSize: 14, fontWeight: '700' },
  detalhes: { gap: 2 },
  detalheTexto: { fontSize: 12, color: colors.textSecondary },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
