import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { Input } from '../../../components/Input';
import { Select } from '../../../components/Select';
import { colors } from '../../../constants/colors';
import {
  atualizarLembrete,
  concluirLembrete,
  criarLembrete,
  excluirLembrete,
  listarLembretes,
} from '../../../services/lembretes';
import { localeAtual } from '../../../i18n/traduzir';
import { isoToBR, maskDate } from '../../../utils/formatters';
import {
  CATEGORIAS_LEMBRETE,
  OPCOES_CATEGORIA_LEMBRETE,
  classificarUrgenciaLembrete,
  montarPayloadLembrete,
  validarLembreteForm,
} from '../../../utils/lembretes';

const FORM_INICIAL = {
  category: 'OIL_CHANGE',
  title: '',
  dueDate: '',
  dueMileage: '',
  recurrenceMonths: '6',
  notes: '',
};

export default function LembretesScreen() {
  const { t, i18n } = useTranslation('perfil');
  const insets = useSafeAreaInsets();
  const [lembretes, setLembretes] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState(null);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);
  const [errosForm, setErrosForm] = useState({});
  const [salvando, setSalvando] = useState(false);

  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const lista = await listarLembretes();
      setLembretes(Array.isArray(lista) ? lista : []);
      setCarregado(true);
    } catch (e) {
      setErro(e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      recarregar();
    }, [recarregar])
  );

  const abrirNovo = () => {
    setEditandoId(null);
    setForm(FORM_INICIAL);
    setErrosForm({});
    setModalAberto(true);
  };

  const abrirEdicao = (item) => {
    setEditandoId(item.id);
    setForm({
      category: item.category || 'OTHER',
      title: item.title || '',
      dueDate: isoToBR(item.dueDate) || '',
      dueMileage: item.dueMileage !== null && item.dueMileage !== undefined ? String(item.dueMileage) : '',
      recurrenceMonths:
        item.recurrenceMonths !== null && item.recurrenceMonths !== undefined ? String(item.recurrenceMonths) : '',
      notes: item.notes || '',
    });
    setErrosForm({});
    setModalAberto(true);
  };

  const fecharModal = () => {
    if (salvando) return;
    setModalAberto(false);
  };

  const alterarCategoria = (category) => {
    const info = CATEGORIAS_LEMBRETE[category];
    setForm((prev) => ({
      ...prev,
      category,
      title: prev.title || info?.label || '',
      recurrenceMonths:
        !editandoId && info?.recorrenciaSugerida ? String(info.recorrenciaSugerida) : prev.recurrenceMonths,
    }));
  };

  const salvar = async () => {
    const erros = validarLembreteForm(form);
    setErrosForm(erros);
    if (Object.keys(erros).length) return;

    setSalvando(true);
    try {
      const payload = montarPayloadLembrete(form);
      if (editandoId) {
        await atualizarLembrete(editandoId, payload);
      } else {
        await criarLembrete(payload);
      }
      setModalAberto(false);
      await recarregar();
    } catch (e) {
      Alert.alert(t('lembretes.erroSalvar'), e.message);
    } finally {
      setSalvando(false);
    }
  };

  const marcarConcluido = (item) => {
    const msg = item.recurrenceMonths
      ? t('lembretes.concluir.comRecorrencia', { titulo: item.title, count: Number(item.recurrenceMonths) })
      : t('lembretes.concluir.semRecorrencia', { titulo: item.title });
    Alert.alert(t('lembretes.concluir.titulo'), msg, [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('lembretes.concluir.botao'),
        onPress: async () => {
          try {
            await concluirLembrete(item.id);
            await recarregar();
          } catch (e) {
            Alert.alert(t('lembretes.concluir.erro'), e.message);
          }
        },
      },
    ]);
  };

  const confirmarExclusao = (item) => {
    Alert.alert(t('lembretes.excluir.titulo'), t('lembretes.excluir.mensagem', { titulo: item.title }), [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('comum:acoes.excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirLembrete(item.id);
            await recarregar();
          } catch (e) {
            Alert.alert(t('lembretes.excluir.erro'), e.message);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={lembretes}
        extraData={i18n.language}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <BackHeader
            title={t('lembretes.tela.titulo')}
            subtitle={t('lembretes.tela.subtitulo')}
            right={
              <TouchableOpacity style={styles.novoBtn} onPress={abrirNovo}>
                <Ionicons name="add" size={18} color={colors.white} />
                <Text style={styles.novoText}>{t('lembretes.tela.novo')}</Text>
              </TouchableOpacity>
            }
          />
        }
        ListEmptyComponent={
          carregado ? (
            <Card style={styles.emptyCard}>
              <Ionicons name="build-outline" size={40} color={colors.border} />
              <Text style={styles.emptyTitle}>{t('lembretes.tela.vazioTitulo')}</Text>
              <Text style={styles.emptyText}>{t('lembretes.tela.vazioTexto')}</Text>
              <Button title={t('lembretes.tela.criarPrimeiro')} onPress={abrirNovo} style={styles.emptyBtn} />
            </Card>
          ) : (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          )
        }
        renderItem={({ item }) => {
          const cat = CATEGORIAS_LEMBRETE[item.category] ?? CATEGORIAS_LEMBRETE.OTHER;
          const urgencia = classificarUrgenciaLembrete(item);
          const badgeBg =
            urgencia.nivel === 'vencido'
              ? colors.errorBg
              : urgencia.nivel === 'proximo'
                ? colors.warningBg
                : colors.successBg;
          const badgeColor =
            urgencia.nivel === 'vencido'
              ? colors.error
              : urgencia.nivel === 'proximo'
                ? colors.warningText
                : colors.successAlt;

          return (
            <Card>
              <View style={styles.cardTop}>
                <View style={styles.catIcon}>
                  <Ionicons name={cat.icone} size={18} color={colors.primary} />
                </View>
                <View style={styles.cardTitleWrap}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardCat}>{cat.label}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                  <Text style={[styles.badgeText, { color: badgeColor }]}>{urgencia.rotulo}</Text>
                </View>
              </View>

              <View style={styles.metaList}>
                {item.dueDate ? (
                  <Text style={styles.meta}>{t('lembretes.tela.vencimento', { data: isoToBR(item.dueDate) })}</Text>
                ) : null}
                {item.dueMileage !== null && item.dueMileage !== undefined ? (
                  <Text style={styles.meta}>
                    {t('lembretes.tela.kmAlvo', { km: Number(item.dueMileage).toLocaleString(localeAtual()) })}
                  </Text>
                ) : null}
                {item.recurrenceMonths ? (
                  <Text style={styles.meta}>
                    {t('lembretes.tela.recorrencia', { count: Number(item.recurrenceMonths) })}
                  </Text>
                ) : null}
                {item.lastCompletedAt ? (
                  <Text style={styles.meta}>
                    {t('lembretes.tela.ultimaRealizacao', { data: isoToBR(item.lastCompletedAt) })}
                  </Text>
                ) : null}
                {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
              </View>

              <View style={styles.acoes}>
                <TouchableOpacity style={styles.concluirBtn} onPress={() => marcarConcluido(item)}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.white} />
                  <Text style={styles.concluirTexto}>{t('lembretes.tela.concluir')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.editarBtn} onPress={() => abrirEdicao(item)}>
                  <Ionicons name="create-outline" size={15} color={colors.text} />
                  <Text style={styles.editarTexto}>{t('comum:acoes.editar')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.excluirBtn} onPress={() => confirmarExclusao(item)}>
                  <Ionicons name="trash-outline" size={15} color={colors.error} />
                  <Text style={styles.excluirTexto}>{t('comum:acoes.excluir')}</Text>
                </TouchableOpacity>
              </View>
            </Card>
          );
        }}
      />

      <Modal visible={modalAberto} transparent animationType="fade" onRequestClose={fecharModal}>
        <Pressable style={styles.overlay} onPress={fecharModal}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.sheetTitle}>
                  {editandoId ? t('lembretes.form.tituloEditar') : t('lembretes.form.tituloNovo')}
                </Text>

                <Select
                  label={t('lembretes.form.categoria')}
                  value={form.category}
                  options={OPCOES_CATEGORIA_LEMBRETE}
                  onChange={alterarCategoria}
                  error={errosForm.category}
                />
                <Input
                  label={t('lembretes.form.titulo')}
                  placeholder={t('lembretes.form.tituloPlaceholder')}
                  value={form.title}
                  onChangeText={(v) => setForm((p) => ({ ...p, title: v }))}
                  maxLength={120}
                  error={errosForm.title}
                />
                <View style={styles.row}>
                  <View style={styles.col}>
                    <Input
                      label={t('lembretes.form.vencimento')}
                      placeholder={t('lembretes.form.vencimentoPlaceholder')}
                      value={form.dueDate}
                      onChangeText={(v) => setForm((p) => ({ ...p, dueDate: maskDate(v) }))}
                      keyboardType="number-pad"
                      error={errosForm.dueDate}
                    />
                  </View>
                  <View style={styles.col}>
                    <Input
                      label={t('lembretes.form.km')}
                      placeholder={t('lembretes.form.kmPlaceholder')}
                      value={form.dueMileage}
                      onChangeText={(v) => setForm((p) => ({ ...p, dueMileage: v.replace(/\D/g, '') }))}
                      keyboardType="number-pad"
                      error={errosForm.dueMileage}
                    />
                  </View>
                </View>
                <Input
                  label={t('lembretes.form.recorrencia')}
                  placeholder={t('lembretes.form.recorrenciaPlaceholder')}
                  value={form.recurrenceMonths}
                  onChangeText={(v) => setForm((p) => ({ ...p, recurrenceMonths: v.replace(/\D/g, '').slice(0, 2) }))}
                  keyboardType="number-pad"
                  error={errosForm.recurrenceMonths}
                />
                <Input
                  label={t('lembretes.form.observacoes')}
                  placeholder={t('lembretes.form.observacoesPlaceholder')}
                  value={form.notes}
                  onChangeText={(v) => setForm((p) => ({ ...p, notes: v }))}
                  maxLength={400}
                />

                <View style={styles.sheetActions}>
                  <Button
                    title={t('comum:acoes.cancelar')}
                    variant="outline"
                    onPress={fecharModal}
                    disabled={salvando}
                    style={styles.sheetBtn}
                  />
                  <Button title={t('comum:acoes.salvar')} onPress={salvar} loading={salvando} style={styles.sheetBtn} />
                </View>
              </ScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  novoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 20,
    paddingHorizontal: 14,
    height: 40,
  },
  novoText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleWrap: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardCat: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  metaList: { marginTop: 10, gap: 2 },
  meta: { fontSize: 12, color: colors.textMuted },
  notes: { marginTop: 4, fontSize: 12, color: colors.textSecondary, fontStyle: 'italic' },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  concluirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.success,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  concluirTexto: { color: colors.white, fontSize: 12, fontWeight: '700' },
  editarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  editarTexto: { color: colors.text, fontSize: 12, fontWeight: '700' },
  excluirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.errorBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  excluirTexto: { color: colors.error, fontSize: 12, fontWeight: '700' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontWeight: '700', color: colors.text, fontSize: 16 },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13 },
  emptyBtn: { marginTop: 8, borderRadius: 14, alignSelf: 'stretch' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  sheetBtn: { flex: 1, borderRadius: 14 },
});
