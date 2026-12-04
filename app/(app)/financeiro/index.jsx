import { useCallback, useMemo, useState } from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BotaoAnimado, EntradaSuave } from '../../../components/Animacoes';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { BarChart } from '../../../components/charts/BarChart';
import { DonutChart } from '../../../components/charts/DonutChart';
import { StatusBadge } from '../../../components/financeiro/StatusBadge';
import { acoesMensalidade } from '../../../components/financeiro/confirmacoes';
import { colors } from '../../../constants/colors';
import { useFinanceiro } from '../../../contexts/FinanceiroContext';
import { exportarArquivoTexto } from '../../../services/exportacao';
import { listarMensalidades, listarPagamentos } from '../../../services/financeiro';
import { formatCurrency, isoToBR } from '../../../utils/formatters';
import {
  composicaoDespesas,
  dentroDoPeriodo,
  mesPorExtenso,
  periodoAtalho,
  periodoUltimosMeses,
  resumoDoPeriodo,
  serieMensal,
  tituloMensalidade,
} from '../../../utils/financeiro';
import { gerarCsvFinanceiro, gerarResumoTextoFinanceiro } from '../../../utils/relatorios';

const PRIORIDADE_STATUS = { ATRASADO: 0, PENDENTE: 1, PAGO: 2 };
const ITENS_RESUMO = 3;
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const formatarInteiro = (valor) => `R$ ${Math.round(valor).toLocaleString('pt-BR')}`;

function labelMesCurto(data) {
  return `${MESES_CURTOS[data.getMonth()]} ${data.getFullYear()}`;
}

