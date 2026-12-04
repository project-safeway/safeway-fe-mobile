import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BotaoAnimado, EntradaSuave, PontoPulsante } from '../../components/Animacoes';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EstadoCarregamento } from '../../components/EstadoCarregamento';
import { Input } from '../../components/Input';
import { MapaVanAoVivo } from '../../components/MapaVanAoVivo';
import { ScreenHeader } from '../../components/ScreenHeader';
import { colors } from '../../constants/colors';
import {
  avisarFaltaFilho,
  cancelarFaltaFilho,
  listarFaltasFilho,
  listarMeusFilhos,
} from '../../services/responsavel';
import { hojeISO } from '../../utils/financeiro';
import { brToISO, isoToBR, maskDate } from '../../utils/formatters';
import { montarLinkWhatsApp } from '../../utils/mensagens';
import { formatarEtaVan, infoStatusViagemHoje } from '../../utils/responsavel';

function amanhaISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function iniciais(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function StepperViagem({ status, horaAtualizacao }) {
  if (status === 'ABSENT') return null;

  const etapaAtual = status === 'DELIVERED' ? 3 : status === 'PRESENT' ? 2 : 1;
  const etapas = [
    { id: 1, label: 'Em casa', sub: etapaAtual > 1 && horaAtualizacao ? horaAtualizacao : 'Aguardando' },
    { id: 2, label: 'Na van', sub: etapaAtual === 2 ? 'Em trajeto' : etapaAtual > 2 ? 'Concluído' : 'Próximo' },
    { id: 3, label: 'Na escola', sub: etapaAtual === 3 ? 'Entregue' : 'Destino' },
  ];

  return (
    <View style={styles.stepperWrap}>
      {etapas.map((etapa, idx) => {
        const concluida = etapaAtual > etapa.id || (etapaAtual === 3 && etapa.id === 3);
        const ativa = etapaAtual === etapa.id && !concluida;
        return (
          <View key={etapa.id} style={styles.stepItem}>
            <View style={styles.stepTopRow}>
              {idx > 0 ? (
                <View
                  style={[
                    styles.stepLine,
                    etapaAtual >= etapa.id ? styles.stepLineAtiva : styles.stepLineInativa,
                  ]}
                />
              ) : (
                <View style={styles.stepLineGhost} />
              )}
              <View
                style={[
                  styles.stepCircle,
                  concluida && styles.stepCircleConcluida,
                  ativa && styles.stepCircleAtiva,
                ]}
              >
                {concluida ? (
                  <Ionicons name="checkmark" size={14} color={colors.white} />
                ) : ativa ? (
                  <Ionicons name={etapa.id === 2 ? 'bus' : 'time'} size={14} color={colors.white} />
                ) : (
                  <View style={styles.stepDotInativo} />
                )}
              </View>
              {idx < etapas.length - 1 ? (
                <View
                  style={[
                    styles.stepLine,
                    etapaAtual > etapa.id ? styles.stepLineAtiva : styles.stepLineInativa,
                  ]}
                />
              ) : (
                <View style={styles.stepLineGhost} />
              )}
            </View>
            <Text style={[styles.stepLabel, (ativa || concluida) && styles.stepLabelForte]}>
              {etapa.label}
            </Text>
            <Text style={styles.stepSub}>{etapa.sub}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function ResponsavelHojeScreen() {
  const insets = useSafeAreaInsets();
  const [filhos, setFilhos] = useState(null);
  const [filhoSelecionadoId, setFilhoSelecionadoId] = useState(null);
  const [faltasPorAluno, setFaltasPorAluno] = useState({});
  const [erro, setErro] = useState(null);
  const [atualizando, setAtualizando] = useState(false);

  const [alvoFalta, setAlvoFalta] = useState(null);
  const [dataFalta, setDataFalta] = useState(isoToBR(hojeISO()));
  const [motivoFalta, setMotivoFalta] = useState('');
  const [erroFalta, setErroFalta] = useState(null);
  const [enviandoFalta, setEnviandoFalta] = useState(false);

  const carregar = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setErro(null);
    try {
      const lista = await listarMeusFilhos();
      const normalizada = Array.isArray(lista) ? lista : [];
      setFilhos(normalizada);
      setFilhoSelecionadoId((atual) =>
        atual && normalizada.some((f) => f.studentId === atual) ? atual : null
      );
      const listasFaltas = await Promise.all(
        normalizada.map((f) => listarFaltasFilho(f.studentId).catch(() => []))
      );
      setFaltasPorAluno(
        Object.fromEntries(normalizada.map((f, i) => [f.studentId, listasFaltas[i]]))
      );
    } catch (e) {
      setErro(e);
    } finally {
      setAtualizando(false);
    }
  }, []);

  const [focado, setFocado] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocado(true);
      carregar();
      return () => setFocado(false);
    }, [carregar])
  );

  const temRotaAtiva = Boolean(
    (filhos || []).some(
      (f) => f.todayAttendanceStatus === 'IN_PROGRESS' || Boolean(f.vanUpdatedAt)
    )
  );

  useEffect(() => {
    if (!focado || !temRotaAtiva) return undefined;
    const timer = setInterval(() => {
      carregar({ silencioso: true });
    }, 15000);
    return () => clearInterval(timer);
  }, [focado, temRotaAtiva, carregar]);

  const abrirModalFalta = (filho) => {
    setAlvoFalta(filho);
    setDataFalta(isoToBR(hojeISO()));
    setMotivoFalta('');
    setErroFalta(null);
  };

  const confirmarFalta = async () => {
    if (!alvoFalta) return;
    const dataIso = brToISO(dataFalta);
    if (!dataIso) {
      setErroFalta('Informe uma data válida (DD/MM/AAAA).');
      return;
    }
    if (dataIso < hojeISO()) {
      setErroFalta('A data da falta não pode ser no passado.');
      return;
    }
    setErroFalta(null);
    setEnviandoFalta(true);
    try {
      await avisarFaltaFilho(alvoFalta.studentId, {
        absenceDate: dataIso,
        reason: motivoFalta.trim() || null,
      });
      setAlvoFalta(null);
      await carregar({ silencioso: true });
      Alert.alert(
        'Falta informada',
        `O motorista já foi avisado que ${alvoFalta.studentName} não irá em ${isoToBR(dataIso)}.`
      );
    } catch (e) {
      Alert.alert('Não foi possível registrar a falta', e.message);
    } finally {
      setEnviandoFalta(false);
    }
  };

  const confirmarCancelamentoFalta = (studentId, absence) => {
    Alert.alert(
      'Cancelar aviso de falta',
      `Deseja cancelar o aviso de falta do dia ${isoToBR(absence.absenceDate)}?`,
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Sim, cancelar',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelarFaltaFilho(studentId, absence.id);
              await carregar({ silencioso: true });
            } catch (e) {
              Alert.alert('Não foi possível cancelar', e.message);
            }
          },
        },
      ]
    );
  };

  const falarComMotorista = async (filho) => {
    const link = montarLinkWhatsApp(
      filho.driverPhone,
      `Olá, ${filho.driverName || 'motorista'}! Sou responsável por ${filho.studentName}.`
    );
    if (!link) {
      Alert.alert('Telefone indisponível', 'O telefone do motorista não está disponível no momento.');
      return;
    }
    try {
      await Linking.openURL(link);
    } catch {
      Alert.alert('WhatsApp indisponível', 'Não foi possível abrir o WhatsApp neste aparelho.');
    }
  };

  const filhosExibidos =
    filhos && filhoSelecionadoId
      ? filhos.filter((f) => f.studentId === filhoSelecionadoId)
      : filhos || [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={() => {
              setAtualizando(true);
              carregar({ silencioso: true });
            }}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          eyebrow="Portal do Responsável"
          title="Viagem de Hoje"
          subtitle="Acompanhe embarque, van ao vivo e avise faltas"
        />

        {filhos && filhos.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switcherRow}
          >
            <TouchableOpacity
              style={[styles.switcherChip, !filhoSelecionadoId && styles.switcherChipAtivo]}
              onPress={() => setFilhoSelecionadoId(null)}
            >
              <Text style={[styles.switcherText, !filhoSelecionadoId && styles.switcherTextAtivo]}>
                Todos ({filhos.length})
              </Text>
            </TouchableOpacity>
            {filhos.map((f) => {
              const ativo = filhoSelecionadoId === f.studentId;
              return (
                <TouchableOpacity
                  key={f.studentId}
                  style={[styles.switcherChip, ativo && styles.switcherChipAtivo]}
                  onPress={() => setFilhoSelecionadoId(f.studentId)}
                >
                  <Text style={[styles.switcherText, ativo && styles.switcherTextAtivo]}>
                    {String(f.studentName || '').split(' ')[0]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {!filhos ? (
          <EstadoCarregamento erro={erro} onTentarNovamente={carregar} />
        ) : filhos.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="people-outline" size={40} color={colors.primary} />
            <Text style={styles.emptyTitle}>Nenhum aluno vinculado ainda</Text>
            <Text style={styles.emptyText}>
              Se você acabou de aceitar um convite, aguarde o motorista aprovar o vínculo com seu filho.
            </Text>
          </Card>
        ) : (
          filhosExibidos.map((filho) => {
            const statusInfo = infoStatusViagemHoje(filho.todayStatus);
            const faltas = faltasPorAluno[filho.studentId] || [];
            const horaAtualizacao = filho.todayUpdatedAt
              ? new Date(filho.todayUpdatedAt).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : null;

            return (
              <EntradaSuave key={filho.studentId} delay={0} style={styles.filhoBloco}>
                <Card style={styles.heroCard}>
                  <View style={styles.topo}>
                    <View style={styles.alunoAvatar}>
                      <Text style={styles.alunoAvatarText}>{iniciais(filho.studentName)}</Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.alunoNome} numberOfLines={1}>
                        {filho.studentName}
                      </Text>
                      <Text style={styles.escola} numberOfLines={1}>
                        {filho.schoolName || 'Escola não informada'}
                        {filho.classroom ? ` • Sala ${filho.classroom}` : ''}
                      </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: statusInfo.fundo }]}>
                      <Text style={[styles.statusPillText, { color: statusInfo.cor }]}>
                        {filho.todayStatus === 'PRESENT'
                          ? 'NA VAN'
                          : filho.todayStatus === 'DELIVERED'
                            ? 'ENTREGUE'
                            : filho.todayStatus === 'ABSENT'
                              ? 'AUSENTE'
                              : 'AGUARDANDO'}
                      </Text>
                    </View>
                  </View>

                  <StepperViagem status={filho.todayStatus} horaAtualizacao={horaAtualizacao} />

                  <View style={[styles.statusBox, { backgroundColor: statusInfo.fundo }]}>
                    <Ionicons name={statusInfo.icone} size={22} color={statusInfo.cor} />
                    <View style={styles.flex}>
                      <Text style={[styles.statusRotulo, { color: statusInfo.cor }]}>
                        {statusInfo.rotulo}
                      </Text>
                      <Text style={styles.statusDesc}>
                        {filho.todayRouteName ? `${filho.todayRouteName} • ` : ''}
                        {horaAtualizacao ? `Atualizado às ${horaAtualizacao}` : statusInfo.descricao}
                      </Text>
                    </View>
                  </View>

                  {filho.vanUpdatedAt &&
                  filho.todayStatus !== 'DELIVERED' &&
                  filho.todayStatus !== 'ABSENT' ? (
                    <View style={styles.etaWrap}>
                      <View style={styles.etaBox}>
                        <View style={styles.etaBadge}>
                          <PontoPulsante cor={colors.white} tamanho={6} />
                          <Text style={styles.etaBadgeText}>AO VIVO</Text>
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.etaTexto}>{formatarEtaVan(filho)}</Text>
                          <Text style={styles.etaMeta}>
                            Sinal da van às{' '}
                            {new Date(filho.vanUpdatedAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </Text>
                        </View>
                      </View>
                      {Number.isFinite(Number(filho.vanLatitude)) &&
                      Number.isFinite(Number(filho.vanLongitude)) ? (
                        <MapaVanAoVivo
                          latitude={Number(filho.vanLatitude)}
                          longitude={Number(filho.vanLongitude)}
                          titulo={`Van de ${filho.studentName}`}
                          subtitulo={formatarEtaVan(filho)}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </Card>

                {filho.driverName ? (
                  <Card style={styles.driverCard}>
                    <View style={styles.driverAvatarWrap}>
                      <View style={styles.driverAvatar}>
                        <Ionicons name="person" size={20} color={colors.white} />
                      </View>
                      <View style={styles.verifiedBadge}>
                        <Ionicons name="checkmark" size={10} color={colors.white} />
                      </View>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.driverNome} numberOfLines={1}>
                        {filho.driverName}
                      </Text>
                      <Text style={styles.driverMeta} numberOfLines={1}>
                        Motorista{filho.transportModel ? ` • ${filho.transportModel}` : ''}
                      </Text>
                      {filho.transportLicensePlate ? (
                        <View style={styles.placaTag}>
                          <Text style={styles.placaTagText}>{filho.transportLicensePlate}</Text>
                        </View>
                      ) : null}
                    </View>
                    {filho.driverPhone ? (
                      <BotaoAnimado
                        contentStyle={styles.whatsBtn}
                        onPress={() => falarComMotorista(filho)}
                        accessibilityRole="button"
                        accessibilityLabel={`Falar com motorista ${filho.driverName} no WhatsApp`}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color={colors.white} />
                        <Text style={styles.whatsBtnTexto}>Conversar</Text>
                      </BotaoAnimado>
                    ) : null}
                  </Card>
                ) : null}

                <View style={styles.quickRow}>
                  <BotaoAnimado
                    style={styles.flex}
                    contentStyle={styles.quickCardPrimary}
                    onPress={() => abrirModalFalta(filho)}
                    accessibilityRole="button"
                    accessibilityLabel={`Avisar falta de ${filho.studentName}`}
                  >
                    <View style={styles.quickIconWhite}>
                      <Ionicons name="calendar-outline" size={18} color={colors.primaryDark} />
                    </View>
                    <Text style={styles.quickTitle}>Avisar Falta</Text>
                    <Text style={styles.quickSub}>Ausência antecipada</Text>
                  </BotaoAnimado>

                  <BotaoAnimado
                    style={styles.flex}
                    contentStyle={styles.quickCardWhite}
                    onPress={() => router.push('/(responsavel)/mensalidades')}
                    accessibilityRole="button"
                    accessibilityLabel="Ver mensalidades e Pix"
                  >
                    <View style={styles.quickIconSoft}>
                      <Ionicons name="qr-code-outline" size={18} color={colors.primaryDark} />
                    </View>
                    <Text style={styles.quickTitle}>Mensalidades</Text>
                    <Text style={styles.quickSub}>Boletos e Pix</Text>
                  </BotaoAnimado>
                </View>

                {faltas.length > 0 ? (
                  <Card style={styles.faltasBox}>
                    <Text style={styles.faltasTitulo}>Faltas avisadas</Text>
                    {faltas.map((falta) => (
                      <View key={falta.id} style={styles.faltaItem}>
                        <View style={styles.flex}>
                          <Text style={styles.faltaData}>{isoToBR(falta.absenceDate)}</Text>
                          {falta.reason ? <Text style={styles.faltaMotivo}>{falta.reason}</Text> : null}
                        </View>
                        <TouchableOpacity
                          onPress={() => confirmarCancelamentoFalta(filho.studentId, falta)}
                          hitSlop={8}
                        >
                          <Text style={styles.cancelarFalta}>Cancelar</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </Card>
                ) : null}
              </EntradaSuave>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={Boolean(alvoFalta)}
        transparent
        animationType="fade"
        onRequestClose={() => !enviandoFalta && setAlvoFalta(null)}
      >
        <Pressable style={styles.overlay} onPress={() => !enviandoFalta && setAlvoFalta(null)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Pressable
              style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={styles.sheetTitle}>Avisar falta antecipada</Text>
              {alvoFalta ? (
                <Text style={styles.sheetSub}>
                  {alvoFalta.studentName} será marcado como ausente automaticamente na chamada do dia.
                </Text>
              ) : null}

              <View style={styles.atalhosData}>
                <TouchableOpacity
                  style={styles.chipData}
                  onPress={() => setDataFalta(isoToBR(hojeISO()))}
                >
                  <Text style={styles.chipDataTexto}>Hoje</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.chipData}
                  onPress={() => setDataFalta(isoToBR(amanhaISO()))}
                >
                  <Text style={styles.chipDataTexto}>Amanhã</Text>
                </TouchableOpacity>
              </View>

              <Input
                label="Data da falta *"
                placeholder="DD/MM/AAAA"
                value={dataFalta}
                onChangeText={(v) => {
                  setDataFalta(maskDate(v));
                  if (erroFalta) setErroFalta(null);
                }}
                keyboardType="number-pad"
                error={erroFalta}
              />
              <Input
                label="Motivo (opcional)"
                placeholder="Ex.: Consulta médica, viagem..."
                value={motivoFalta}
                onChangeText={setMotivoFalta}
                maxLength={255}
              />

              <View style={styles.sheetActions}>
                <Button
                  title="Voltar"
                  variant="outline"
                  onPress={() => setAlvoFalta(null)}
                  disabled={enviandoFalta}
                  style={styles.sheetBtn}
                />
                <Button
                  title="Confirmar falta"
                  onPress={confirmarFalta}
                  loading={enviandoFalta}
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
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  flex: { flex: 1 },
  switcherRow: { flexDirection: 'row', gap: 8, paddingBottom: 14 },
  switcherChip: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  switcherChipAtivo: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  switcherText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  switcherTextAtivo: { color: colors.white },
  filhoBloco: { marginBottom: 18 },
  heroCard: { borderRadius: 22, gap: 14, marginBottom: 12 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  alunoAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.avatarBlueBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alunoAvatarText: { fontSize: 15, fontWeight: '800', color: colors.avatarBlueText },
  alunoNome: { fontSize: 17, fontWeight: '800', color: colors.text },
  escola: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  statusPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  statusPillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  stepItem: { flex: 1, alignItems: 'center' },
  stepTopRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  stepLine: { flex: 1, height: 2.5 },
  stepLineAtiva: { backgroundColor: colors.primary },
  stepLineInativa: { backgroundColor: colors.border },
  stepLineGhost: { flex: 1 },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleConcluida: { backgroundColor: colors.success },
  stepCircleAtiva: {
    backgroundColor: colors.primary,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  stepDotInativo: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.tabInactive },
  stepLabel: { marginTop: 6, fontSize: 12, fontWeight: '600', color: colors.textMuted },
  stepLabelForte: { fontWeight: '800', color: colors.text },
  stepSub: { marginTop: 1, fontSize: 10, color: colors.textMuted },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 12,
  },
  statusRotulo: { fontSize: 14, fontWeight: '800' },
  statusDesc: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  etaWrap: { gap: 10 },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.infoBg,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  etaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.info,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  etaBadgeText: { fontSize: 10, fontWeight: '800', color: colors.white, letterSpacing: 0.4 },
  etaTexto: { fontSize: 13, fontWeight: '800', color: colors.info },
  etaMeta: { marginTop: 1, fontSize: 11, color: colors.textSecondary },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  driverAvatarWrap: { position: 'relative' },
  driverAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.espressoCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverNome: { fontSize: 15, fontWeight: '800', color: colors.text },
  driverMeta: { marginTop: 1, fontSize: 12, color: colors.textSecondary },
  placaTag: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: colors.surfaceWarm,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  placaTagText: { fontSize: 11, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },
  whatsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.whatsapp,
  },
  whatsBtnTexto: { fontSize: 12, fontWeight: '800', color: colors.white },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  quickCardPrimary: {
    flex: 1,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  quickCardWhite: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  quickIconWhite: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickIconSoft: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  quickSub: { fontSize: 12, color: colors.textSecondary },
  faltasBox: { gap: 8 },
  faltasTitulo: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  faltaItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  faltaData: { fontSize: 13, fontWeight: '800', color: colors.text },
  faltaMotivo: { fontSize: 12, color: colors.textMuted },
  cancelarFalta: { fontSize: 12, fontWeight: '800', color: colors.error },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  emptyText: { textAlign: 'center', fontSize: 13, color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  sheetSub: { marginTop: 4, marginBottom: 12, fontSize: 13, color: colors.textSecondary },
  atalhosData: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chipData: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipDataTexto: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  sheetBtn: { flex: 1, borderRadius: 14 },
});
