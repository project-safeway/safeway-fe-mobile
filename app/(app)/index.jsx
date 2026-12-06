import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BotaoAnimado, EntradaSuave, OndasVoz, PontoPulsante } from '../../components/Animacoes';
import { Card } from '../../components/Card';
import { colors } from '../../constants/colors';
import { contarPresencas, useChamada } from '../../contexts/ChamadaContext';
import { useCarregar } from '../../hooks/useCarregar';
import { localeAtual } from '../../i18n/traduzir';
import { listarAlunos } from '../../services/alunos';
import { listarMensalidades } from '../../services/financeiro';
import { listarItinerarios } from '../../services/itinerarios';
import { listarLembretes } from '../../services/lembretes';
import { listarConvitesPendentes } from '../../services/responsavel';
import { buscarUsuario, carregarFotoUsuario, descartarFotoTemporaria } from '../../services/usuario';
import { TIPO_VIAGEM_LABELS } from '../../utils/constants';
import { resumirAlertasFinanceiros } from '../../utils/financeiro';
import { formatCurrency, horaCurta } from '../../utils/formatters';
import { resumirLembretesUrgentes } from '../../utils/lembretes';

function dataHojeFormatada() {
  const texto = new Date().toLocaleDateString(localeAtual(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function selecionarProximaRota(itinerarios = []) {
  const ativos = (itinerarios || []).filter((i) => i && i.active !== false);
  if (!ativos.length) return null;
  const agora = new Date();
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  const paraMinutos = (hora) => {
    const [h, m] = String(hora || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 24 * 60 + 1;
    return h * 60 + m;
  };

  const ordenados = [...ativos].sort((a, b) => paraMinutos(a.startTime) - paraMinutos(b.startTime));
  return ordenados.find((r) => paraMinutos(r.endTime || r.startTime) >= minutosAgora) || ordenados[0];
}

export default function HomeScreen() {
  const { t, i18n } = useTranslation('inicio');
  const insets = useSafeAreaInsets();
  const { dados: usuario } = useCarregar(buscarUsuario);
  const { chamada } = useChamada();
  const [fotoUri, setFotoUri] = useState(null);
  const [alertasFinanceiros, setAlertasFinanceiros] = useState(null);
  const [alertasVeiculo, setAlertasVeiculo] = useState(null);
  const [itinerarios, setItinerarios] = useState([]);
  const [totalAlunos, setTotalAlunos] = useState(null);
  const [convitesPendentes, setConvitesPendentes] = useState(0);
  const [notificacoesVisiveis, setNotificacoesVisiveis] = useState(false);

  const primeiroNome = usuario?.name?.split(' ')[0];
  const contagemAtiva = useMemo(
    () => (chamada ? contarPresencas(chamada.presencas) : null),
    [chamada]
  );
  const proximaRota = useMemo(() => selecionarProximaRota(itinerarios), [itinerarios]);
  const dataHoje = useMemo(() => dataHojeFormatada(), [i18n.language]);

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

      listarItinerarios()
        .then((lista) => {
          if (ativo) setItinerarios(Array.isArray(lista) ? lista : []);
        })
        .catch((erro) => {
          console.warn('[home] itinerários indisponíveis:', erro.message);
        });

      listarAlunos()
        .then((lista) => {
          if (ativo) setTotalAlunos(Array.isArray(lista) ? lista.length : 0);
        })
        .catch((erro) => {
          console.warn('[home] alunos indisponíveis:', erro.message);
        });

      listarConvitesPendentes()
        .then((lista) => {
          if (ativo) setConvitesPendentes(Array.isArray(lista) ? lista.length : 0);
        })
        .catch(() => {});

      return () => {
        ativo = false;
      };
    }, [])
  );

  const abrirMensalidadesFiltradas = (filtro) => {
    router.push({
      pathname: '/(app)/financeiro/mensalidades',
      params: { ...filtro, ts: String(Date.now()) },
    }, { withAnchor: true });
  };

  useEffect(() => {
    let ativo = true;
    let arquivo = null;
    setFotoUri(null);
    if (usuario?.hasProfilePhoto) {
      carregarFotoUsuario()
        .then((foto) => {
          if (!ativo) {
            descartarFotoTemporaria(foto);
            return;
          }
          arquivo = foto;
          setFotoUri(foto.uri);
        })
        .catch((erro) => {
          if (ativo) Alert.alert(t('foto.erroTitulo'), erro.message);
        });
    }
    return () => {
      ativo = false;
      descartarFotoTemporaria(arquivo);
    };
  }, [usuario]);

  const temNotificacao =
    (alertasFinanceiros?.totalAlertas ?? 0) > 0 ||
    (alertasVeiculo?.totalUrgentes ?? 0) > 0 ||
    convitesPendentes > 0;

  const atalhosRapidos = [
    {
      key: 'convites',
      title: t('atalhos.convites'),
      subtitle:
        convitesPendentes > 0
          ? t('atalhos.convitesPendentes', { quantidade: convitesPendentes })
          : t('atalhos.aprovarPais'),
      icon: 'mail-open-outline',
      badge: convitesPendentes > 0 ? convitesPendentes : null,
      onPress: () => router.push('/(app)/alunos/convites', { withAnchor: true }),
    },
    {
      key: 'lucratividade',
      title: t('atalhos.lucratividade'),
      subtitle: t('atalhos.margemPorRota'),
      icon: 'analytics-outline',
      onPress: () => router.push('/(app)/financeiro/lucratividade', { withAnchor: true }),
    },
    {
      key: 'postos',
      title: t('atalhos.assistente'),
      subtitle: t('atalhos.vozEPostos'),
      icon: 'sparkles-outline',
      onPress: () => router.push('/(app)/assistente'),
    },
    {
      key: 'lembretes',
      title: t('atalhos.lembretes'),
      subtitle:
        alertasVeiculo?.totalUrgentes > 0
          ? t('atalhos.lembretesUrgentes', { quantidade: alertasVeiculo.totalUrgentes })
          : t('atalhos.veiculoECnh'),
      icon: 'build-outline',
      badge: alertasVeiculo?.totalUrgentes > 0 ? alertasVeiculo.totalUrgentes : null,
      onPress: () => router.push('/(app)/perfil/lembretes', { withAnchor: true }),
    },
    {
      key: 'dashboardIa',
      title: t('atalhos.dashboardIa'),
      subtitle: t('atalhos.insightsDataset'),
      icon: 'bar-chart-outline',
      onPress: () => router.push('/(app)/financeiro/dashboard-ia', { withAnchor: true }),
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={styles.brandRow}>
              <Ionicons name="bus" size={13} color={colors.primary} />
              <Text style={styles.eyebrow}>SAFEWAY</Text>
            </View>
            <Text style={styles.greeting}>
              {primeiroNome ? t('cabecalho.saudacao', { nome: primeiroNome }) : t('cabecalho.saudacaoSemNome')}
            </Text>
            <Text style={styles.subtitle}>{dataHoje}</Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.bellBtn}
              onPress={() => setNotificacoesVisiveis(true)}
              accessibilityRole="button"
              accessibilityLabel={t('cabecalho.notificacoesA11y')}
            >
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
              {temNotificacao ? <View style={styles.bellDot} /> : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.avatarBtn}
              onPress={() => router.push('/(app)/perfil')}
              accessibilityRole="button"
              accessibilityLabel={t('cabecalho.perfilA11y')}
            >
              <View style={styles.avatarRing}>
                <View style={styles.avatar}>
                  {fotoUri ? (
                    <Image
                      source={{ uri: fotoUri }}
                      style={styles.avatarImg}
                      onError={(evento) => {
                        console.warn('[home] Falha ao carregar foto:', evento.nativeEvent.error);
                        setFotoUri(null);
                        Alert.alert(t('foto.erroTitulo'), t('foto.erroDica'));
                      }}
                    />
                  ) : (
                    <Ionicons name="person" size={20} color={colors.white} />
                  )}
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <EntradaSuave delay={0}>
          {chamada ? (
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroPill}>
                  <PontoPulsante cor={colors.drivingSuccess} tamanho={7} />
                  <Text style={styles.heroPillText}>{t('heroi.rotaAtiva')}</Text>
                </View>
                <Text style={styles.heroTime}>
                  {contagemAtiva
                    ? t('heroi.naVan', { aBordo: contagemAtiva.aBordo, total: contagemAtiva.total })
                    : t('heroi.emAndamento')}
                </Text>
              </View>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {chamada.nomeItinerario}
              </Text>
              <View style={styles.heroMetaRow}>
                <Ionicons name="people" size={14} color={colors.primarySoft} />
                <Text style={styles.heroMetaText}>
                  {contagemAtiva
                    ? t('heroi.entreguesAusentes', {
                        entregues: contagemAtiva.entregues,
                        ausentes: contagemAtiva.ausentes,
                      })
                    : t('heroi.chamadaAberta')}
                </Text>
              </View>
              <BotaoAnimado
                contentStyle={styles.heroCta}
                onPress={() =>
                  router.push({ pathname: '/(app)/itinerarios/rota/[id]', params: { id: chamada.itinerarioId } })
                }
                accessibilityRole="button"
                accessibilityLabel={t('heroi.continuarA11y', { nome: chamada.nomeItinerario })}
              >
                <Ionicons name="navigate" size={17} color={colors.primaryDark} />
                <Text style={styles.heroCtaText}>{t('heroi.continuar')}</Text>
              </BotaoAnimado>
            </View>
          ) : proximaRota ? (
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroPill}>
                  <Text style={styles.heroPillText}>
                    {t('heroi.proximaRota', {
                      tipo: (TIPO_VIAGEM_LABELS[proximaRota.routeType] ?? t('heroi.rotaPadrao')).toUpperCase(),
                    })}
                  </Text>
                </View>
                <Text style={styles.heroTime}>
                  {horaCurta(proximaRota.startTime) || '--:--'} – {horaCurta(proximaRota.endTime) || '--:--'}
                </Text>
              </View>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {proximaRota.name}
              </Text>
              <View style={styles.heroMetaRow}>
                <Ionicons name="map" size={14} color={colors.primarySoft} />
                <Text style={styles.heroMetaText}>
                  {t('heroi.itinerarios', { count: itinerarios.length })}
                </Text>
              </View>
              <BotaoAnimado
                contentStyle={styles.heroCta}
                onPress={() => router.push(`/(app)/itinerarios/rota/${proximaRota.id}`)}
                accessibilityRole="button"
                accessibilityLabel={t('heroi.iniciarA11y', { nome: proximaRota.name })}
              >
                <Ionicons name="navigate" size={17} color={colors.primaryDark} />
                <Text style={styles.heroCtaText}>{t('heroi.iniciar')}</Text>
              </BotaoAnimado>
            </View>
          ) : (
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroPill}>
                  <Text style={styles.heroPillText}>{t('heroi.prontoParaComecar')}</Text>
                </View>
              </View>
              <Text style={styles.heroTitle}>{t('heroi.configureTitulo')}</Text>
              <Text style={styles.heroMetaText}>{t('heroi.configureDescricao')}</Text>
              <BotaoAnimado
                contentStyle={styles.heroCta}
                onPress={() => router.push('/(app)/itinerarios/cadastrar', { withAnchor: true })}
                accessibilityRole="button"
                accessibilityLabel={t('heroi.cadastrarA11y')}
              >
                <Ionicons name="add-circle" size={18} color={colors.primaryDark} />
                <Text style={styles.heroCtaText}>{t('heroi.cadastrar')}</Text>
              </BotaoAnimado>
            </View>
          )}
        </EntradaSuave>

        <EntradaSuave delay={50}>
          <BotaoAnimado
            onPress={() =>
              router.push({ pathname: '/(app)/assistente', params: { briefing: String(Date.now()) } })
            }
            accessibilityRole="button"
            accessibilityLabel={t('briefing.a11y')}
          >
            <Card style={styles.briefingCard}>
              <View style={styles.briefingIcon}>
                <Ionicons name="sunny" size={21} color={colors.white} />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.briefingTitle}>{t('briefing.titulo')}</Text>
                <Text style={styles.briefingDesc}>{t('briefing.descricao')}</Text>
              </View>
              <OndasVoz ativo suave cor={colors.primaryDark} />
            </Card>
          </BotaoAnimado>
        </EntradaSuave>

        <EntradaSuave delay={100}>
          <View style={styles.summaryRow}>
          <TouchableOpacity
            style={styles.summaryItem}
            activeOpacity={0.85}
            onPress={() => router.push('/(app)/alunos')}
          >
            <Text style={styles.summaryLabel}>{chamada ? t('resumo.naVan') : t('resumo.alunos')}</Text>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {chamada && contagemAtiva
                ? `${contagemAtiva.aBordo}/${contagemAtiva.total}`
                : totalAlunos !== null
                  ? String(totalAlunos)
                  : '—'}
            </Text>
            <Text style={[styles.summaryHint, { color: colors.successAlt }]} numberOfLines={1}>
              {chamada ? t('resumo.emRota') : t('resumo.cadastrados')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.summaryItem}
            activeOpacity={0.85}
            onPress={() =>
              abrirMensalidadesFiltradas(
                alertasFinanceiros?.filtroPadrao ?? { status: 'PENDENTE,ATRASADO', periodo: 'todos' }
              )
            }
          >
            <Text style={styles.summaryLabel}>{t('resumo.emAberto')}</Text>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {alertasFinanceiros ? formatCurrency(alertasFinanceiros.valorTotal) : '—'}
            </Text>
            <Text
              style={[
                styles.summaryHint,
                {
                  color:
                    (alertasFinanceiros?.emAtraso ?? 0) > 0
                      ? colors.error
                      : (alertasFinanceiros?.vencemHoje ?? 0) > 0
                        ? colors.warningText
                        : colors.successAlt,
                },
              ]}
              numberOfLines={1}
            >
              {!alertasFinanceiros
                ? t('resumo.carregando')
                : alertasFinanceiros.emAtraso > 0
                  ? t('resumo.emAtraso', { quantidade: alertasFinanceiros.emAtraso })
                  : alertasFinanceiros.vencemHoje > 0
                    ? t('resumo.venceHoje', { quantidade: alertasFinanceiros.vencemHoje })
                    : t('resumo.tudoEmDia')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.summaryItem}
            activeOpacity={0.85}
            onPress={() => router.push('/(app)/perfil/lembretes', { withAnchor: true })}
          >
            <Text style={styles.summaryLabel}>{t('resumo.veiculo')}</Text>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
              {!alertasVeiculo
                ? '—'
                : alertasVeiculo.totalUrgentes > 0
                  ? String(alertasVeiculo.totalUrgentes)
                  : t('resumo.ok')}
            </Text>
            <Text
              style={[
                styles.summaryHint,
                {
                  color:
                    (alertasVeiculo?.vencidos ?? 0) > 0
                      ? colors.error
                      : (alertasVeiculo?.totalUrgentes ?? 0) > 0
                        ? colors.warningText
                        : colors.successAlt,
                },
              ]}
              numberOfLines={1}
            >
              {!alertasVeiculo
                ? t('resumo.verificando')
                : alertasVeiculo.totalUrgentes > 0
                  ? t('resumo.atencao')
                  : t('resumo.emDia')}
            </Text>
          </TouchableOpacity>
        </View>
        </EntradaSuave>

        {(alertasFinanceiros?.totalAlertas ?? 0) > 0 || (alertasVeiculo?.totalUrgentes ?? 0) > 0 ? (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('atencao.titulo')}</Text>

            {alertasFinanceiros?.totalAlertas > 0 ? (
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => abrirMensalidadesFiltradas(alertasFinanceiros.filtroPadrao)}
                accessibilityRole="button"
                accessibilityLabel={t('atencao.financeiroA11y', { resumo: alertasFinanceiros.resumo })}
              >
                <Card
                  style={[
                    styles.alertaCard,
                    alertasFinanceiros.emAtraso > 0 ? styles.alertaCardErro : styles.alertaCardAviso,
                  ]}
                >
                  <View style={styles.alertaTopo}>
                    <View style={styles.alertaIcone}>
                      <Ionicons
                        name={alertasFinanceiros.emAtraso > 0 ? 'alert-circle' : 'time'}
                        size={20}
                        color={alertasFinanceiros.emAtraso > 0 ? colors.error : colors.warningText}
                      />
                    </View>
                    <View style={styles.alertaTextoWrap}>
                      <Text style={styles.alertaResumo}>{alertasFinanceiros.resumo}</Text>
                      <Text style={styles.alertaValor}>
                        {t('atencao.totalEmAberto', { valor: formatCurrency(alertasFinanceiros.valorTotal) })}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.alertaCtaPill,
                        alertasFinanceiros.emAtraso > 0 && styles.alertaCtaPillErro,
                      ]}
                    >
                      <Text
                        style={[
                          styles.alertaCtaText,
                          alertasFinanceiros.emAtraso > 0 && styles.alertaCtaTextErro,
                        ]}
                      >
                        {t('atencao.cobrar')}
                      </Text>
                    </View>
                  </View>

                  {alertasFinanceiros.vencemHoje > 0 && alertasFinanceiros.emAtraso > 0 ? (
                    <View style={styles.alertaAcoes}>
                      <TouchableOpacity
                        style={[styles.alertaChip, styles.alertaChipAviso]}
                        onPress={() => abrirMensalidadesFiltradas({ status: 'PENDENTE', periodo: 'hoje' })}
                      >
                        <Text style={styles.alertaChipAvisoTexto}>
                          {t('atencao.vencemHoje', { quantidade: alertasFinanceiros.vencemHoje })}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.alertaChip, styles.alertaChipErro]}
                        onPress={() => abrirMensalidadesFiltradas({ status: 'ATRASADO', periodo: 'todos' })}
                      >
                        <Text style={styles.alertaChipErroTexto}>
                          {t('atencao.emAtraso', { quantidade: alertasFinanceiros.emAtraso })}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </Card>
              </TouchableOpacity>
            ) : null}

            {alertasVeiculo?.totalUrgentes > 0 ? (
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => router.push('/(app)/perfil/lembretes', { withAnchor: true })}
                accessibilityRole="button"
                accessibilityLabel={t('atencao.manutencaoA11y', { resumo: alertasVeiculo.resumo })}
              >
                <Card
                  style={[
                    styles.alertaCard,
                    alertasVeiculo.vencidos > 0 ? styles.alertaCardErro : styles.alertaCardAviso,
                  ]}
                >
                  <View style={styles.alertaTopo}>
                    <View style={styles.alertaIcone}>
                      <Ionicons
                        name="build-outline"
                        size={20}
                        color={alertasVeiculo.vencidos > 0 ? colors.error : colors.warningText}
                      />
                    </View>
                    <View style={styles.alertaTextoWrap}>
                      <Text style={styles.alertaTitulo}>{t('atencao.manutencao')}</Text>
                      <Text style={styles.alertaResumo}>{alertasVeiculo.resumo}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                  </View>
                </Card>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        <EntradaSuave delay={150} style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>{t('atalhos.titulo')}</Text>
          <View style={styles.quickGrid}>
            {atalhosRapidos.map((item) => (
              <BotaoAnimado
                key={item.key}
                style={styles.quickCardWrap}
                contentStyle={styles.quickCard}
                onPress={item.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}: ${item.subtitle}`}
              >
                <View style={styles.quickTop}>
                  <View style={styles.quickIconBox}>
                    <Ionicons name={item.icon} size={20} color={colors.primaryDark} />
                  </View>
                  {item.badge ? (
                    <View style={styles.quickBadge}>
                      <Text style={styles.quickBadgeText}>{item.badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.quickTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.quickSub} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </BotaoAnimado>
            ))}
          </View>
        </EntradaSuave>
      </ScrollView>

      <Modal
        visible={notificacoesVisiveis}
        transparent
        animationType="fade"
        onRequestClose={() => setNotificacoesVisiveis(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setNotificacoesVisiveis(false)}>
          <Pressable
            style={[styles.modalSheet, { paddingBottom: 20 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalEyebrow}>{t('notificacoes.eyebrow')}</Text>
                <Text style={styles.modalTitle}>{t('notificacoes.titulo')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setNotificacoesVisiveis(false)}
                accessibilityLabel={t('notificacoes.fecharA11y')}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {!temNotificacao ? (
              <View style={styles.modalEmpty}>
                <View style={styles.modalEmptyIcon}>
                  <Ionicons name="checkmark-done-circle" size={28} color={colors.success} />
                </View>
                <Text style={styles.modalEmptyTitle}>{t('notificacoes.vazioTitulo')}</Text>
                <Text style={styles.modalEmptyDesc}>{t('notificacoes.vazioDescricao')}</Text>
              </View>
            ) : (
              <View style={styles.modalList}>
                {alertasFinanceiros?.totalAlertas > 0 ? (
                  <TouchableOpacity
                    style={styles.modalItem}
                    activeOpacity={0.85}
                    onPress={() => {
                      setNotificacoesVisiveis(false);
                      abrirMensalidadesFiltradas(alertasFinanceiros.filtroPadrao);
                    }}
                  >
                    <View
                      style={[
                        styles.modalItemIcon,
                        {
                          backgroundColor:
                            alertasFinanceiros.emAtraso > 0 ? colors.errorBg : colors.warningBg,
                        },
                      ]}
                    >
                      <Ionicons
                        name={alertasFinanceiros.emAtraso > 0 ? 'alert-circle' : 'time'}
                        size={19}
                        color={alertasFinanceiros.emAtraso > 0 ? colors.error : colors.warningText}
                      />
                    </View>
                    <View style={styles.modalItemText}>
                      <Text style={styles.modalItemTitle}>{t('notificacoes.financeiro')}</Text>
                      <Text style={styles.modalItemSub}>
                        {alertasFinanceiros.resumo} • {formatCurrency(alertasFinanceiros.valorTotal)}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : null}

                {alertasVeiculo?.totalUrgentes > 0 ? (
                  <TouchableOpacity
                    style={styles.modalItem}
                    activeOpacity={0.85}
                    onPress={() => {
                      setNotificacoesVisiveis(false);
                      router.push('/(app)/perfil/lembretes', { withAnchor: true });
                    }}
                  >
                    <View
                      style={[
                        styles.modalItemIcon,
                        {
                          backgroundColor:
                            alertasVeiculo.vencidos > 0 ? colors.errorBg : colors.warningBg,
                        },
                      ]}
                    >
                      <Ionicons
                        name="build-outline"
                        size={19}
                        color={alertasVeiculo.vencidos > 0 ? colors.error : colors.warningText}
                      />
                    </View>
                    <View style={styles.modalItemText}>
                      <Text style={styles.modalItemTitle}>{t('notificacoes.manutencao')}</Text>
                      <Text style={styles.modalItemSub}>{alertasVeiculo.resumo}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : null}

                {convitesPendentes > 0 ? (
                  <TouchableOpacity
                    style={styles.modalItem}
                    activeOpacity={0.85}
                    onPress={() => {
                      setNotificacoesVisiveis(false);
                      router.push('/(app)/alunos/convites', { withAnchor: true });
                    }}
                  >
                    <View style={[styles.modalItemIcon, { backgroundColor: colors.primarySoft }]}>
                      <Ionicons name="mail-open-outline" size={19} color={colors.primaryDark} />
                    </View>
                    <View style={styles.modalItemText}>
                      <Text style={styles.modalItemTitle}>{t('notificacoes.convitesTitulo')}</Text>
                      <Text style={styles.modalItemSub}>
                        {t('notificacoes.convites', { count: convitesPendentes })}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ) : null}
              </View>
            )}

            <TouchableOpacity
              style={styles.modalFooterBtn}
              activeOpacity={0.85}
              onPress={() => {
                setNotificacoesVisiveis(false);
                router.push('/(app)/perfil/lembretes', { withAnchor: true });
              }}
            >
              <Ionicons name="build-outline" size={16} color={colors.primaryDark} />
              <Text style={styles.modalFooterBtnText}>{t('notificacoes.gerenciarLembretes')}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 34 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 12,
  },
  headerText: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 3 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.primary,
  },
  greeting: {
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.text,
  },
  subtitle: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaryDark,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  avatarBtn: { padding: 1 },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    gap: 10,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.whiteSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.drivingSuccess,
  },
  heroPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.white,
  },
  heroTime: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primarySoft,
    fontVariant: ['tabular-nums'],
  },
  heroTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.white,
  },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroMetaText: { fontSize: 13, fontWeight: '600', color: colors.primarySoft },
  heroCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  heroCtaText: { fontSize: 15, fontWeight: '800', color: colors.primaryDark },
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
  cardText: { flex: 1 },
  briefingTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  briefingDesc: { marginTop: 2, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  waveWrap: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingLeft: 4 },
  waveBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: colors.primaryDark,
    opacity: 0.75,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  summaryItem: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 3,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  summaryValue: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  summaryHint: { fontSize: 11, fontWeight: '700' },
  sectionBlock: { marginBottom: 18 },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 10,
  },
  alertaCard: {
    marginBottom: 10,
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
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertaTextoWrap: { flex: 1 },
  alertaTitulo: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  alertaResumo: { marginTop: 1, fontSize: 14, fontWeight: '800', color: colors.text },
  alertaValor: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  alertaCtaPill: {
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  alertaCtaPillErro: {
    backgroundColor: colors.error,
    borderColor: colors.error,
  },
  alertaCtaText: { fontSize: 12, fontWeight: '800', color: colors.warningText },
  alertaCtaTextErro: { color: colors.white },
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
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCardWrap: {
    width: '48%',
    flexGrow: 1,
  },
  quickCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    gap: 4,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  quickTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  quickIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBadgeText: { fontSize: 11, fontWeight: '800', color: colors.white },
  quickTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  quickSub: { fontSize: 12, color: colors.textSecondary },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(51, 34, 17, 0.42)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: colors.primary,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 2 },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalEmpty: { alignItems: 'center', paddingVertical: 18, gap: 6 },
  modalEmptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  modalEmptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  modalEmptyDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalList: { gap: 10 },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 16,
    padding: 12,
  },
  modalItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalItemText: { flex: 1 },
  modalItemTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  modalItemSub: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  modalFooterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  modalFooterBtnText: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
});
