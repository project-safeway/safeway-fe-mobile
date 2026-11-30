import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, ScrollView, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../components/Card';
import { colors } from '../../constants/colors';
import { useCarregar } from '../../hooks/useCarregar';
import { listarMensalidades } from '../../services/financeiro';
import { listarLembretes } from '../../services/lembretes';
import { buscarUsuario, carregarFotoUsuario, descartarFotoTemporaria } from '../../services/usuario';
import { resumirAlertasFinanceiros } from '../../utils/financeiro';
import { resumirLembretesUrgentes } from '../../utils/lembretes';
import { formatCurrency } from '../../utils/formatters';

const modules = [
  {
    key: 'alunos',
    title: 'Alunos',
    description: 'Cadastro e gestão de alunos',
    icon: 'school-outline',
    href: '/(app)/alunos',
  },
  {
    key: 'itinerarios',
    title: 'Itinerário',
    description: 'Configure itinerários e horários',
    icon: 'map-outline',
    href: '/(app)/itinerarios',
  },
  {
    key: 'assistente',
    title: 'Assistente IA',
    description: 'Comandos por voz para chamada e financeiro',
    icon: 'mic-outline',
    href: '/(app)/assistente',
  },
  {
    key: 'financeiro',
    title: 'Financeiro',
    description: 'Controle financeiro e pagamentos',
    icon: 'cash-outline',
    href: '/(app)/financeiro',
  },
];

