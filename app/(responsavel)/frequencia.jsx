import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { EstadoCarregamento } from '../../components/EstadoCarregamento';
import { RodapePaginacao } from '../../components/RodapePaginacao';
import { ScreenHeader } from '../../components/ScreenHeader';
import { colors } from '../../constants/colors';
import { listarHistoricoFilho, listarMeusFilhos } from '../../services/responsavel';
import { TIPO_VIAGEM_LABELS } from '../../utils/constants';
import { infoPresenca, statusPresencaDaApi } from '../../utils/presenca';

export default function ResponsavelFrequenciaScreen() {
  const { t } = useTranslation('responsavel');
  const [filhos, setFilhos] = useState(null);
  const [alunoSelecionado, setAlunoSelecionado] = useState(null);
  const [registros, setRegistros] = useState([]);
  const [paginacao, setPaginacao] = useState({ pagina: -1, temMais: false, totalItens: 0 });
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState(null);

  const paginacaoRef = useRef({ pagina: -1, temMais: false, totalItens: 0 });
  const carregandoMaisRef = useRef(false);

  const carregarFilhos = useCallback(async () => {
    setErro(null);
    try {
      const lista = await listarMeusFilhos();
      const normalizada = Array.isArray(lista) ? lista : [];
      setFilhos(normalizada);
      setAlunoSelecionado((atual) =>
        atual && normalizada.some((f) => f.studentId === atual)
          ? atual
          : normalizada[0]?.studentId ?? null
      );
    } catch (e) {
      setErro(e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregarFilhos();
    }, [carregarFilhos])
  );

  const carregarHistorico = useCallback(async (studentId) => {
    if (!studentId) return;
    setErro(null);
    try {
      const res = await listarHistoricoFilho(studentId, { page: 0, size: 20 });
      const estado = { pagina: res.pagina, temMais: res.temMais, totalItens: res.totalItens };
      paginacaoRef.current = estado;
      setPaginacao(estado);
      setRegistros(res.itens);
    } catch (e) {
      setErro(e);
    }
  }, []);

  useEffect(() => {
    if (alunoSelecionado) carregarHistorico(alunoSelecionado);
  }, [alunoSelecionado, carregarHistorico]);

  const carregarMais = useCallback(async () => {
    const atual = paginacaoRef.current;
    if (!alunoSelecionado || !atual.temMais || carregandoMaisRef.current) return;
    carregandoMaisRef.current = true;
    setCarregandoMais(true);
    try {
      const res = await listarHistoricoFilho(alunoSelecionado, { page: atual.pagina + 1, size: 20 });
      const estado = { pagina: res.pagina, temMais: res.temMais, totalItens: res.totalItens };
      paginacaoRef.current = estado;
      setPaginacao(estado);
      setRegistros((prev) => [...prev, ...res.itens]);
    } catch (e) {
      Alert.alert(t('frequencia.erroCarregarMais'), e.message);
    } finally {
      carregandoMaisRef.current = false;
      setCarregandoMais(false);
    }
  }, [alunoSelecionado, t]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={registros}
        keyExtractor={(item, idx) => `${item.attendanceId}-${item.date || idx}`}
        contentContainerStyle={styles.content}
        onEndReached={carregarMais}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <>
            <ScreenHeader
              eyebrow={t('frequencia.eyebrow')}
              title={t('frequencia.titulo')}
              subtitle={t('frequencia.subtitulo')}
            />
            {filhos && filhos.length > 1 ? (
              <View style={styles.chips}>
                {filhos.map((f) => {
                  const ativo = f.studentId === alunoSelecionado;
                  return (
                    <TouchableOpacity
                      key={f.studentId}
                      style={[styles.chip, ativo && styles.chipAtivo]}
                      onPress={() => setAlunoSelecionado(f.studentId)}
                    >
                      <Text style={[styles.chipTexto, ativo && styles.chipTextoAtivo]}>
                        {f.studentName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </>
        }
        ListFooterComponent={
          <RodapePaginacao
            carregando={carregandoMais}
            temMais={paginacao.temMais}
            carregados={registros.length}
            total={paginacao.totalItens}
            onCarregarMais={carregarMais}
          />
        }
        ListEmptyComponent={
          !filhos ? (
            <EstadoCarregamento erro={erro} onTentarNovamente={carregarFilhos} />
          ) : (
            <Card style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={38} color={colors.border} />
              <Text style={styles.emptyTitle}>{t('frequencia.vazioTitulo')}</Text>
              <Text style={styles.emptyText}>{t('frequencia.vazioTexto')}</Text>
            </Card>
          )
        }
        renderItem={({ item }) => {
          const statusPt = statusPresencaDaApi(item.presence);
          const info = infoPresenca(statusPt);
          const dataObj = item.date ? new Date(item.date) : null;
          const dataTexto = dataObj ? dataObj.toLocaleDateString('pt-BR') : '—';
          const horaTexto = dataObj
            ? dataObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
            : '';

          return (
            <Card style={styles.card}>
              <View style={styles.rowTop}>
                <Text style={styles.rotaNome} numberOfLines={1}>
                  {item.routeName || t('frequencia.itinerarioPadrao')}
                </Text>
                <View style={[styles.badge, { backgroundColor: info.fundo }]}>
                  <Text style={[styles.badgeText, { color: info.cor }]}>{info.rotulo}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {TIPO_VIAGEM_LABELS[item.routeType] ?? item.routeType ?? ''} • {dataTexto}
                {horaTexto ? ` ${t('frequencia.asHora', { hora: horaTexto })}` : ''}
              </Text>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTexto: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextoAtivo: { color: colors.white },
  card: { gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rotaNome: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 12, color: colors.textMuted },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
});
