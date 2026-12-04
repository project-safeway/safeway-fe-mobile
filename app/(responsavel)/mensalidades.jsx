import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EstadoCarregamento } from '../../components/EstadoCarregamento';
import { RodapePaginacao } from '../../components/RodapePaginacao';
import { FiltroChip } from '../../components/financeiro/FiltroChip';
import { ModalPixCobranca } from '../../components/financeiro/ModalPixCobranca';
import { StatusBadge } from '../../components/financeiro/StatusBadge';
import { ScreenHeader } from '../../components/ScreenHeader';
import { colors } from '../../constants/colors';
import { listarMensalidadesFilhosPaginadas } from '../../services/responsavel';
import { gerarPixMensalidade } from '../../utils/cobranca';
import { formatCurrency, isoToBR } from '../../utils/formatters';
import { mesclarSemDuplicatas } from '../../utils/paginacao';
import { opcoesAnosMensalidade } from '../../utils/responsavel';

const TAMANHO_PAGINA = 20;

export default function ResponsavelMensalidadesScreen() {
  const { t } = useTranslation('responsavel');
  const anosDisponiveis = useMemo(() => opcoesAnosMensalidade(), []);
  const [anoSelecionado, setAnoSelecionado] = useState(null);
  const [mensalidades, setMensalidades] = useState(null);
  const [pagina, setPagina] = useState(0);
  const [temMais, setTemMais] = useState(false);
  const [totalItens, setTotalItens] = useState(0);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState(null);
  const [pixModal, setPixModal] = useState(null);
  const requisicaoIdRef = useRef(0);

  const recarregar = useCallback(async () => {
    const reqId = requisicaoIdRef.current + 1;
    requisicaoIdRef.current = reqId;
    setErro(null);
    setMensalidades(null);
    setCarregandoMais(false);
    try {
      const res = await listarMensalidadesFilhosPaginadas({
        ano: anoSelecionado,
        page: 0,
        size: TAMANHO_PAGINA,
      });
      if (requisicaoIdRef.current !== reqId) return;
      setMensalidades(res.itens);
      setPagina(res.pagina);
      setTemMais(res.temMais);
      setTotalItens(res.totalItens);
    } catch (e) {
      if (requisicaoIdRef.current !== reqId) return;
      setErro(e);
    }
  }, [anoSelecionado]);

  const carregarMais = useCallback(async () => {
    if (carregandoMais || !temMais || !mensalidades) return;
    const reqId = requisicaoIdRef.current;
    setCarregandoMais(true);
    try {
      const res = await listarMensalidadesFilhosPaginadas({
        ano: anoSelecionado,
        page: pagina + 1,
        size: TAMANHO_PAGINA,
      });
      if (requisicaoIdRef.current !== reqId) return;
      setMensalidades((prev) => mesclarSemDuplicatas(prev || [], res.itens));
      setPagina(res.pagina);
      setTemMais(res.temMais);
      setTotalItens(res.totalItens);
    } catch (e) {
      Alert.alert(t('mensalidades.erroCarregarMais'), e.message);
    } finally {
      if (requisicaoIdRef.current === reqId) setCarregandoMais(false);
    }
  }, [anoSelecionado, carregandoMais, temMais, mensalidades, pagina, t]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar])
  );

  const selecionarAno = (ano) => {
    setAnoSelecionado((atual) => (atual === ano ? null : ano));
  };

  const montarBrCodeItem = (item) =>
    gerarPixMensalidade({
      mensalidadeId: item.id,
      nomeAluno: item.nomeAluno,
      valorMensalidade: item.valorMensalidade,
      dataVencimento: item.dataVencimento,
      chavePix: item.motoristaChavePix,
      nomeMotorista: item.motoristaNome,
    });

  const compartilharPixCopiaECola = async (item) => {
    const brCode = montarBrCodeItem(item);
    const payload = brCode || item.motoristaChavePix;
    if (!payload) return;
    try {
      await Share.share({
        title: t('mensalidades.compartilharTitulo', {
          nome: item.nomeAluno || t('mensalidades.mensalidadePadrao'),
        }),
        message: payload,
      });
    } catch {
      Alert.alert(brCode ? t('mensalidades.pixCopiaECola') : t('mensalidades.chavePix'), payload);
    }
  };

  const abrirQrPix = (item) => {
    const brCode = montarBrCodeItem(item);
    setPixModal({
      item,
      brCode,
    });
  };

  const totalExibido = totalItens || (mensalidades ? mensalidades.length : 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={mensalidades || []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        onEndReached={carregarMais}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <>
            <ScreenHeader
              eyebrow={t('mensalidades.eyebrow')}
              title={t('mensalidades.titulo')}
              subtitle={t('mensalidades.subtitulo')}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filtrosAno}
            >
              <FiltroChip
                label={t('mensalidades.todosAnos')}
                active={anoSelecionado === null}
                onPress={() => setAnoSelecionado(null)}
              />
              {anosDisponiveis.map((ano) => (
                <FiltroChip
                  key={ano}
                  label={String(ano)}
                  active={anoSelecionado === ano}
                  onPress={() => selecionarAno(ano)}
                />
              ))}
            </ScrollView>
            {mensalidades ? (
              <Text style={styles.contagem}>
                {t('mensalidades.contagem', { count: totalExibido })}
                {anoSelecionado ? ` ${t('mensalidades.emAno', { ano: anoSelecionado })}` : ''}
              </Text>
            ) : null}
          </>
        }
        ListFooterComponent={
          <RodapePaginacao
            carregando={carregandoMais}
            temMais={temMais}
            carregados={mensalidades?.length || 0}
            total={totalItens}
            onCarregarMais={carregarMais}
          />
        }
        ListEmptyComponent={
          !mensalidades ? (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          ) : (
            <Card style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={38} color={colors.border} />
              <Text style={styles.emptyTitle}>{t('mensalidades.vazioTitulo')}</Text>
              <Text style={styles.emptyText}>
                {anoSelecionado
                  ? t('mensalidades.vazioAno', { ano: anoSelecionado })
                  : t('mensalidades.vazioTexto')}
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
                {t('mensalidades.vencimento', { data: isoToBR(item.dataVencimento) })}
                {item.dataPagamento
                  ? ` • ${t('mensalidades.pagoEm', { data: isoToBR(item.dataPagamento) })}`
                  : ''}
              </Text>

              {item.status === 'PAGO' ? (
                <View style={styles.recibo}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.successAlt} />
                  <Text style={styles.reciboTexto}>
                    {t('mensalidades.pagamentoConfirmado', {
                      valor: formatCurrency(item.valorPago ?? item.valorMensalidade),
                    })}
                  </Text>
                </View>
              ) : null}

              {emAberto && item.motoristaChavePix ? (
                <View style={styles.pixBox}>
                  <View style={styles.pixInfo}>
                    <Text style={styles.pixLabel}>
                      {t('mensalidades.pixDe', {
                        nome: item.motoristaNome || t('mensalidades.motoristaPadrao'),
                      })}
                    </Text>
                    <Text style={styles.pixChave} selectable>
                      {item.motoristaChavePix}
                    </Text>
                  </View>
                  <View style={styles.pixAcoes}>
                    <TouchableOpacity
                      style={styles.pixBtn}
                      onPress={() => compartilharPixCopiaECola(item)}
                      accessibilityRole="button"
                      accessibilityLabel={t('mensalidades.copiarA11y', { nome: item.nomeAluno })}
                    >
                      <Ionicons name="copy-outline" size={14} color={colors.primaryDark} />
                      <Text style={styles.pixBtnTexto}>{t('mensalidades.copiaECola')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.pixQrBtn}
                      onPress={() => abrirQrPix(item)}
                      accessibilityRole="button"
                      accessibilityLabel={t('mensalidades.qrA11y', { nome: item.nomeAluno })}
                    >
                      <Ionicons name="qr-code-outline" size={14} color={colors.white} />
                      <Text style={styles.pixQrBtnTexto}>{t('mensalidades.qrCode')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </Card>
          );
        }}
      />

      <ModalPixCobranca
        visible={Boolean(pixModal)}
        onClose={() => setPixModal(null)}
        brCode={pixModal?.brCode ?? null}
        chavePix={pixModal?.item?.motoristaChavePix ?? null}
        valor={pixModal?.item?.valorMensalidade ?? null}
        nomeAluno={pixModal?.item?.nomeAluno ?? null}
        nomeRecebedor={pixModal?.item?.motoristaNome ?? null}
        dataVencimento={pixModal?.item?.dataVencimento ?? null}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  filtrosAno: { gap: 8, paddingBottom: 12 },
  contagem: { fontSize: 12, color: colors.textMuted, marginBottom: 8 },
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
    gap: 10,
    marginTop: 4,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pixInfo: { gap: 2 },
  pixLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  pixChave: { fontSize: 13, fontWeight: '700', color: colors.text },
  pixAcoes: { flexDirection: 'row', gap: 8 },
  pixBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pixBtnTexto: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  pixQrBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.primaryDark,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pixQrBtnTexto: { fontSize: 12, fontWeight: '700', color: colors.white },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