export default function HomeScreen() {
  const { dados: usuario } = useCarregar(buscarUsuario);
  const [fotoUri, setFotoUri] = useState(null);
  const [alertasFinanceiros, setAlertasFinanceiros] = useState(null);
  const [alertasVeiculo, setAlertasVeiculo] = useState(null);
  const primeiroNome = usuario?.name?.split(' ')[0];

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      listarMensalidades({ status: ['PENDENTE', 'ATRASADO'] })
        .then((lista) => {
          if (ativo) setAlertasFinanceiros(resumirAlertasFinanceiros(lista));
        })
        .catch((erro) => {
          console.warn('[home] alertas financeiros indisponíveis:', erro.message);
        });
      listarLembretes()
        .then((lista) => {
          if (ativo) setAlertasVeiculo(resumirLembretesUrgentes(lista));
        })
        .catch((erro) => {
          console.warn('[home] lembretes do veículo indisponíveis:', erro.message);
        });
      return () => {
        ativo = false;
      };
    }, [])
  );

  const abrirMensalidadesFiltradas = (filtro) => {
    router.push({
      pathname: '/(app)/financeiro/mensalidades',
      params: { ...filtro, ts: String(Date.now()) },
    });
  };

  useEffect(() => {
    let ativo = true;
    let arquivo = null;
    setFotoUri(null);
    if (usuario?.hasProfilePhoto) {
      carregarFotoUsuario().then((foto) => {
        if (!ativo) {
          descartarFotoTemporaria(foto);
          return;
        }
        arquivo = foto;
        setFotoUri(foto.uri);
      }).catch((erro) => {
        if (ativo) Alert.alert('Não foi possível carregar a foto', erro.message);
      });
    }
    return () => {
      ativo = false;
      descartarFotoTemporaria(arquivo);
    };
  }, [usuario]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>SafeWay</Text>
            <Text style={styles.greeting}>{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá!'}</Text>
            <Text style={styles.subtitle}>Sistema de Transporte Escolar</Text>
          </View>
          <TouchableOpacity
            style={styles.avatarBtn}
            onPress={() => router.push('/(app)/perfil')}
            accessibilityLabel="Abrir perfil"
          >
            <View style={styles.avatar}>
              {fotoUri ? (
                <Image
                  source={{ uri: fotoUri }}
                  style={styles.avatarImg}
                  onError={(evento) => {
                    console.warn('[home] Falha ao carregar foto:', evento.nativeEvent.error);
                    setFotoUri(null);
                    Alert.alert('Não foi possível carregar a foto', 'Abra o perfil para tentar novamente.');
                  }}
                />
              ) : (
                <Ionicons name="person" size={22} color={colors.white} />
              )}
            </View>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() =>
            router.push({ pathname: '/(app)/assistente', params: { briefing: String(Date.now()) } })
          }
          accessibilityRole="button"
          accessibilityLabel="Ouvir briefing matinal por voz"
        >
          <Card style={styles.briefingCard}>
            <View style={styles.briefingIcon}>
              <Ionicons name="sunny" size={22} color={colors.white} />
            </View>
            <View style={styles.cardText}>
              <Text style={styles.briefingTitle}>Briefing do dia por voz</Text>
              <Text style={styles.briefingDesc}>
                Ouça rota, mensalidades de hoje e menor preço de combustível
              </Text>
            </View>
            <Ionicons name="volume-high-outline" size={20} color={colors.primaryDark} />
          </Card>
        </TouchableOpacity>

        {alertasFinanceiros?.totalAlertas > 0 ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => abrirMensalidadesFiltradas(alertasFinanceiros.filtroPadrao)}
            accessibilityRole="button"
            accessibilityLabel={`Alertas financeiros: ${alertasFinanceiros.resumo}`}
          >
            <Card
              style={[
                styles.alertaCard,
                alertasFinanceiros.emAtraso > 0 ? styles.alertaCardErro : styles.alertaCardAviso,
              ]}
            >
              <View style={styles.alertaTopo}>
                <View
                  style={[
                    styles.alertaIcone,
                    alertasFinanceiros.emAtraso > 0 ? styles.alertaIconeErro : styles.alertaIconeAviso,
                  ]}
                >
                  <Ionicons
                    name={alertasFinanceiros.emAtraso > 0 ? 'alert-circle' : 'time'}
                    size={20}
                    color={alertasFinanceiros.emAtraso > 0 ? colors.error : colors.warningText}
                  />
                </View>
                <View style={styles.alertaTextoWrap}>
                  <Text style={styles.alertaTitulo}>Alertas financeiros</Text>
                  <Text style={styles.alertaResumo}>{alertasFinanceiros.resumo}</Text>
                  <Text style={styles.alertaValor}>
                    Total em aberto: {formatCurrency(alertasFinanceiros.valorTotal)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </View>

              {alertasFinanceiros.vencemHoje > 0 && alertasFinanceiros.emAtraso > 0 ? (
                <View style={styles.alertaAcoes}>
                  <TouchableOpacity
                    style={[styles.alertaChip, styles.alertaChipAviso]}
                    onPress={() => abrirMensalidadesFiltradas({ status: 'PENDENTE', periodo: 'hoje' })}
                  >
                    <Text style={styles.alertaChipAvisoTexto}>
                      Vencem hoje ({alertasFinanceiros.vencemHoje})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.alertaChip, styles.alertaChipErro]}
                    onPress={() => abrirMensalidadesFiltradas({ status: 'ATRASADO', periodo: 'todos' })}
                  >
                    <Text style={styles.alertaChipErroTexto}>
                      Em atraso ({alertasFinanceiros.emAtraso})
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </Card>
          </TouchableOpacity>
        ) : null}

        {alertasVeiculo?.totalUrgentes > 0 ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push('/(app)/perfil/lembretes')}
            accessibilityRole="button"
            accessibilityLabel={`Manutenção e documentos: ${alertasVeiculo.resumo}`}
          >
            <Card
              style={[
                styles.alertaCard,
                alertasVeiculo.vencidos > 0 ? styles.alertaCardErro : styles.alertaCardAviso,
              ]}
            >
              <View style={styles.alertaTopo}>
                <View style={[styles.alertaIcone, styles.alertaIconeAviso]}>
                  <Ionicons
                    name="build-outline"
                    size={20}
                    color={alertasVeiculo.vencidos > 0 ? colors.error : colors.warningText}
                  />
                </View>
                <View style={styles.alertaTextoWrap}>
                  <Text style={styles.alertaTitulo}>Manutenção e documentos</Text>
                  <Text style={styles.alertaResumo}>{alertasVeiculo.resumo}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </View>
            </Card>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.section}>Módulos do Sistema</Text>

        <View style={styles.grid}>
          {modules.map((item) => (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.85}
              onPress={() => router.push(item.href)}
            >
              <Card style={styles.card}>
                <View style={styles.iconBox}>
                  <Ionicons name={item.icon} size={24} color={colors.primary} />
                </View>
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardDesc}>{item.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Card>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    gap: 12,
  },
  headerText: { flex: 1 },
  eyebrow: { fontSize: 13, color: colors.primary, fontWeight: '700', marginBottom: 4 },
  greeting: { fontSize: 24, fontWeight: '700', color: colors.text, marginBottom: 4 },
  subtitle: { fontSize: 14, color: colors.textSecondary },
  avatarBtn: { padding: 2 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  briefingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  briefingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  briefingTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  briefingDesc: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  alertaCard: {
    marginBottom: 20,
    gap: 10,
  },
  alertaCardAviso: {
    backgroundColor: colors.warningBg,
    borderColor: colors.primaryBorder,
  },
  alertaCardErro: {
    backgroundColor: colors.errorBg,
    borderColor: colors.errorBg,
  },
  alertaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  alertaIcone: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertaIconeAviso: { backgroundColor: colors.white },
  alertaIconeErro: { backgroundColor: colors.white },
  alertaTextoWrap: { flex: 1 },
  alertaTitulo: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase' },
  alertaResumo: { marginTop: 2, fontSize: 15, fontWeight: '700', color: colors.text },
  alertaValor: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  alertaAcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  alertaChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.white,
  },
  alertaChipAviso: { borderWidth: 1, borderColor: colors.primaryBorder },
  alertaChipAvisoTexto: { fontSize: 12, fontWeight: '700', color: colors.warningText },
  alertaChipErro: { borderWidth: 1, borderColor: colors.error },
  alertaChipErroTexto: { fontSize: 12, fontWeight: '700', color: colors.error },
  section: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 12,
  },
  grid: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 0,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 2 },
  cardDesc: { fontSize: 13, color: colors.textMuted },
});
