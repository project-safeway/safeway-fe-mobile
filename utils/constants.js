import { t } from '../i18n/traduzir';

export const VALIDATION_MESSAGES = {
  get REQUIRED() { return t('comum:validacao.REQUIRED'); },
  get INVALID_EMAIL() { return t('comum:validacao.INVALID_EMAIL'); },
  get INVALID_CPF() { return t('comum:validacao.INVALID_CPF'); },
  get INVALID_PHONE() { return t('comum:validacao.INVALID_PHONE'); },
  get PASSWORD_TOO_SHORT() { return t('comum:validacao.PASSWORD_TOO_SHORT'); },
  get PASSWORD_MISSING_NUMBER() { return t('comum:validacao.PASSWORD_MISSING_NUMBER'); },
  get PASSWORD_MISSING_SPECIAL() { return t('comum:validacao.PASSWORD_MISSING_SPECIAL'); },
  get INVALID_PLACA() { return t('comum:validacao.INVALID_PLACA'); },
  get TERMS_REQUIRED() { return t('comum:validacao.TERMS_REQUIRED'); },
  get INVALID_CAPACITY() { return t('comum:validacao.INVALID_CAPACITY'); },
};

export const HORARIO_OPTIONS = Array.from({ length: (22 - 5) * 4 + 1 }, (_, i) => {
  const total = 5 * 60 + i * 15;
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return { value: `${h}:${m}`, label: `${h}:${m}` };
});

export const TIPO_VIAGEM_OPTIONS = [
  { value: 'TO_SCHOOL', get label() { return t('comum:tipoViagem.TO_SCHOOL'); } },
  { value: 'FROM_SCHOOL', get label() { return t('comum:tipoViagem.FROM_SCHOOL'); } },
];

export const TIPO_VIAGEM_LABELS = {
  get TO_SCHOOL() { return t('comum:tipoViagem.TO_SCHOOL'); },
  get FROM_SCHOOL() { return t('comum:tipoViagem.FROM_SCHOOL'); },
};

export const STATUS_CHAMADA_LABELS = {
  get IN_PROGRESS() { return t('comum:statusChamada.IN_PROGRESS'); },
  get FINISHED() { return t('comum:statusChamada.FINISHED'); },
  get CANCELLED() { return t('comum:statusChamada.CANCELLED'); },
};

export const REGEX_PATTERNS = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  CPF: /^\d{3}\.\d{3}\.\d{3}-\d{2}$/,
  PHONE: /^\(\d{2}\)\s\d{4,5}-\d{4}$/,
  NUMBERS_ONLY: /^\d+$/,
};
