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
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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

export default function ResponsavelHojeScreen() {
  const insets = useSafeAreaInsets();
  const [filhos, setFilhos] = useState(null);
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
          subtitle="Acompanhe embarque, entrega e avise faltas antecipadas"
        />

        {!filhos ? (
          <EstadoCarregamento erro={erro} onTentarNovamente={carregar} />
        ) : filhos.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="people-outline" size={40} color={colors.border} />
            <Text style={styles.emptyTitle}>Nenhum aluno vinculado ainda</Text>
            <Text style={styles.emptyText}>
              Se você acabou de aceitar um convite, aguarde o motorista aprovar o vínculo com seu filho.
            </Text>
          </Card>
        ) : (
          filhos.map((filho) => {
            const statusInfo = infoStatusViagemHoje(filho.todayStatus);
            const faltas = faltasPorAluno[filho.studentId] || [];
            const horaAtualizacao = filho.todayUpdatedAt
              ? new Date(filho.todayUpdatedAt).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : null;

            return (
              <Card key={filho.studentId} style={styles.card}>
                <View style={styles.topo}>
                  <View style={styles.flex}>
                    <Text style={styles.alunoNome}>{filho.studentName}</Text>
                    <Text style={styles.escola}>
                      {filho.schoolName || 'Escola não informada'}
                      {filho.classroom ? ` • Sala ${filho.classroom}` : ''}
                    </Text>
                  </View>
                </View>

                <View style={[styles.statusBox, { backgroundColor: statusInfo.fundo }]}>
                  <Ionicons name={statusInfo.icone} size={24} color={statusInfo.cor} />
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

                {filho.driverName ? (
                  <View style={styles.motoristaRow}>
                    <Ionicons name="car-outline" size={16} color={colors.textSecondary} />
                    <Text style={styles.motoristaTexto} numberOfLines={2}>
                      Motorista: <Text style={styles.forte}>{filho.driverName}</Text>
                      {filho.transportModel ? ` • ${filho.transportModel}` : ''}
                      {filho.transportLicensePlate ? ` (${filho.transportLicensePlate})` : ''}
                    </Text>
                  </View>
                ) : null}

                {faltas.length > 0 ? (
                  <View style={styles.faltasBox}>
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
                  </View>
                ) : null}

                <View style={styles.acoes}>
                  <TouchableOpacity
                    style={styles.faltaBtn}
                    onPress={() => abrirModalFalta(filho)}
                    accessibilityRole="button"
                    accessibilityLabel={`Avisar falta de ${filho.studentName}`}
                  >
                    <Ionicons name="calendar-outline" size={16} color={colors.primaryDark} />
                    <Text style={styles.faltaBtnTexto}>Avisar falta</Text>
                  </TouchableOpacity>
                  {filho.driverPhone ? (
                    <TouchableOpacity
                      style={styles.whatsBtn}
                      onPress={() => falarComMotorista(filho)}
                      accessibilityRole="button"
                      accessibilityLabel={`Falar com motorista ${filho.driverName} no WhatsApp`}
                    >
                      <Ionicons name="logo-whatsapp" size={16} color={colors.white} />
                      <Text style={styles.whatsBtnTexto}>Motorista</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </Card>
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
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  flex: { flex: 1 },
  card: { gap: 12 },
  topo: { flexDirection: 'row', alignItems: 'center' },
  alunoNome: { fontSize: 18, fontWeight: '700', color: colors.text },
  escola: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 12,
  },
  statusRotulo: { fontSize: 15, fontWeight: '700' },
  statusDesc: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  etaWrap: { gap: 8 },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.infoBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  etaBadge: {
    backgroundColor: colors.info,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  etaBadgeText: { fontSize: 10, fontWeight: '700', color: colors.white, letterSpacing: 0.4 },
  etaTexto: { fontSize: 13, fontWeight: '700', color: colors.info },
  etaMeta: { marginTop: 1, fontSize: 11, color: colors.textSecondary },
  motoristaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  motoristaTexto: { flex: 1, fontSize: 12, color: colors.textSecondary },
  forte: { fontWeight: '700', color: colors.text },
  faltasBox: {
    backgroundColor: colors.backgroundAlt,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  faltasTitulo: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase' },
  faltaItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  faltaData: { fontSize: 13, fontWeight: '700', color: colors.text },
  faltaMotivo: { fontSize: 12, color: colors.textMuted },
  cancelarFalta: { fontSize: 12, fontWeight: '700', color: colors.error },
  acoes: { flexDirection: 'row', gap: 8 },
  faltaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
  },
  faltaBtnTexto: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  whatsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.whatsapp,
  },
  whatsBtnTexto: { fontSize: 13, fontWeight: '700', color: colors.white },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyText: { textAlign: 'center', fontSize: 13, color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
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
  chipDataTexto: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  sheetBtn: { flex: 1, borderRadius: 14 },
});
