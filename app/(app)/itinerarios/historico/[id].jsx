import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View, Text, StyleSheet, FlatList, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../../components/BackHeader';
import { Card } from '../../../../components/Card';
import { Input } from '../../../../components/Input';
import { Select } from '../../../../components/Select';
import { EstadoCarregamento } from '../../../../components/EstadoCarregamento';
import { RodapePaginacao } from '../../../../components/RodapePaginacao';
import { colors } from '../../../../constants/colors';
import { buscarItinerario } from '../../../../services/itinerarios';
import { listarChamadasPaginadas } from '../../../../services/chamadas';
import { exportarArquivoTexto } from '../../../../services/exportacao';
import { listarAlunos } from '../../../../services/alunos';
import { maskDate } from '../../../../utils/formatters';
import { STATUS_CHAMADA_LABELS, TIPO_VIAGEM_LABELS } from '../../../../utils/constants';
import { mesclarSemDuplicatas } from '../../../../utils/paginacao';
import { infoPresenca, statusPresencaDaApi } from '../../../../utils/presenca';
import { gerarCsvFrequencia, gerarResumoTextoFrequencia } from '../../../../utils/relatorios';
import { useKeyboardBottomInset } from '../../../../hooks/useKeyboardBottomInset';

const FILTROS_INICIAIS = {
  dataInicio: '',
  dataFim: '',
  statusChamada: '',
  statusPresenca: '',
  escola: '',
  ordem: 'az',
};

function parseDataBR(valor, fimDoDia = false) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  if (!match) return null;
  const [, d, m, a] = match;
  const data = new Date(Number(a), Number(m) - 1, Number(d));
  if (fimDoDia) data.setHours(23, 59, 59, 999);
  return isNaN(data.getTime()) ? null : data;
}

function processarHistorico(chamadas, alunos, t) {
  const responsavelPorAluno = Object.fromEntries(
    alunos.map((aluno) => [aluno.id, aluno.guardians?.[0]?.name])
  );
  return chamadas.flatMap((chamada) =>
    (chamada.presences || []).map((presenca) => {
      const dataCompleta = new Date(presenca.date || chamada.createdAt);
      return {
        id: `${chamada.id}-${presenca.studentId}`,
        nomeAluno: presenca.studentName || t('historico.semNome'),
        escola: presenca.schoolName || t('historico.naoInformado'),
        responsavel: responsavelPorAluno[presenca.studentId] || t('historico.naoInformado'),
        sala: presenca.classroom || '',
        data: dataCompleta.toLocaleDateString('pt-BR'),
        horarioRegistro: dataCompleta.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        statusPresenca: statusPresencaDaApi(presenca.presence),
        statusChamada: chamada.status,
        dataCompleta,
      };
    })
  );
}

