import { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BackHeader } from '../../../components/BackHeader';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Checkbox } from '../../../components/Checkbox';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { colors } from '../../../constants/colors';
import { useCarregar } from '../../../hooks/useCarregar';
import { listarAlunos } from '../../../services/alunos';
import {
  aprovarConvitePendente,
  criarConviteGenerico,
  listarConvitesPendentes,
} from '../../../services/responsavel';
import { formatEndereco, formatPhone, isoToBR } from '../../../utils/formatters';
import {
  montarLinkConvite,
  montarMensagemConvite,
  montarPayloadAprovacaoConvite,
} from '../../../utils/responsavel';

async function carregarConvitesEAlunos() {
  const [pendentes, alunos] = await Promise.all([listarConvitesPendentes(), listarAlunos()]);
  return {
    pendentes: Array.isArray(pendentes) ? pendentes : [],
    alunos: Array.isArray(alunos) ? alunos : [],
  };
}

export default function ConvitesMotoristaScreen() {
  const insets = useSafeAreaInsets();
  const { dados, setDados, erro, recarregar } = useCarregar(carregarConvitesEAlunos);
  const [gerando, setGerando] = useState(false);
  const [ultimoConvite, setUltimoConvite] = useState(null);

  const [alvo, setAlvo] = useState(null);
  const [buscaAluno, setBuscaAluno] = useState('');
  const [selecionados, setSelecionados] = useState([]);
  const [preCadastroId, setPreCadastroId] = useState(null);
  const [aprovando, setAprovando] = useState(false);

  const pendentes = dados?.pendentes ?? [];
  const alunos = dados?.alunos ?? [];

  const alunosFiltrados = useMemo(() => {
    const termo = buscaAluno.trim().toLowerCase();
    const ordenados = [...alunos].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (!termo) return ordenados;
    return ordenados.filter(
      (a) =>
        (a.name || '').toLowerCase().includes(termo) ||
        (a.school?.name || '').toLowerCase().includes(termo)
    );
  }, [alunos, buscaAluno]);

  const compartilharConvite = async (convite) => {
    const mensagem = montarMensagemConvite({ token: convite.token });
    await Share.share({
      title: 'Convite SafeWay — Responsáveis',
      message: mensagem,
    });
  };

  const gerarConviteGrupo = async () => {
    setGerando(true);
    try {
      const convite = await criarConviteGenerico();
      setUltimoConvite(convite);
      await compartilharConvite(convite);
    } catch (e) {
      Alert.alert('Não foi possível gerar o convite', e.message);
    } finally {
      setGerando(false);
    }
  };

  const abrirModalAprovacao = (item) => {
    setAlvo(item);
    setBuscaAluno('');
    setSelecionados([]);
    setPreCadastroId(null);
  };

  const fecharModalAprovacao = () => {
    if (aprovando) return;
    setAlvo(null);
    setBuscaAluno('');
    setSelecionados([]);
    setPreCadastroId(null);
  };

  const alternarAluno = (studentId) => {
    setSelecionados((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const confirmarAprovacao = async () => {
    if (!alvo) return;
    const { erro: validacao, payload } = montarPayloadAprovacaoConvite({
      studentIds: selecionados,
      preRegistrationGuardianId: preCadastroId,
    });
    if (validacao) {
      Alert.alert('Selecione ao menos um aluno', validacao);
      return;
    }

    setAprovando(true);
    try {
      await aprovarConvitePendente(alvo.invitationId, payload);
      const nome = alvo.guardian?.name || 'Responsável';
      setDados((prev) =>
        prev
          ? {
              ...prev,
              pendentes: prev.pendentes.filter((p) => p.invitationId !== alvo.invitationId),
            }
          : prev
      );
      setAlvo(null);
      setSelecionados([]);
      setPreCadastroId(null);
      Alert.alert(
        'Vínculo aprovado!',
        `${nome} agora tem acesso ao acompanhamento dos alunos selecionados no app.`
      );
      recarregar();
    } catch (e) {
      Alert.alert('Não foi possível aprovar', e.message);
    } finally {
      setAprovando(false);
    }
  };

  const header = (
    <>
      <BackHeader
        title="Convites e Aprovações"
        subtitle="Compartilhe um link no grupo e aprove os responsáveis"
        onBack={() => router.back()}
      />

      <Card style={styles.genericCard}>
        <View style={styles.genericHead}>
          <View style={styles.genericIcon}>
            <Ionicons name="people-outline" size={20} color={colors.primaryDark} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.genericTitle}>Convite aberto para grupo</Text>
            <Text style={styles.genericDesc}>
              Envie um link único no WhatsApp. Os responsáveis se cadastram pelo app e aparecem abaixo para você vincular aos alunos.
            </Text>
          </View>
        </View>

        <Button
          title="Gerar e compartilhar link genérico"
          onPress={gerarConviteGrupo}
          loading={gerando}
          style={styles.genericBtn}
        />

        {ultimoConvite?.token ? (
          <View style={styles.ultimoBox}>
            <View style={styles.flex}>
              <Text style={styles.ultimoLabel}>
                Último link gerado
                {ultimoConvite.expiresAt ? ` • válido até ${isoToBR(ultimoConvite.expiresAt)}` : ''}
              </Text>
              <Text style={styles.ultimoLink} selectable numberOfLines={2}>
                {montarLinkConvite(ultimoConvite.token)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.reshareBtn}
              onPress={() => compartilharConvite(ultimoConvite)}
              accessibilityRole="button"
              accessibilityLabel="Compartilhar link novamente"
            >
              <Ionicons name="share-social-outline" size={16} color={colors.primaryDark} />
            </TouchableOpacity>
          </View>
        ) : null}
      </Card>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Aguardando aprovação ({pendentes.length})</Text>
        <TouchableOpacity onPress={recarregar} hitSlop={8}>
          <Text style={styles.refreshText}>Atualizar</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={pendentes}
        keyExtractor={(item) => String(item.invitationId)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !dados ? (
            <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
          ) : (
            <Card style={styles.emptyCard}>
              <Ionicons name="checkmark-done-circle-outline" size={38} color={colors.border} />
              <Text style={styles.emptyTitle}>Nenhuma aprovação pendente</Text>
              <Text style={styles.emptyText}>
                Quando um responsável se cadastrar usando seu link genérico, a solicitação aparecerá aqui.
              </Text>
            </Card>
          )
        }
        renderItem={({ item }) => {
          const g = item.guardian || {};
          const candidatos = item.possiblePreRegistrations || [];
          const endereco = formatEndereco(g.address);
          return (
            <Card style={styles.pendingCard}>
              <View style={styles.pendingTop}>
                <View style={styles.flex}>
                  <Text style={styles.pendingName}>{g.name || 'Responsável'}</Text>
                  {item.createdAt ? (
                    <Text style={styles.pendingDate}>Solicitado em {isoToBR(item.createdAt)}</Text>
                  ) : null}
                </View>
                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingBadgeText}>Pendente</Text>
                </View>
              </View>

              {g.email ? <Text style={styles.meta}>E-mail: {g.email}</Text> : null}
              {g.primaryPhoneNumber ? (
                <Text style={styles.meta}>Telefone: {formatPhone(g.primaryPhoneNumber)}</Text>
              ) : null}
              {endereco ? <Text style={styles.meta}>Endereço: {endereco}</Text> : null}

              {candidatos.length > 0 ? (
                <View style={styles.matchBox}>
                  <Ionicons name="sparkles-outline" size={14} color={colors.info} />
                  <Text style={styles.matchText}>
                    {candidatos.length === 1
                      ? '1 pré-cadastro compatível encontrado para unificar'
                      : `${candidatos.length} pré-cadastros compatíveis encontrados`}
                  </Text>
                </View>
              ) : null}

              <Button
                title="Revisar e aprovar vínculo"
                variant="soft"
                onPress={() => abrirModalAprovacao(item)}
                style={styles.approveBtn}
              />
            </Card>
          );
        }}
      />

      <Modal
        visible={Boolean(alvo)}
        transparent
        animationType="fade"
        onRequestClose={fecharModalAprovacao}
      >
        <Pressable style={styles.overlay} onPress={fecharModalAprovacao}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={styles.sheetTitle}>Aprovar responsável</Text>
              {alvo?.guardian ? (
                <Text style={styles.sheetSubtitle}>
                  {alvo.guardian.name}
                  {alvo.guardian.email ? ` • ${alvo.guardian.email}` : ''}
                </Text>
              ) : null}

              <ScrollView
                style={styles.sheetScroll}
                contentContainerStyle={styles.sheetScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {alvo?.possiblePreRegistrations?.length ? (
                  <View style={styles.block}>
                    <Text style={styles.blockTitle}>Unificar com pré-cadastro (opcional)</Text>
                    <TouchableOpacity
                      style={[styles.candRow, preCadastroId === null && styles.candRowActive]}
                      onPress={() => setPreCadastroId(null)}
                    >
                      <Ionicons
                        name={preCadastroId === null ? 'radio-button-on' : 'radio-button-off'}
                        size={18}
                        color={preCadastroId === null ? colors.primaryDark : colors.textMuted}
                      />
                      <Text style={styles.candTitle}>Manter como novo cadastro</Text>
                    </TouchableOpacity>
                    {alvo.possiblePreRegistrations.map((cand) => {
                      const ativo = preCadastroId === cand.guardianId;
                      return (
                        <TouchableOpacity
                          key={cand.guardianId}
                          style={[styles.candRow, ativo && styles.candRowActive]}
                          onPress={() => setPreCadastroId(cand.guardianId)}
                        >
                          <Ionicons
                            name={ativo ? 'radio-button-on' : 'radio-button-off'}
                            size={18}
                            color={ativo ? colors.primaryDark : colors.textMuted}
                          />
                          <View style={styles.flex}>
                            <Text style={styles.candTitle}>{cand.name}</Text>
                            <Text style={styles.candMeta}>
                              {[
                                cand.email,
                                cand.primaryPhoneNumber ? formatPhone(cand.primaryPhoneNumber) : null,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                <View style={styles.block}>
                  <Text style={styles.blockTitle}>
                    Vincular aos alunos * ({selecionados.length} selecionado
                    {selecionados.length === 1 ? '' : 's'})
                  </Text>
                  <View style={styles.search}>
                    <Ionicons name="search-outline" size={16} color={colors.textMuted} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Filtrar aluno ou escola..."
                      placeholderTextColor={colors.textMuted}
                      value={buscaAluno}
                      onChangeText={setBuscaAluno}
                    />
                  </View>

                  {alunosFiltrados.length === 0 ? (
                    <Text style={styles.emptyStudents}>
                      {alunos.length === 0
                        ? 'Cadastre ao menos um aluno antes de aprovar responsáveis.'
                        : 'Nenhum aluno encontrado para esse filtro.'}
                    </Text>
                  ) : (
                    alunosFiltrados.map((aluno) => {
                      const marcado = selecionados.includes(aluno.id);
                      return (
                        <TouchableOpacity
                          key={aluno.id}
                          style={[styles.studentRow, marcado && styles.studentRowActive]}
                          onPress={() => alternarAluno(aluno.id)}
                          activeOpacity={0.75}
                        >
                          <Checkbox checked={marcado} onChange={() => alternarAluno(aluno.id)} />
                          <View style={styles.flex}>
                            <Text style={styles.studentName}>{aluno.name}</Text>
                            {aluno.school?.name ? (
                              <Text style={styles.studentSchool}>{aluno.school.name}</Text>
                            ) : null}
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              </ScrollView>

              <View style={styles.sheetActions}>
                <Button
                  title="Cancelar"
                  variant="outline"
                  onPress={fecharModalAprovacao}
                  disabled={aprovando}
                  style={styles.sheetBtn}
                />
                <Button
                  title="Aprovar vínculo"
                  onPress={confirmarAprovacao}
                  loading={aprovando}
                  disabled={!selecionados.length}
                  style={styles.sheetBtn}
                />
              </View>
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
  flex: { flex: 1 },
  genericCard: { gap: 12, marginBottom: 16 },
  genericHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  genericIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genericTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  genericDesc: { marginTop: 3, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  genericBtn: { borderRadius: 12, minHeight: 46 },
  ultimoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
  },
  ultimoLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  ultimoLink: { marginTop: 2, fontSize: 12, color: colors.text },
  reshareBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  refreshText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  pendingCard: { gap: 6 },
  pendingTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  pendingName: { fontSize: 15, fontWeight: '700', color: colors.text },
  pendingDate: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  pendingBadge: {
    backgroundColor: colors.warningBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pendingBadgeText: { fontSize: 11, fontWeight: '700', color: colors.warningText },
  meta: { fontSize: 13, color: colors.textSecondary },
  matchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    backgroundColor: colors.infoBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  matchText: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.info },
  approveBtn: { marginTop: 8, borderRadius: 12, minHeight: 44 },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '86%',
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  sheetSubtitle: { marginTop: 3, marginBottom: 12, fontSize: 13, color: colors.textSecondary },
  sheetScroll: { maxHeight: 380 },
  sheetScrollContent: { gap: 14, paddingBottom: 10 },
  block: { gap: 8 },
  blockTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  candRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    backgroundColor: colors.backgroundAlt,
  },
  candRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  candTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  candMeta: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.backgroundAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 40,
  },
  searchInput: { flex: 1, fontSize: 13, color: colors.text },
  emptyStudents: { fontSize: 13, color: colors.textMuted, textAlign: 'center', paddingVertical: 12 },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    padding: 10,
    backgroundColor: colors.white,
  },
  studentRowActive: {
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  studentName: { fontSize: 14, fontWeight: '700', color: colors.text },
  studentSchool: { marginTop: 1, fontSize: 12, color: colors.textMuted },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  sheetBtn: { flex: 1, borderRadius: 14 },
});
