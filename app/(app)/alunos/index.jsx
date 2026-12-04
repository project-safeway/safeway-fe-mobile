import { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  LayoutAnimation,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BotaoAnimado } from '../../../components/Animacoes';
import { Card } from '../../../components/Card';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { colors } from '../../../constants/colors';
import { useFinanceiro } from '../../../contexts/FinanceiroContext';
import { useCarregar } from '../../../hooks/useCarregar';
import { excluirAluno, listarAlunos } from '../../../services/alunos';
import { excluirEscola, listarEscolas } from '../../../services/escolas';
import { listarConvitesPendentes } from '../../../services/responsavel';

const AVATAR_PALETTES = [
  { bg: colors.avatarBlueBg, text: colors.avatarBlueText },
  { bg: colors.avatarPeachBg, text: colors.avatarPeachText },
  { bg: colors.avatarPurpleBg, text: colors.avatarPurpleText },
  { bg: colors.avatarGreenBg, text: colors.avatarGreenText },
];

function iniciaisDoNome(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function paletaAvatar(chave) {
  const texto = String(chave || '');
  let soma = 0;
  for (let i = 0; i < texto.length; i += 1) soma += texto.charCodeAt(i);
  return AVATAR_PALETTES[soma % AVATAR_PALETTES.length];
}

async function buscarEscolasComAlunos() {
  const [escolas, alunos, pendentes] = await Promise.all([
    listarEscolas(),
    listarAlunos(),
    listarConvitesPendentes().catch(() => []),
  ]);
  return {
    grupos: escolas.map((escola) => ({
      escola,
      alunos: alunos.filter((aluno) => aluno.school?.id === escola.id),
    })),
    totalEscolas: escolas.length,
    totalAlunos: alunos.length,
    pendentesCount: Array.isArray(pendentes) ? pendentes.length : 0,
  };
}

export default function ListaAlunosScreen() {
  const { t } = useTranslation('alunos');
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState({});
  const { dados, setDados, erro, recarregar } = useCarregar(buscarEscolasComAlunos);
  const { mensalidades } = useFinanceiro();

  const statusFinanceiroPorAluno = useMemo(() => {
    const mapa = {};
    for (const m of mensalidades || []) {
      if (!m?.alunoId || m.status === 'CANCELADO') continue;
      const atual = mapa[m.alunoId];
      if (m.status === 'ATRASADO') {
        mapa[m.alunoId] = 'ATRASADO';
      } else if (m.status === 'PENDENTE' && atual !== 'ATRASADO') {
        mapa[m.alunoId] = 'PENDENTE';
      } else if (m.status === 'PAGO' && !atual) {
        mapa[m.alunoId] = 'PAGO';
      }
    }
    return mapa;
  }, [mensalidades]);

  const filtrar = (alunos) => {
    if (!busca.trim()) return alunos;
    const termo = busca.toLowerCase();
    return alunos.filter(
      (a) =>
        a.name?.toLowerCase().includes(termo) ||
        a.school?.name?.toLowerCase().includes(termo) ||
        a.professor?.toLowerCase().includes(termo)
    );
  };

  const deleteEscola = (escolaId, nome, alunos) => {
    if (alunos?.length) {
      Alert.alert(
        t('lista.escolaComAlunosTitulo'),
        t('lista.escolaComAlunosMensagem', { nome, count: alunos.length })
      );
      return;
    }
    Alert.alert(t('lista.excluirEscolaTitulo'), t('lista.excluirConfirmacao', { nome }), [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('comum:acoes.excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirEscola(escolaId);
            setDados((prev) =>
              prev
                ? {
                    ...prev,
                    totalEscolas: Math.max(0, (prev.totalEscolas ?? 1) - 1),
                    grupos: prev.grupos.filter((i) => i.escola.id !== escolaId),
                  }
                : prev
            );
          } catch (e) {
            Alert.alert(t('lista.erroExcluirTitulo'), e.message);
          }
        },
      },
    ]);
  };

  const deleteAluno = (alunoId, nome) => {
    Alert.alert(t('lista.excluirAlunoTitulo'), t('lista.excluirConfirmacao', { nome }), [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('comum:acoes.excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await excluirAluno(alunoId);
            setDados((prev) =>
              prev
                ? {
                    ...prev,
                    totalAlunos: Math.max(0, (prev.totalAlunos ?? 1) - 1),
                    grupos: prev.grupos.map((item) => ({
                      ...item,
                      alunos: item.alunos.filter((a) => a.id !== alunoId),
                    })),
                  }
                : prev
            );
          } catch (e) {
            Alert.alert(t('lista.erroExcluirTitulo'), e.message);
          }
        },
      },
    ]);
  };

  const grupos = dados?.grupos ?? [];
  const pendentesCount = dados?.pendentesCount ?? 0;
  const totalEscolas = dados?.totalEscolas ?? grupos.length;
  const totalAlunos = dados?.totalAlunos ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={grupos}
        ListEmptyComponent={
          dados ? (
            <Card style={styles.emptyCard}>
              <Ionicons name="school-outline" size={34} color={colors.primary} />
              <Text style={styles.emptyTitle}>{t('lista.vazioTitulo')}</Text>
              <Text style={styles.empty}>{t('lista.vazioDescricao')}</Text>
            </Card>
          ) : (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          )
        }
        keyExtractor={(item) => String(item.escola.id)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <ScreenHeader
              eyebrow={t('lista.eyebrow')}
              title={t('lista.titulo')}
              right={
                dados ? (
                  <View style={styles.summaryPill}>
                    <Text style={styles.summaryPillText}>
                      {t('lista.contagemEscolas', { count: totalEscolas })} •{' '}
                      {t('lista.contagemAlunos', { count: totalAlunos })}
                    </Text>
                  </View>
                ) : null
              }
            />

            <View style={styles.search}>
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder={t('lista.buscaPlaceholder')}
                placeholderTextColor={colors.textMuted}
                value={busca}
                onChangeText={setBusca}
              />
              {busca ? (
                <TouchableOpacity onPress={() => setBusca('')} hitSlop={8} accessibilityLabel={t('lista.limparBusca')}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.actions}>
              <BotaoAnimado
                style={styles.flex}
                contentStyle={styles.btnOutline}
                onPress={() => router.push('/(app)/alunos/escola-cadastrar')}
              >
                <Ionicons name="school-outline" size={16} color={colors.text} />
                <Text style={styles.btnOutlineText}>{t('lista.novaEscola')}</Text>
              </BotaoAnimado>
              <BotaoAnimado
                style={styles.flex}
                contentStyle={styles.btnPrimary}
                onPress={() => router.push('/(app)/alunos/cadastrar')}
              >
                <Ionicons name="person-add-outline" size={16} color={colors.white} />
                <Text style={styles.btnPrimaryText}>{t('lista.novoAluno')}</Text>
              </BotaoAnimado>
            </View>

            <BotaoAnimado
              contentStyle={styles.convitesBanner}
              onPress={() => router.push('/(app)/alunos/convites')}
              accessibilityRole="button"
              accessibilityLabel={t('lista.convitesA11y')}
            >
              <View style={styles.convitesIcon}>
                <Ionicons name="mail-open-outline" size={18} color={colors.primaryDark} />
              </View>
              <View style={styles.convitesInfo}>
                <Text style={styles.convitesTitle}>{t('lista.convitesTitulo')}</Text>
                <Text style={styles.convitesSub}>
                  {pendentesCount > 0
                    ? t('lista.convitesPendentes', { count: pendentesCount })
                    : t('lista.convitesSemPendentes')}
                </Text>
              </View>
              {pendentesCount > 0 ? (
                <View style={styles.convitesBadge}>
                  <Text style={styles.convitesBadgeText}>{pendentesCount}</Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color={colors.primaryDark} />
            </BotaoAnimado>
          </>
        }
        renderItem={({ item, index }) => {
          const { escola, alunos } = item;
          const filtrados = filtrar(alunos);
          const estadoExplicito = aberto[escola.id];
          const isOpen =
            estadoExplicito !== undefined
              ? estadoExplicito
              : (index === 0 && !busca.trim()) || (!!busca.trim() && filtrados.length > 0);
          const alternar = () => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setAberto((p) => ({ ...p, [escola.id]: !isOpen }));
          };

          return (
            <Card style={styles.schoolCard}>
              <View style={[styles.schoolHead, !isOpen && styles.schoolHeadClosed]}>
                <TouchableOpacity style={styles.schoolInfoRow} onPress={alternar} activeOpacity={0.75}>
                  <View style={styles.schoolIconBox}>
                    <Ionicons name="school" size={20} color={colors.primaryDark} />
                  </View>
                  <View style={styles.schoolInfo}>
                    <Text style={styles.schoolName} numberOfLines={1}>
                      {escola.name}
                    </Text>
                    <Text style={styles.schoolAddr} numberOfLines={1}>
                      {escola.address?.street || escola.address?.city || t('lista.enderecoNaoInformado')}
                    </Text>
                    <View style={styles.schoolCountPill}>
                      <Text style={styles.schoolCount}>
                        {t('lista.contagemAlunos', { count: alunos.length })}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>

                <View style={styles.schoolActions}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => router.push(`/(app)/alunos/escola-editar/${escola.id}`)}
                    accessibilityLabel={t('lista.editarEscolaA11y', { nome: escola.name })}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => deleteEscola(escola.id, escola.name, alunos)}
                    accessibilityLabel={t('lista.excluirEscolaA11y', { nome: escola.name })}
                  >
                    <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={alternar}
                    accessibilityLabel={isOpen ? t('lista.recolherAlunos') : t('lista.mostrarAlunos')}
                  >
                    <Ionicons
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {isOpen ? (
                <View style={styles.alunosWrap}>
                  {filtrados.length === 0 ? (
                    <Text style={styles.empty}>
                      {busca.trim() ? t('lista.nenhumAlunoFiltro') : t('lista.nenhumAlunoEscola')}
                    </Text>
                  ) : (
                    filtrados.map((aluno) => {
                      const paleta = paletaAvatar(aluno.id || aluno.name);
                      const statusFin = statusFinanceiroPorAluno[aluno.id];
                      const meta = [
                        aluno.grade && t('lista.serie', { serie: aluno.grade }),
                        aluno.classroom && t('lista.sala', { sala: aluno.classroom }),
                      ]
                        .filter(Boolean)
                        .join(' • ');

                      return (
                        <TouchableOpacity
                          key={aluno.id}
                          style={styles.alunoRow}
                          activeOpacity={0.8}
                          onPress={() => router.push(`/(app)/alunos/${aluno.id}`)}
                        >
                          <View style={[styles.alunoAvatar, { backgroundColor: paleta.bg }]}>
                            <Text style={[styles.alunoAvatarText, { color: paleta.text }]}>
                              {iniciaisDoNome(aluno.name)}
                            </Text>
                          </View>

                          <View style={styles.alunoInfo}>
                            <Text style={styles.alunoName} numberOfLines={1}>
                              {aluno.name}
                            </Text>
                            {meta ? (
                              <Text style={styles.alunoMeta} numberOfLines={1}>
                                {meta}
                              </Text>
                            ) : null}
                            <View style={styles.alunoBottomRow}>
                              {statusFin === 'ATRASADO' ? (
                                <View style={styles.statusChipErro}>
                                  <Text style={styles.statusChipErroText}>{t('lista.statusAtrasado')}</Text>
                                </View>
                              ) : statusFin === 'PENDENTE' ? (
                                <View style={styles.statusDotRow}>
                                  <View style={[styles.statusDot, { backgroundColor: colors.warning }]} />
                                  <Text style={[styles.statusDotText, { color: colors.warningText }]}>
                                    {t('lista.statusPendente')}
                                  </Text>
                                </View>
                              ) : statusFin === 'PAGO' ? (
                                <View style={styles.statusDotRow}>
                                  <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
                                  <Text style={[styles.statusDotText, { color: colors.successAlt }]}>
                                    {t('lista.statusEmDia')}
                                  </Text>
                                </View>
                              ) : null}
                              {aluno.professor ? (
                                <Text style={styles.alunoProf} numberOfLines={1}>
                                  {t('lista.professor', { nome: aluno.professor })}
                                </Text>
                              ) : null}
                            </View>
                          </View>

                          <View style={styles.alunoTrail}>
                            <TouchableOpacity
                              onPress={() => deleteAluno(aluno.id, aluno.name)}
                              hitSlop={8}
                              accessibilityLabel={t('lista.excluirAlunoA11y', { nome: aluno.name })}
                            >
                              <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                            </TouchableOpacity>
                            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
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
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
  summaryPill: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  btnOutline: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  btnOutlineText: { fontWeight: '700', color: colors.text, fontSize: 13 },
  btnPrimary: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  btnPrimaryText: { fontWeight: '800', color: colors.white, fontSize: 13 },
  convitesBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 16,
  },
  convitesIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convitesInfo: { flex: 1 },
  convitesTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  convitesSub: { marginTop: 1, fontSize: 12, color: colors.textSecondary },
  convitesBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convitesBadgeText: { fontSize: 11, fontWeight: '800', color: colors.white },
  schoolCard: { padding: 0, overflow: 'hidden' },
  schoolHead: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  schoolHeadClosed: { borderBottomWidth: 0 },
  schoolInfoRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, marginRight: 4 },
  schoolIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schoolInfo: { flex: 1 },
  schoolName: { fontSize: 16, fontWeight: '800', color: colors.text },
  schoolAddr: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  schoolCountPill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  schoolCount: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  schoolActions: { flexDirection: 'row', gap: 2 },
  iconBtn: { padding: 7 },
  alunosWrap: { padding: 12, gap: 8 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  empty: { textAlign: 'center', color: colors.textMuted, fontSize: 13, paddingVertical: 12 },
  alunoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
  },
  alunoAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alunoAvatarText: { fontSize: 14, fontWeight: '800' },
  alunoInfo: { flex: 1 },
  alunoName: { fontSize: 15, fontWeight: '800', color: colors.text },
  alunoMeta: { marginTop: 2, fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  alunoBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  statusDotRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusDotText: { fontSize: 11, fontWeight: '700' },
  statusChipErro: {
    backgroundColor: colors.errorBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusChipErroText: { fontSize: 10, fontWeight: '800', color: colors.error },
  alunoProf: { fontSize: 11, color: colors.textMuted },
  alunoTrail: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
