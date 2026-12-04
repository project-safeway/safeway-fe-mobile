import { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { PontoPulsante } from './Animacoes';
import { colors } from '../constants/colors';
import { useChamada } from '../contexts/ChamadaContext';
import {
  deveExibirBarraRotaAtiva,
  formatarTempoDecorrido,
  proximoAlunoDaChamada,
  resumoProgressoChamada,
} from '../utils/rotaAtiva';

const SYNC_INFO = {
  sincronizado: { icone: 'cloud-done-outline', cor: colors.success, chaveRotulo: 'barraRota.sync.sincronizado' },
  sincronizando: { icone: 'sync-outline', cor: colors.warningText, chaveRotulo: 'barraRota.sync.sincronizando' },
  offline: { icone: 'cloud-offline-outline', cor: colors.warningText, chaveRotulo: 'barraRota.sync.offline' },
  erro: { icone: 'cloud-offline-outline', cor: colors.error, chaveRotulo: 'barraRota.sync.erro' },
};

/**
 * Barra flutuante posicionada acima da barra de abas enquanto houver chamada ativa.
 * Permite voltar à tela da rota em 1 toque ou acionar o Assistente IA direto pelo microfone.
 * @param {{ bottomOffset: number }} props
 */
export function BarraRotaAtiva({ bottomOffset }) {
  const { t } = useTranslation('inicio');
  const { chamada, statusSincronizacao, pendentesOffline, sincronizarFilaOffline } = useChamada();
  const pathname = usePathname();
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const [agoraMs, setAgoraMs] = useState(() => Date.now());

  const visivel = deveExibirBarraRotaAtiva(chamada, pathname, tecladoAberto);

  useEffect(() => {
    const eventoAbrir = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const eventoFechar = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subAbrir = Keyboard.addListener(eventoAbrir, () => setTecladoAberto(true));
    const subFechar = Keyboard.addListener(eventoFechar, () => setTecladoAberto(false));
    return () => {
      subAbrir.remove();
      subFechar.remove();
    };
  }, []);

  useEffect(() => {
    if (!visivel) return undefined;
    setAgoraMs(Date.now());
    const timer = setInterval(() => setAgoraMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visivel]);

  if (!visivel) return null;

  const proximo = proximoAlunoDaChamada(chamada);
  const progresso = resumoProgressoChamada(chamada);
  const tempo = formatarTempoDecorrido(chamada.createdAt, agoraMs);
  const sync = SYNC_INFO[statusSincronizacao] ?? SYNC_INFO.sincronizado;

  const abrirRota = () => {
    router.push({ pathname: '/(app)/itinerarios/rota/[id]', params: { id: chamada.itinerarioId } });
  };

  const acionarAssistenteVoz = () => {
    router.push({ pathname: '/(app)/assistente', params: { acionarVoz: String(Date.now()) } });
  };

  return (
    <View style={[styles.wrap, { bottom: bottomOffset + 10 }]} pointerEvents="box-none">
      <View style={styles.barra}>
        <TouchableOpacity
          style={styles.conteudo}
          onPress={abrirRota}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={t('barraRota.voltarA11y', {
            nome: chamada.nomeItinerario,
            proximo: proximo.rotulo,
            progresso: progresso.texto,
          })}
        >
          <View style={styles.topo}>
            <View style={styles.liveBadge}>
              <PontoPulsante cor={colors.success} tamanho={6} />
              <Text style={styles.liveTempo}>{tempo}</Text>
            </View>
            <Text style={styles.rotaNome} numberOfLines={1}>
              {chamada.nomeItinerario}
            </Text>
            <TouchableOpacity
              style={[styles.syncBadge, pendentesOffline > 0 && styles.syncBadgeOffline]}
              onPress={pendentesOffline > 0 ? sincronizarFilaOffline : undefined}
              disabled={pendentesOffline === 0}
              accessibilityLabel={
                pendentesOffline > 0
                  ? t('barraRota.pendentes', { count: pendentesOffline })
                  : t(sync.chaveRotulo)
              }
            >
              <Ionicons name={sync.icone} size={13} color={sync.cor} />
              {pendentesOffline > 0 ? <Text style={styles.syncCount}>{pendentesOffline}</Text> : null}
            </TouchableOpacity>
          </View>

          <Text style={styles.proximo} numberOfLines={1}>
            {proximo.rotulo}
          </Text>
          <Text style={styles.progresso} numberOfLines={1}>
            {progresso.texto}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.micBtn}
          onPress={acionarAssistenteVoz}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={t('barraRota.vozA11y')}
        >
          <Ionicons name="mic" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 20,
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 10,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
  },
  conteudo: { flex: 1, gap: 2 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.successBg,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  liveTempo: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.successAlt,
    fontVariant: ['tabular-nums'],
  },
  rotaNome: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: colors.backgroundAlt,
  },
  syncBadgeOffline: {
    backgroundColor: colors.warningBg,
  },
  syncCount: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.warningText,
  },
  proximo: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  progresso: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  micBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
