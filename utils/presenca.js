import { colors } from '../constants/colors';
import { t } from '../i18n/traduzir';

/** Rótulo, ícone e cores de cada `StatusPresencaEnum` da core-api. */
export const STATUS_PRESENCA_INFO = {
  PRESENTE: { get rotulo() { return t('comum:presenca.PRESENTE'); }, icone: 'checkmark-circle', cor: colors.success, fundo: colors.successBg },
  AUSENTE: { get rotulo() { return t('comum:presenca.AUSENTE'); }, icone: 'close-circle', cor: colors.error, fundo: colors.errorBg },
  ENTREGUE: { get rotulo() { return t('comum:presenca.ENTREGUE'); }, icone: 'flag', cor: colors.info, fundo: colors.infoBg },
};

const DA_API = {
  PRESENT: 'PRESENTE',
  ABSENT: 'AUSENTE',
  DELIVERED: 'ENTREGUE',
};

/** Converte PresenceStatusEnum da core-api (PRESENT/ABSENT/DELIVERED) para o rótulo interno em português. */
export const statusPresencaDaApi = (status) => DA_API[status] ?? 'AUSENTE';

export const infoPresenca = (status) => STATUS_PRESENCA_INFO[status] ?? STATUS_PRESENCA_INFO.AUSENTE;
