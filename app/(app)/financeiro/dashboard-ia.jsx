import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BotaoAnimado, EntradaSuave } from '../../../components/Animacoes';
import { BackHeader } from '../../../components/BackHeader';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { HorizontalBarChart } from '../../../components/charts/HorizontalBarChart';
import { LineChart } from '../../../components/charts/LineChart';
import { colors } from '../../../constants/colors';
import { buscarDashboardIA, usandoMockIA } from '../../../services/ia';
import { formatCurrency, isoToBR } from '../../../utils/formatters';
import { montarLinkMapa } from '../../../utils/mensagens';

const PRODUTOS = [
  { id: 'GASOLINA', labelKey: 'dashboardIa.produtos.gasolina' },
  { id: 'GASOLINA ADITIVADA', labelKey: 'dashboardIa.produtos.aditivada' },
  { id: 'ETANOL', labelKey: 'dashboardIa.produtos.etanol' },
  { id: 'DIESEL', labelKey: 'dashboardIa.produtos.diesel' },
  { id: 'GNV', labelKey: 'dashboardIa.produtos.gnv' },
];

const ESTILO_CATEGORIA = {
  economia: {
    icone: 'wallet-outline',
    cor: colors.successAlt,
    fundo: colors.successBg,
  },
  tendencia: {
    icone: 'trending-up-outline',
    cor: colors.primaryDark,
    fundo: colors.primarySoft,
  },
  mercado: {
    icone: 'storefront-outline',
    cor: colors.info,
    fundo: colors.infoBg,
  },
};

function labelProvedor(provedor) {
  if (provedor === 'gemini') return 'Gemini';
  if (provedor === 'anthropic') return 'Claude';
  return provedor || 'IA';
}

