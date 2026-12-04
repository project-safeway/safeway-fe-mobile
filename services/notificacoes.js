import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { colors } from '../constants/colors';
import { registrarPushToken } from './pushToken';
import { t } from '../i18n/traduzir';

let handlerConfigurado = false;

// Evita que o app quebre no Expo Go ou em APKs antigos sem o módulo nativo compilado.
function carregarNotificacoes() {
  if (Platform.OS === 'web') return null;
  const temTokenManager = Boolean(requireOptionalNativeModule('ExpoPushTokenManager'));
  const temHandler = Boolean(requireOptionalNativeModule('ExpoNotificationsHandlerModule'));
  if (!temTokenManager || !temHandler) return null;
  try {
    return require('expo-notifications');
  } catch {
    return null;
  }
}

export function notificacoesDisponiveis() {
  return Boolean(carregarNotificacoes());
}

export function configurarNotificacoesEmPrimeiroPlano() {
  if (handlerConfigurado) return false;
  const Notifications = carregarNotificacoes();
  if (!Notifications?.setNotificationHandler) return false;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerConfigurado = true;
  return true;
}

/**
 * Solicita permissão de notificação, obtém o Expo Push Token (EAS projectId) e envia à core-api.
 * Seguro para chamar em qualquer build: retorna `{ status: 'indisponivel' }` quando sem módulo nativo.
 */
export async function registrarDispositivoParaPush() {
  const Notifications = carregarNotificacoes();
  if (!Notifications) {
    return { status: 'indisponivel', token: null };
  }

  try {
    if (Platform.OS === 'android' && Notifications.setNotificationChannelAsync) {
      await Notifications.setNotificationChannelAsync('default', {
        name: t('componentes:notificacoes.canal'),
        importance: Notifications.AndroidImportance?.HIGH ?? 4,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: colors.primary,
      });
    }

    const permissaoAtual = await Notifications.getPermissionsAsync();
    let statusFinal = permissaoAtual?.status;
    if (statusFinal !== 'granted') {
      const solicitacao = await Notifications.requestPermissionsAsync();
      statusFinal = solicitacao?.status;
    }

    if (statusFinal !== 'granted') {
      return { status: 'negado', token: null };
    }

    const projectId =
      Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) {
      return { status: 'sem_project_id', token: null };
    }

    const respostaToken = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoToken = respostaToken?.data;
    if (!expoToken) {
      return { status: 'sem_token', token: null };
    }

    await registrarPushToken({ token: expoToken, platform: Platform.OS });
    return { status: 'registrado', token: expoToken };
  } catch (erro) {
    console.warn('[push] Não foi possível registrar notificações:', erro?.message || erro);
    return { status: 'erro', token: null };
  }
}