export default function HistoricoScreen() {
  const { t } = useTranslation('itinerarios');
  const { id } = useLocalSearchParams();
  const keyboardInset = useKeyboardBottomInset();
  const [itinerario, setItinerario] = useState(null);
  const [alunos, setAlunos] = useState([]);
  const [chamadas, setChamadas] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState(null);
  const [paginacao, setPaginacao] = useState({ pagina: -1, temMais: false, totalItens: 0 });
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [filtros, setFiltros] = useState(FILTROS_INICIAIS);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const paginacaoRef = useRef({ pagina: -1, temMais: false, totalItens: 0 });
  const carregandoMaisRef = useRef(false);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const [dadosItinerario, paginaChamadas, listaAlunos] = await Promise.all([
        buscarItinerario(id),
        listarChamadasPaginadas(id, { page: 0, status: filtros.statusChamada || undefined }),
        listarAlunos(),
      ]);
      const estado = {
        pagina: paginaChamadas.pagina,
        temMais: paginaChamadas.temMais,
        totalItens: paginaChamadas.totalItens,
      };
      paginacaoRef.current = estado;
      setPaginacao(estado);
      setItinerario(dadosItinerario);
      setAlunos(listaAlunos);
      setChamadas(paginaChamadas.itens);
      setCarregado(true);
    } catch (e) {
      setErro(e);
    }
  }, [id, filtros.statusChamada]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  const carregarMais = useCallback(async () => {
    const atual = paginacaoRef.current;
    if (!atual.temMais || carregandoMaisRef.current) return;
    carregandoMaisRef.current = true;
    setCarregandoMais(true);
    try {
      const proximaPagina = atual.pagina + 1;
      const resultado = await listarChamadasPaginadas(id, {
        page: proximaPagina,
        status: filtros.statusChamada || undefined,
      });
      const estado = {
        pagina: resultado.pagina,
        temMais: resultado.temMais,
        totalItens: resultado.totalItens,
      };
      paginacaoRef.current = estado;
      setPaginacao(estado);
      setChamadas((prev) => mesclarSemDuplicatas(prev, resultado.itens));
    } catch (e) {
      Alert.alert(t('historico.erroCarregarMais'), e.message);
    } finally {
      carregandoMaisRef.current = false;
      setCarregandoMais(false);
    }
  }, [id, filtros.statusChamada, t]);

  const historico = useMemo(() => processarHistorico(chamadas, alunos, t), [chamadas, alunos, t]);

  const escolaOptions = useMemo(
    () => [
      { value: '', label: t('historico.todas') },
      ...[...new Set(historico.map((d) => d.escola))].map((e) => ({ value: e, label: e })),
    ],
    [historico, t]
  );

  const statusOptions = [
    { value: '', label: t('historico.todos') },
    ...Object.entries(STATUS_CHAMADA_LABELS).map(([value, label]) => ({ value, label })),
  ];

  const presencaOptions = [
    { value: '', label: t('historico.todas') },
    { value: 'PRESENTE', label: t('comum:presenca.PRESENTE') },
    { value: 'ENTREGUE', label: t('comum:presenca.ENTREGUE') },
    { value: 'AUSENTE', label: t('comum:presenca.AUSENTE') },
  ];

  const ordemOptions = [
    { value: 'az', label: t('historico.ordemAZ') },
    { value: 'za', label: t('historico.ordemZA') },
  ];

  const filtrados = useMemo(() => {
    let lista = [...historico];
    if (filtros.statusChamada) lista = lista.filter((d) => d.statusChamada === filtros.statusChamada);
    if (filtros.statusPresenca) lista = lista.filter((d) => d.statusPresenca === filtros.statusPresenca);
    if (filtros.escola) lista = lista.filter((d) => d.escola === filtros.escola);
    const inicio = parseDataBR(filtros.dataInicio);
    if (inicio) lista = lista.filter((d) => d.dataCompleta >= inicio);
    const fim = parseDataBR(filtros.dataFim, true);
    if (fim) lista = lista.filter((d) => d.dataCompleta <= fim);
    lista.sort((a, b) =>
      filtros.ordem === 'za' ? b.nomeAluno.localeCompare(a.nomeAluno) : a.nomeAluno.localeCompare(b.nomeAluno)
    );
    return lista;
  }, [historico, filtros]);

  const setFiltro = (campo, valor) => setFiltros((prev) => ({ ...prev, [campo]: valor }));
  const filtrosAtivos = ['dataInicio', 'dataFim', 'statusChamada', 'statusPresenca', 'escola'].filter(
    (k) => filtros[k]
  ).length;
  const totalPresentes = filtrados.filter((d) => d.statusPresenca === 'PRESENTE').length;
  const totalEntregues = filtrados.filter((d) => d.statusPresenca === 'ENTREGUE').length;
  const totalAusentes = filtrados.filter((d) => d.statusPresenca === 'AUSENTE').length;

  const exportarFrequencia = () => {
    if (!filtrados.length) {
      Alert.alert(t('historico.semRegistrosTitulo'), t('historico.semRegistrosMensagem'));
      return;
    }
    const nomeRota = itinerario?.name || 'itinerario';
    const slug = nomeRota.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'rota';
    Alert.alert(t('historico.exportarTitulo'), t('historico.exportarMensagem'), [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('historico.formatoCsv'),
        onPress: () =>
          exportarArquivoTexto({
            nomeArquivo: `safeway-frequencia-${slug}.csv`,
            titulo: t('historico.arquivoTituloCsv', { nome: nomeRota }),
            conteudo: gerarCsvFrequencia({ registros: filtrados, nomeItinerario: nomeRota }),
          }).catch((e) => Alert.alert(t('historico.erroExportar'), e.message)),
      },
      {
        text: t('historico.formatoResumo'),
        onPress: () =>
          exportarArquivoTexto({
            nomeArquivo: `safeway-frequencia-${slug}.txt`,
            titulo: t('historico.arquivoTituloResumo', { nome: nomeRota }),
            conteudo: gerarResumoTextoFrequencia({ registros: filtrados, nomeItinerario: nomeRota }),
          }).catch((e) => Alert.alert(t('historico.erroExportar'), e.message)),
      },
    ]);
  };

  const header = (
    <>
      <BackHeader
        title={t('historico.titulo')}
        subtitle={t('historico.subtitulo')}
        right={
          <TouchableOpacity
            style={styles.exportarBtn}
            onPress={exportarFrequencia}
            accessibilityRole="button"
            accessibilityLabel={t('historico.exportarAcessibilidade')}
          >
            <Ionicons name="share-outline" size={16} color={colors.primary} />
            <Text style={styles.exportarTexto}>{t('historico.exportar')}</Text>
          </TouchableOpacity>
        }
      />
      {itinerario ? (
        <Text style={styles.itinerarioInfo}>
          {itinerario.name} • {TIPO_VIAGEM_LABELS[itinerario.routeType] ?? itinerario.routeType}
        </Text>
      ) : null}

      <View style={styles.stats}>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>{t('historico.presentes')}</Text>
          <Text style={[styles.statValue, { color: colors.success }]}>{totalPresentes}</Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>{t('historico.entregues')}</Text>
          <Text style={[styles.statValue, { color: colors.info }]}>{totalEntregues}</Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>{t('historico.ausencias')}</Text>
          <Text style={[styles.statValue, { color: colors.error }]}>{totalAusentes}</Text>
        </Card>
      </View>

      <Card>
        <TouchableOpacity style={styles.filtrosHead} onPress={() => setFiltrosAbertos((v) => !v)}>
          <Ionicons name="options-outline" size={18} color={colors.text} />
          <Text style={styles.filtrosTitle}>{t('historico.filtros')}</Text>
          {filtrosAtivos > 0 ? (
            <View style={styles.filtrosBadge}>
              <Text style={styles.filtrosBadgeText}>{filtrosAtivos}</Text>
            </View>
          ) : null}
          <View style={styles.flex} />
          <Ionicons name={filtrosAbertos ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
        </TouchableOpacity>

        {filtrosAbertos ? (
          <View style={styles.filtrosBody}>
            <View style={styles.row}>
              <View style={styles.col}>
                <Input
                  label={t('historico.dataInicio')}
                  placeholder={t('historico.dataPlaceholder')}
                  value={filtros.dataInicio}
                  onChangeText={(v) => setFiltro('dataInicio', maskDate(v))}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.col}>
                <Input
                  label={t('historico.dataFim')}
                  placeholder={t('historico.dataPlaceholder')}
                  value={filtros.dataFim}
                  onChangeText={(v) => setFiltro('dataFim', maskDate(v))}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Select
              label={t('historico.statusChamada')}
              value={filtros.statusChamada}
              options={statusOptions}
              onChange={(v) => setFiltro('statusChamada', v)}
            />
            <Select
              label={t('historico.presenca')}
              value={filtros.statusPresenca}
              options={presencaOptions}
              onChange={(v) => setFiltro('statusPresenca', v)}
            />
            <Select
              label={t('historico.escola')}
              value={filtros.escola}
              options={escolaOptions}
              onChange={(v) => setFiltro('escola', v)}
            />
            <Select
              label={t('historico.ordenarPor')}
              value={filtros.ordem}
              options={ordemOptions}
              onChange={(v) => setFiltro('ordem', v)}
            />
            {filtrosAtivos > 0 ? (
              <TouchableOpacity onPress={() => setFiltros(FILTROS_INICIAIS)} style={styles.limpar}>
                <Text style={styles.limparText}>{t('historico.limparFiltros')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </Card>

      <Text style={styles.contagem}>{t('historico.contagemRegistros', { count: filtrados.length })}</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <FlatList
          data={filtrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 28 + (Platform.OS === 'android' ? keyboardInset : 0) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={header}
          onEndReached={carregarMais}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            <RodapePaginacao
              carregando={carregandoMais}
              temMais={paginacao.temMais}
              carregados={chamadas.length}
              total={paginacao.totalItens}
              onCarregarMais={carregarMais}
            />
          }
          ListEmptyComponent={
            !carregado ? (
              <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
            ) : (
              <Card style={styles.emptyCard}>
                <Ionicons name="time-outline" size={40} color={colors.border} />
                <Text style={styles.emptyTitle}>{t('historico.vazioTitulo')}</Text>
                <Text style={styles.emptyText}>
                  {historico.length === 0
                    ? t('historico.vazioSemHistorico')
                    : t('historico.vazioAjustarFiltros')}
                </Text>
              </Card>
            )
          }
          renderItem={({ item }) => {
            const info = infoPresenca(item.statusPresenca);
            return (
              <Card style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.aluno} numberOfLines={1}>
                    {item.nomeAluno}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: info.fundo }]}>
                    <Text style={[styles.badgeText, { color: info.cor }]}>{info.rotulo}</Text>
                  </View>
                </View>
                <Text style={styles.meta}>
                  {item.escola}
                  {item.sala ? ` • ${t('historico.sala', { sala: item.sala })}` : ''}
                </Text>
                <Text style={styles.meta}>{t('historico.responsavel', { nome: item.responsavel })}</Text>
                <View style={styles.cardBottom}>
                  <Text style={styles.meta}>
                    {item.data} • {item.horarioRegistro}
                  </Text>
                  <Text style={styles.statusChamada}>
                    {STATUS_CHAMADA_LABELS[item.statusChamada] || item.statusChamada}
                  </Text>
                </View>
              </Card>
            );
          }}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20 },
  exportarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 36,
  },
  exportarTexto: { fontSize: 12, fontWeight: '700', color: colors.primary },
  itinerarioInfo: { fontSize: 13, color: colors.textMuted, marginTop: -8, marginBottom: 14 },
  stats: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, paddingHorizontal: 10, paddingVertical: 12 },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginBottom: 4 },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.text },
  filtrosHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filtrosTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  filtrosBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  filtrosBadgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  filtrosBody: { marginTop: 14 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  limpar: { alignSelf: 'flex-end', paddingVertical: 4 },
  limparText: { color: colors.primary, fontWeight: '600', fontSize: 13 },
  contagem: { fontSize: 12, color: colors.textMuted, marginBottom: 8 },
  card: { paddingVertical: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  aluno: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  statusChamada: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