export default function DashboardIaScreen() {
  const { t } = useTranslation('financeiro');
  const [municipio, setMunicipio] = useState('São Paulo');
  const [produto, setProduto] = useState('GASOLINA');
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [regerando, setRegerando] = useState(false);
  const [erro, setErro] = useState(null);
  const [coletaSelecionada, setColetaSelecionada] = useState(null);

  const carregar = useCallback(
    async ({ mun = municipio, prod = produto, forcar = false } = {}) => {
      setErro(null);
      if (forcar) {
        setRegerando(true);
      } else {
        setCarregando(true);
      }
      try {
        const resposta = await buscarDashboardIA({ municipio: mun, produto: prod, forcar });
        setDados(resposta);
        setColetaSelecionada(resposta.historico?.[resposta.historico.length - 1]?.dataColeta ?? null);
      } catch (e) {
        setErro(e);
      } finally {
        setCarregando(false);
        setRegerando(false);
      }
    },
    [municipio, produto]
  );

  useEffect(() => {
    carregar({ mun: municipio, prod: produto, forcar: false });
  }, [carregar, municipio, produto]);

  const municipiosChips = useMemo(() => {
    const lista = dados?.municipiosDisponiveis?.length
      ? dados.municipiosDisponiveis
      : ['São Paulo', 'Guarulhos', 'Osasco', 'Santo André', 'São Bernardo do Campo'];
    return lista.slice(0, 8);
  }, [dados?.municipiosDisponiveis]);

  const pontoDetalhe = useMemo(
    () => (dados?.historico || []).find((h) => h.dataColeta === coletaSelecionada) ?? null,
    [dados?.historico, coletaSelecionada]
  );

  const abrirMapa = (posto) => {
    Linking.openURL(montarLinkMapa(posto)).catch(() =>
      Alert.alert(t('dashboardIa.erroMapaTitulo'), t('dashboardIa.erroMapaMensagem'))
    );
  };

  const produtoAtualLabel = useMemo(() => {
    const item = PRODUTOS.find((p) => p.id === produto);
    return item ? t(item.labelKey) : produto;
  }, [produto, t]);

  if (carregando && !dados) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.content}>
          <BackHeader title={t('dashboardIa.titulo')} subtitle={t('dashboardIa.subtitulo')} />
          <EstadoCarregamento erro={erro} onTentarNovamente={() => carregar()} />
        </View>
      </SafeAreaView>
    );
  }

  const kpis = dados?.kpis;
  const tendenciaPositiva = kpis?.direcaoTendencia === 'caindo';
  const tendenciaAlta = kpis?.direcaoTendencia === 'subindo';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <BackHeader
          title={t('dashboardIa.titulo')}
          subtitle={t('dashboardIa.subtitulo')}
          right={
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={() => carregar({ forcar: true })}
              disabled={regerando || carregando}
              accessibilityRole="button"
              accessibilityLabel={t('dashboardIa.regerarA11y')}
            >
              {regerando ? (
                <ActivityIndicator size="small" color={colors.primaryDark} />
              ) : (
                <Ionicons name="sparkles" size={17} color={colors.primaryDark} />
              )}
            </TouchableOpacity>
          }
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {PRODUTOS.map((item) => {
            const ativo = produto === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.chip, ativo && styles.chipAtivo]}
                onPress={() => setProduto(item.id)}
                disabled={carregando || regerando}
              >
                <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>{t(item.labelKey)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.municipiosRow}
        >
          {municipiosChips.map((mun) => {
            const ativo =
              mun.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() ===
              municipio.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            return (
              <TouchableOpacity
                key={mun}
                style={[styles.munChip, ativo && styles.munChipAtivo]}
                onPress={() => setMunicipio(mun)}
                disabled={carregando || regerando}
              >
                <Ionicons
                  name="location-outline"
                  size={12}
                  color={ativo ? colors.white : colors.textSecondary}
                />
                <Text style={[styles.munTexto, ativo && styles.munTextoAtivo]}>{mun}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {erro ? (
          <Card style={styles.erroCard}>
            <Text style={styles.erroTexto}>{erro.message}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => carregar()}>
              <Text style={styles.retryTexto}>{t('dashboardIa.tentarNovamente')}</Text>
            </TouchableOpacity>
          </Card>
        ) : null}

        {carregando && dados ? (
          <View style={styles.loadingInline}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingTexto}>{t('dashboardIa.atualizando')}</Text>
          </View>
        ) : null}

        {!kpis ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="analytics-outline" size={38} color={colors.border} />
            <Text style={styles.emptyTitle}>{t('dashboardIa.vazioTitulo')}</Text>
            <Text style={styles.emptyText}>
              {t('dashboardIa.vazioTexto', { produto: produtoAtualLabel, municipio })}
            </Text>
          </Card>
        ) : (
          <>
            <EntradaSuave delay={0}>
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <Text style={styles.heroEyebrow}>
                    {t('dashboardIa.heroEyebrow', { produto: produtoAtualLabel.toUpperCase() })}
                  </Text>
                  {kpis.direcaoTendencia ? (
                    <View
                      style={[
                        styles.trendBadge,
                        tendenciaPositiva && styles.trendBadgeBaixa,
                        tendenciaAlta && styles.trendBadgeAlta,
                      ]}
                    >
                      <Ionicons
                        name={
                          tendenciaAlta
                            ? 'trending-up'
                            : tendenciaPositiva
                              ? 'trending-down'
                              : 'remove'
                        }
                        size={12}
                        color={
                          tendenciaAlta
                            ? colors.drivingError
                            : tendenciaPositiva
                              ? colors.drivingSuccess
                              : colors.chartPeach
                        }
                      />
                      <Text
                        style={[
                          styles.trendText,
                          tendenciaPositiva && styles.trendTextBaixa,
                          tendenciaAlta && styles.trendTextAlta,
                        ]}
                      >
                        {kpis.variacaoPercentual !== null && kpis.variacaoPercentual !== undefined
                          ? `${kpis.variacaoPercentual > 0 ? '+' : ''}${kpis.variacaoPercentual}%`
                          : t('dashboardIa.estavel')}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.heroValorRow}>
                  <Text style={styles.heroValor} numberOfLines={1} adjustsFontSizeToFit>
                    {formatCurrency(kpis.precoMedio)}
                  </Text>
                  <Text style={styles.heroUnidade}>/L</Text>
                </View>

                <Text style={styles.heroMeta}>
                  {t('dashboardIa.datasetMeta', {
                    postos: kpis.postosAnalisados,
                    municipio: dados.municipio,
                    data: dados.dataColeta ? isoToBR(dados.dataColeta) : '--',
                    total: dados.totalRegistrosDataset,
                  })}
                </Text>

                <View style={styles.heroDivider} />

                <View style={styles.heroMetrics}>
                  <View style={styles.heroMetric}>
                    <Text style={styles.metricLabel}>{t('dashboardIa.menorPreco')}</Text>
                    <Text style={[styles.metricValue, { color: colors.drivingSuccess }]}>
                      {formatCurrency(kpis.precoMinimo)}
                    </Text>
                  </View>
                  <View style={styles.heroVerticalDivider} />
                  <View style={styles.heroMetric}>
                    <Text style={styles.metricLabel}>{t('dashboardIa.maiorPreco')}</Text>
                    <Text style={[styles.metricValue, { color: colors.drivingError }]}>
                      {formatCurrency(kpis.precoMaximo)}
                    </Text>
                  </View>
                  <View style={styles.heroVerticalDivider} />
                  <View style={styles.heroMetric}>
                    <Text style={styles.metricLabel}>{t('dashboardIa.economiaEst')}</Text>
                    <Text style={[styles.metricValue, { color: colors.primary }]}>
                      {kpis.economiaMensalEstimada
                        ? `${formatCurrency(kpis.economiaMensalEstimada)}`
                        : `${formatCurrency(kpis.economiaPorLitro)}/L`}
                    </Text>
                  </View>
                </View>
              </View>
            </EntradaSuave>

            <EntradaSuave delay={60}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="sparkles" size={18} color={colors.primaryDark} />
                  <Text style={styles.sectionTitle}>{t('dashboardIa.insightsTitulo')}</Text>
                </View>
                <View style={[styles.iaBadge, !dados.geradoPorIa && styles.iaBadgeFallback]}>
                  <Text style={[styles.iaBadgeText, !dados.geradoPorIa && styles.iaBadgeTextFallback]}>
                    {usandoMockIA()
                      ? t('dashboardIa.modoDemo')
                      : dados.geradoPorIa
                        ? t('dashboardIa.badgeIa', { provedor: labelProvedor(dados.provedor) })
                        : t('dashboardIa.badgeLocal')}
                  </Text>
                </View>
              </View>

              {dados.avisoIa ? (
                <View style={styles.avisoBox}>
                  <Ionicons name="information-circle-outline" size={15} color={colors.info} />
                  <Text style={styles.avisoTexto}>{dados.avisoIa}</Text>
                </View>
              ) : null}

              <View style={styles.insightsList}>
                {(dados.insights || []).map((insight) => {
                  const visual = ESTILO_CATEGORIA[insight.categoria] || ESTILO_CATEGORIA.mercado;
                  return (
                    <Card key={`insight-${insight.numero}`} style={styles.insightCard}>
                      <View style={styles.insightTopo}>
                        <View style={[styles.insightIcone, { backgroundColor: visual.fundo }]}>
                          <Ionicons name={visual.icone} size={18} color={visual.cor} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.insightNumero}>
                            {t('dashboardIa.insightRotulo', {
                              numero: String(insight.numero).padStart(2, '0'),
                              categoria: t(`dashboardIa.categorias.${insight.categoria}`),
                            })}
                          </Text>
                          <Text style={styles.insightTitulo}>{insight.titulo}</Text>
                        </View>
                        <View style={[styles.destaquePill, { backgroundColor: visual.fundo }]}>
                          <Text style={[styles.destaqueTexto, { color: visual.cor }]}>
                            {insight.destaque}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.insightDescricao}>{insight.descricao}</Text>
                    </Card>
                  );
                })}
              </View>

              <BotaoAnimado
                contentStyle={styles.regerarBtn}
                onPress={() => carregar({ forcar: true })}
                disabled={regerando || carregando}
                accessibilityRole="button"
                accessibilityLabel={t('dashboardIa.regerarBotao')}
              >
                {regerando ? (
                  <ActivityIndicator size="small" color={colors.primaryDark} />
                ) : (
                  <Ionicons name="refresh" size={15} color={colors.primaryDark} />
                )}
                <Text style={styles.regerarBtnTexto}>
                  {regerando ? t('dashboardIa.regerando') : t('dashboardIa.regerarBotao')}
                </Text>
              </BotaoAnimado>
            </EntradaSuave>

            {dados.historico?.length ? (
              <EntradaSuave delay={110}>
                <Card style={styles.chartCard}>
                  <View style={styles.chartHeader}>
                    <View style={styles.flex}>
                      <Text style={styles.chartTitle}>{t('dashboardIa.evolucaoTitulo')}</Text>
                      <Text style={styles.chartSubtitle}>{t('dashboardIa.evolucaoSubtitulo')}</Text>
                    </View>
                    <View style={styles.legendaInline}>
                      <View style={[styles.legendaDot, { backgroundColor: colors.primaryDark }]} />
                      <Text style={styles.legendaText}>{t('dashboardIa.legendaMedia')}</Text>
                      <View style={[styles.legendaDot, { backgroundColor: colors.successAlt }]} />
                      <Text style={styles.legendaText}>{t('dashboardIa.legendaMinimo')}</Text>
                    </View>
                  </View>

                  <LineChart
                    data={dados.historico}
                    selectedKey={coletaSelecionada}
                    onSelect={(dataKey) => setColetaSelecionada(dataKey)}
                  />

                  <Text style={styles.chartDetalhe}>
                    {pontoDetalhe
                      ? t('dashboardIa.detalheColeta', {
                          data: isoToBR(pontoDetalhe.dataColeta),
                          media: formatCurrency(pontoDetalhe.media),
                          minimo: formatCurrency(pontoDetalhe.minimo),
                          postos: pontoDetalhe.postos,
                        })
                      : t('dashboardIa.toqueColeta')}
                  </Text>
                </Card>
              </EntradaSuave>
            ) : null}

            {dados.porBandeira?.length ? (
              <EntradaSuave delay={150}>
                <Card style={styles.chartCard}>
                  <View style={styles.chartHeader}>
                    <View style={styles.flex}>
                      <Text style={styles.chartTitle}>{t('dashboardIa.bandeirasTitulo')}</Text>
                      <Text style={styles.chartSubtitle}>{t('dashboardIa.bandeirasSubtitulo')}</Text>
                    </View>
                  </View>

                  <HorizontalBarChart
                    data={dados.porBandeira}
                    formatarPostos={(count) => t('dashboardIa.postosCount', { count })}
                  />
                </Card>
              </EntradaSuave>
            ) : null}

            {dados.postosMaisBaratos?.length ? (
              <EntradaSuave delay={190}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>{t('dashboardIa.postosTitulo')}</Text>
                  <Text style={styles.sectionSub}>{dados.municipio}</Text>
                </View>

                {dados.postosMaisBaratos.map((posto, indice) => (
                  <Card key={`${posto.revenda}-${indice}`} style={styles.postoCard}>
                    <View style={styles.postoRank}>
                      <Text style={styles.postoRankText}>{indice + 1}</Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.postoNome} numberOfLines={1}>
                        {posto.revenda}
                      </Text>
                      <Text style={styles.postoBandeira} numberOfLines={1}>
                        {posto.bandeira}
                      </Text>
                      <Text style={styles.postoEnd} numberOfLines={2}>
                        {[posto.endereco, posto.bairro].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                    <View style={styles.postoRight}>
                      <Text style={styles.postoPreco}>{formatCurrency(posto.precoVenda)}</Text>
                      <TouchableOpacity
                        style={styles.mapaBtn}
                        onPress={() => abrirMapa(posto)}
                        accessibilityRole="button"
                        accessibilityLabel={t('dashboardIa.abrirMapaA11y', { nome: posto.revenda })}
                      >
                        <Ionicons name="navigate-outline" size={13} color={colors.primaryDark} />
                        <Text style={styles.mapaBtnTexto}>{t('dashboardIa.mapa')}</Text>
                      </TouchableOpacity>
                    </View>
                  </Card>
                ))}
              </EntradaSuave>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
  flex: { flex: 1 },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  chip: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipAtivo: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipTexto: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  chipTextoAtivo: { color: colors.white },
  municipiosRow: { flexDirection: 'row', gap: 7, paddingBottom: 14 },
  munChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceWarm,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  munChipAtivo: { backgroundColor: colors.espressoCard },
  munTexto: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  munTextoAtivo: { color: colors.white },
  erroCard: {
    backgroundColor: colors.errorBg,
    borderColor: colors.error,
    marginBottom: 14,
    gap: 8,
  },
  erroTexto: { fontSize: 13, color: colors.error, fontWeight: '600' },
  retryBtn: { alignSelf: 'flex-start' },
  retryTexto: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  loadingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  loadingTexto: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  heroCard: {
    backgroundColor: colors.espressoCard,
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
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
    marginBottom: 6,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.chartPeach,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 198, 160, 0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  trendBadgeBaixa: { backgroundColor: 'rgba(46, 204, 113, 0.2)' },
  trendBadgeAlta: { backgroundColor: 'rgba(255, 90, 95, 0.22)' },
  trendText: { fontSize: 11, fontWeight: '800', color: colors.chartPeach },
  trendTextBaixa: { color: colors.drivingSuccess },
  trendTextAlta: { color: colors.drivingError },
  heroValorRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  heroValor: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  heroUnidade: { fontSize: 15, fontWeight: '700', color: colors.espressoMuted },
  heroMeta: { marginTop: 4, fontSize: 11, color: colors.espressoMuted },
  heroDivider: {
    height: 1,
    backgroundColor: colors.espressoDivider,
    marginVertical: 14,
  },
  heroMetrics: { flexDirection: 'row', alignItems: 'center' },
  heroMetric: { flex: 1, alignItems: 'center', gap: 2 },
  heroVerticalDivider: {
    width: 1,
    height: 32,
    backgroundColor: colors.espressoDivider,
  },
  metricLabel: { fontSize: 10, fontWeight: '600', color: colors.espressoMuted },
  metricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.white,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
    gap: 8,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  sectionSub: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  iaBadge: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  iaBadgeFallback: {
    backgroundColor: colors.infoBg,
    borderColor: colors.infoBg,
  },
  iaBadgeText: { fontSize: 11, fontWeight: '800', color: colors.primaryDark },
  iaBadgeTextFallback: { color: colors.info },
  avisoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoBg,
    borderRadius: 12,
    padding: 11,
    marginBottom: 10,
  },
  avisoTexto: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  insightsList: { gap: 10 },
  insightCard: { gap: 8, marginBottom: 0 },
  insightTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  insightIcone: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightNumero: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  insightTitulo: { marginTop: 1, fontSize: 14, fontWeight: '800', color: colors.text },
  destaquePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  destaqueTexto: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  insightDescricao: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  regerarBtn: {
    marginTop: 10,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 14,
    paddingVertical: 11,
  },
  regerarBtnTexto: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  chartCard: { paddingVertical: 18, marginBottom: 14 },
  chartHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 14 },
  chartTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  chartSubtitle: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  legendaInline: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 3 },
  legendaDot: { width: 9, height: 9, borderRadius: 3, marginLeft: 4 },
  legendaText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chartDetalhe: { marginTop: 10, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  postoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  postoRank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postoRankText: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  postoNome: { fontSize: 14, fontWeight: '800', color: colors.text },
  postoBandeira: { fontSize: 11, fontWeight: '700', color: colors.primaryDark, marginTop: 1 },
  postoEnd: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  postoRight: { alignItems: 'flex-end', gap: 6 },
  postoPreco: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  mapaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  mapaBtnTexto: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