export default function FinanceiroScreen() {
  const {
    recarregar: recarregarContexto,
    pagarMensalidade,
    cancelarMensalidade,
    nomeResponsavel,
  } = useFinanceiro();
  const [mesOffset, setMesOffset] = useState(0);
  const [mensalidades, setMensalidades] = useState([]);
  const [pagamentos, setPagamentos] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState(null);
  const [mesSelecionado, setMesSelecionado] = useState(null);

  const dataBase = useMemo(() => {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth() + mesOffset, 1);
  }, [mesOffset]);

  const periodo = useMemo(() => periodoAtalho('mes', dataBase), [dataBase]);
  const periodoAnterior = useMemo(
    () => periodoAtalho('mes', new Date(dataBase.getFullYear(), dataBase.getMonth() - 1, 1)),
    [dataBase]
  );
  const janelaGrafico = useMemo(() => periodoUltimosMeses(6, dataBase), [dataBase]);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const [listaMensalidades, listaPagamentos] = await Promise.all([
        listarMensalidades(janelaGrafico),
        listarPagamentos(janelaGrafico),
      ]);
      setMensalidades(listaMensalidades);
      setPagamentos(listaPagamentos);
      setCarregado(true);
    } catch (e) {
      setErro(e);
    }
    recarregarContexto();
  }, [janelaGrafico, recarregarContexto]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar])
  );

  const pagarERecarregar = useCallback(
    async (id) => {
      const ok = await pagarMensalidade(id);
      if (ok) recarregar();
      return ok;
    },
    [pagarMensalidade, recarregar]
  );

  const cancelarERecarregar = useCallback(
    async (id) => {
      const ok = await cancelarMensalidade(id);
      if (ok) recarregar();
      return ok;
    },
    [cancelarMensalidade, recarregar]
  );

  const resumo = useMemo(
    () => resumoDoPeriodo(mensalidades, pagamentos, periodo),
    [mensalidades, pagamentos, periodo]
  );
  const resumoAnterior = useMemo(
    () => resumoDoPeriodo(mensalidades, pagamentos, periodoAnterior),
    [mensalidades, pagamentos, periodoAnterior]
  );
  const serie = useMemo(
    () => serieMensal(mensalidades, pagamentos, 6, dataBase),
    [mensalidades, pagamentos, dataBase]
  );
  const pagamentosPeriodo = useMemo(
    () => pagamentos.filter((p) => dentroDoPeriodo(p.dataPagamento, periodo)),
    [pagamentos, periodo]
  );
  const composicao = useMemo(() => composicaoDespesas(pagamentosPeriodo), [pagamentosPeriodo]);

  const mensalidadesMes = useMemo(
    () =>
      mensalidades
        .filter((m) => m.status !== 'CANCELADO' && dentroDoPeriodo(m.dataVencimento, periodo))
        .sort(
          (a, b) =>
            PRIORIDADE_STATUS[a.status] - PRIORIDADE_STATUS[b.status] ||
            a.dataVencimento.localeCompare(b.dataVencimento)
        )
        .slice(0, ITENS_RESUMO),
    [mensalidades, periodo]
  );

  const despesasRecentes = useMemo(
    () =>
      [...pagamentosPeriodo]
        .sort((a, b) => b.dataPagamento.localeCompare(a.dataPagamento))
        .slice(0, ITENS_RESUMO),
    [pagamentosPeriodo]
  );

  const mesDetalhe = serie.find((s) => s.key === mesSelecionado);
  const saldoPositivo = resumo.saldo >= 0;
  const variacaoPercentual = useMemo(() => {
    if (!resumoAnterior.saldo || resumoAnterior.saldo <= 0) return null;
    const diff = ((resumo.saldo - resumoAnterior.saldo) / Math.abs(resumoAnterior.saldo)) * 100;
    return Math.round(diff);
  }, [resumo.saldo, resumoAnterior.saldo]);

  const exportarFinanceiroMes = () => {
    const periodoLabel = mesPorExtenso(dataBase);
    const mensalidadesPeriodo = mensalidades.filter((m) => dentroDoPeriodo(m.dataVencimento, periodo));
    const sufixo = periodo.dataInicio.slice(0, 7);

    Alert.alert('Exportar relatório mensal', `Escolha o formato para ${periodoLabel}:`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'CSV (Planilha/MEI)',
        onPress: () =>
          exportarArquivoTexto({
            nomeArquivo: `safeway-financeiro-${sufixo}.csv`,
            titulo: `Fluxo de Caixa — ${periodoLabel}`,
            conteudo: gerarCsvFinanceiro({
              mensalidades: mensalidadesPeriodo,
              pagamentos: pagamentosPeriodo,
              periodoLabel,
            }),
          }).catch((e) => Alert.alert('Não foi possível exportar', e.message)),
      },
      {
        text: 'Resumo (Texto)',
        onPress: () =>
          exportarArquivoTexto({
            nomeArquivo: `safeway-financeiro-${sufixo}.txt`,
            titulo: `Resumo Financeiro — ${periodoLabel}`,
            conteudo: gerarResumoTextoFinanceiro({
              mensalidades: mensalidadesPeriodo,
              pagamentos: pagamentosPeriodo,
              periodoLabel,
            }),
          }).catch((e) => Alert.alert('Não foi possível exportar', e.message)),
      },
    ]);
  };

  if (!carregado) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.content}>
          <ScreenHeader eyebrow="Fluxo de Caixa" title="Financeiro" />
          <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          eyebrow="Fluxo de Caixa"
          title="Financeiro"
          right={
            <View style={styles.mesSelector}>
              <TouchableOpacity
                onPress={() => {
                  setMesOffset((m) => m - 1);
                  setMesSelecionado(null);
                }}
                hitSlop={8}
                accessibilityLabel="Mês anterior"
              >
                <Ionicons name="chevron-back" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.mesLabel}>{labelMesCurto(dataBase)}</Text>
              <TouchableOpacity
                onPress={() => {
                  setMesOffset((m) => Math.min(0, m + 1));
                  setMesSelecionado(null);
                }}
                disabled={mesOffset >= 0}
                hitSlop={8}
                accessibilityLabel="Próximo mês"
              >
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={mesOffset >= 0 ? colors.border : colors.text}
                />
              </TouchableOpacity>
            </View>
          }
        />

        <EntradaSuave delay={0}>
          <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <Text style={styles.heroEyebrow}>SALDO MENSAL</Text>
            <View
              style={[
                styles.heroBadge,
                !saldoPositivo && styles.heroBadgeNegativo,
              ]}
            >
              <Text
                style={[
                  styles.heroBadgeText,
                  !saldoPositivo && styles.heroBadgeTextNegativo,
                ]}
              >
                {variacaoPercentual !== null
                  ? `${variacaoPercentual >= 0 ? '+' : ''}${variacaoPercentual}% vs mês ant.`
                  : saldoPositivo
                    ? 'Positivo'
                    : 'Negativo'}
              </Text>
            </View>
          </View>

          <Text style={styles.heroSaldo} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(resumo.saldo)}
          </Text>

          <View style={styles.heroDivider} />

          <View style={styles.heroSplit}>
            <View style={styles.heroMetric}>
              <View style={[styles.metricIcon, styles.metricIconReceita]}>
                <Ionicons name="arrow-up" size={14} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.metricLabel}>Receitas</Text>
                <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatCurrency(resumo.receita)}
                </Text>
                <Text style={styles.metricSub}>
                  {resumo.mensalidadesRecebidas}{' '}
                  {resumo.mensalidadesRecebidas === 1 ? 'paga' : 'pagas'}
                </Text>
              </View>
            </View>

            <View style={styles.heroVerticalDivider} />

            <View style={styles.heroMetric}>
              <View style={[styles.metricIcon, styles.metricIconDespesa]}>
                <Ionicons name="arrow-down" size={14} color={colors.drivingError} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.metricLabel}>Despesas</Text>
                <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatCurrency(resumo.despesas)}
                </Text>
                <Text style={styles.metricSub}>
                  {pagamentosPeriodo.length}{' '}
                  {pagamentosPeriodo.length === 1 ? 'lançamento' : 'lançamentos'}
                </Text>
              </View>
            </View>
          </View>
        </View>
        </EntradaSuave>

        <EntradaSuave delay={60}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.atalhosRow}
        >
          <BotaoAnimado
            contentStyle={styles.atalhoBtn}
            onPress={() => router.push('/(app)/financeiro/lucratividade')}
            accessibilityRole="button"
            accessibilityLabel="Ver lucratividade por rota"
          >
            <Ionicons name="analytics-outline" size={15} color={colors.primaryDark} />
            <Text style={styles.atalhoTexto}>Lucratividade</Text>
          </BotaoAnimado>
          <BotaoAnimado
            contentStyle={styles.atalhoBtn}
            onPress={() => router.push('/(app)/financeiro/despesa')}
            accessibilityRole="button"
            accessibilityLabel="Lançar nova despesa"
          >
            <Ionicons name="add-circle-outline" size={15} color={colors.primaryDark} />
            <Text style={styles.atalhoTexto}>Nova Despesa</Text>
          </BotaoAnimado>
          <BotaoAnimado
            contentStyle={styles.atalhoBtn}
            onPress={exportarFinanceiroMes}
            accessibilityRole="button"
            accessibilityLabel="Exportar relatório mensal"
          >
            <Ionicons name="share-outline" size={15} color={colors.primaryDark} />
            <Text style={styles.atalhoTexto}>Exportar CSV</Text>
          </BotaoAnimado>
        </ScrollView>
        </EntradaSuave>

        <EntradaSuave delay={110}>
        <Card style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <View style={styles.flex}>
              <Text style={styles.chartTitle}>Receita vs Despesas</Text>
              <Text style={styles.chartSubtitle}>
                Últimos 6 meses ({serie[0].label}–{serie[serie.length - 1].label})
              </Text>
            </View>
            <View style={styles.legendaInline}>
              <View style={[styles.legendaDot, { backgroundColor: colors.primary }]} />
              <Text style={styles.legendaText}>Receita</Text>
              <View style={[styles.legendaDot, { backgroundColor: colors.chartBrown }]} />
              <Text style={styles.legendaText}>Despesas</Text>
            </View>
          </View>
          <BarChart
            data={serie}
            selectedKey={mesSelecionado}
            onSelect={(key) => setMesSelecionado((atual) => (atual === key ? null : key))}
          />
          <Text style={styles.chartDetalhe}>
            {mesDetalhe
              ? `${mesDetalhe.label}: receita ${formatCurrency(mesDetalhe.receita)} • despesas ${formatCurrency(mesDetalhe.despesas)}`
              : 'Toque em um mês para comparar os valores'}
          </Text>
        </Card>
        </EntradaSuave>

        <EntradaSuave delay={160}>
        <Card style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <Text style={[styles.chartTitle, styles.flex]}>Composição de Despesas</Text>
            <Text style={styles.total}>Total: {formatCurrency(composicao.total)}</Text>
          </View>
          {composicao.total === 0 ? (
            <Text style={styles.empty}>Nenhuma despesa registrada neste mês.</Text>
          ) : (
            <View style={styles.donutRow}>
              <DonutChart
                fatias={composicao.fatias}
                titulo="Despesas"
                valor={formatarInteiro(composicao.total)}
              />
              <View style={styles.donutLegenda}>
                {composicao.fatias.map((f) => (
                  <View key={f.key} style={styles.donutLegendaItem}>
                    <View style={[styles.legendaQuadrado, { backgroundColor: f.color }]} />
                    <Text style={styles.donutLegendaLabel}>{f.label}</Text>
                    <Text style={styles.donutLegendaValor}>{f.percentualInteiro}%</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </Card>
        </EntradaSuave>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Mensalidades (Receitas)</Text>
          <TouchableOpacity onPress={() => router.push('/(app)/financeiro/mensalidades')} hitSlop={8}>
            <Text style={styles.link}>Ver Todas</Text>
          </TouchableOpacity>
        </View>
        {mensalidadesMes.length === 0 ? (
          <Card>
            <Text style={styles.empty}>Nenhuma mensalidade com vencimento neste mês.</Text>
          </Card>
        ) : (
          mensalidadesMes.map((m) => {
            const pendente = m.status !== 'PAGO';
            return (
              <TouchableOpacity
                key={m.id}
                activeOpacity={pendente ? 0.75 : 1}
                disabled={!pendente}
                onPress={() => acoesMensalidade(m, pagarERecarregar, cancelarERecarregar)}
                accessibilityHint={pendente ? 'Toque para marcar como paga ou cancelar' : undefined}
              >
                <Card style={styles.row}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {tituloMensalidade(m, nomeResponsavel(m.alunoId))}
                    </Text>
                    <Text style={styles.rowDate}>
                      Vencimento {isoToBR(m.dataVencimento).slice(0, 5)}
                    </Text>
                  </View>
                  <View style={styles.rowTrail}>
                    <Text style={styles.rowValor}>{formatCurrency(m.valorMensalidade)}</Text>
                    <StatusBadge status={m.status} />
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Despesas Recentes</Text>
          <TouchableOpacity onPress={() => router.push('/(app)/financeiro/despesa')} hitSlop={8}>
            <Text style={styles.link}>+ Nova</Text>
          </TouchableOpacity>
        </View>
        {despesasRecentes.length === 0 ? (
          <Card>
            <Text style={styles.empty}>Nenhuma despesa registrada neste mês.</Text>
          </Card>
        ) : (
          despesasRecentes.map((p) => (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.75}
              onPress={() => router.push({ pathname: '/(app)/financeiro/despesa', params: { id: p.id } })}
            >
              <Card style={styles.row}>
                <View style={styles.despesaIconBox}>
                  <Ionicons name="receipt-outline" size={18} color={colors.primaryDark} />
                </View>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {p.descricao}
                  </Text>
                  <Text style={styles.rowDate}>Pago em {isoToBR(p.dataPagamento).slice(0, 5)}</Text>
                </View>
                <Text style={styles.despesaValor}>- {formatCurrency(p.valorPagamento)}</Text>
              </Card>
            </TouchableOpacity>
          ))
        )}
        <TouchableOpacity style={styles.verTodas} onPress={() => router.push('/(app)/financeiro/despesas')}>
          <Text style={styles.link}>Ver todas as despesas</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
  flex: { flex: 1 },
  mesSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  mesLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text,
    minWidth: 62,
    textAlign: 'center',
  },
  heroCard: {
    backgroundColor: colors.espressoCard,
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 6,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.chartPeach,
  },
  heroBadge: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroBadgeNegativo: {
    backgroundColor: 'rgba(255, 90, 95, 0.22)',
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.drivingSuccess,
  },
  heroBadgeTextNegativo: {
    color: colors.drivingError,
  },
  heroSaldo: {
    fontSize: 31,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  heroDivider: {
    height: 1,
    backgroundColor: colors.espressoDivider,
    marginVertical: 14,
  },
  heroSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroVerticalDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.espressoDivider,
  },
  heroMetric: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricIconReceita: { backgroundColor: 'rgba(246, 146, 62, 0.22)' },
  metricIconDespesa: { backgroundColor: 'rgba(255, 90, 95, 0.2)' },
  metricLabel: { fontSize: 11, fontWeight: '600', color: colors.espressoMuted },
  metricValue: {
    marginTop: 1,
    fontSize: 15,
    fontWeight: '800',
    color: colors.white,
    fontVariant: ['tabular-nums'],
  },
  metricSub: { marginTop: 1, fontSize: 10, color: colors.espressoMuted },
  atalhosRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 14,
  },
  atalhoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  atalhoTexto: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  link: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  rowInfo: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  rowDate: { marginTop: 3, fontSize: 12, color: colors.textMuted },
  rowTrail: { alignItems: 'flex-end', gap: 5 },
  rowValor: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  despesaIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  despesaValor: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.error,
    fontVariant: ['tabular-nums'],
  },
  verTodas: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 2,
    marginBottom: 16,
  },
  empty: { textAlign: 'center', color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
  chartCard: { paddingVertical: 18 },
  chartHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 14 },
  chartTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  chartSubtitle: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  legendaInline: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 4 },
  legendaDot: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  legendaText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chartDetalhe: { marginTop: 10, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  total: { fontSize: 13, fontWeight: '800', color: colors.primaryDark, paddingTop: 3 },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  donutLegenda: { flex: 1, gap: 10 },
  donutLegendaItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendaQuadrado: { width: 12, height: 12, borderRadius: 4 },
  donutLegendaLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.text },
  donutLegendaValor: { fontSize: 13, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
