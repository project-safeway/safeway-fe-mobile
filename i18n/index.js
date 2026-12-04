import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { requireOptionalNativeModule } from 'expo';
import { NAMESPACES, recursos } from './recursos';

export const IDIOMAS = [
  { codigo: 'pt', sigla: 'PT', nome: 'Português' },
  { codigo: 'en', sigla: 'EN', nome: 'English' },
  { codigo: 'es', sigla: 'ES', nome: 'Español' },
];

const IDIOMA_PADRAO = 'pt';
const CHAVE_IDIOMA = 'safeway_idioma';

const suportado = (codigo) => IDIOMAS.some((idioma) => idioma.codigo === codigo);

// APKs gerados antes do expo-localization e o Expo Go antigo não têm o módulo nativo.
function idiomaDoAparelho() {
  if (!requireOptionalNativeModule('ExpoLocalization')) return IDIOMA_PADRAO;
  try {
    const codigo = require('expo-localization').getLocales()?.[0]?.languageCode;
    return suportado(codigo) ? codigo : IDIOMA_PADRAO;
  } catch {
    return IDIOMA_PADRAO;
  }
}

function carregarSecureStore() {
  if (!requireOptionalNativeModule('ExpoSecureStore')) return null;
  try {
    return require('expo-secure-store');
  } catch {
    return null;
  }
}

i18n.use(initReactI18next).init({
  resources: recursos,
  lng: idiomaDoAparelho(),
  fallbackLng: IDIOMA_PADRAO,
  ns: NAMESPACES,
  defaultNS: 'comum',
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Aplica o idioma escolhido pelo usuário em uma abertura anterior (se houver). */
export async function carregarIdiomaSalvo() {
  const store = carregarSecureStore();
  if (!store) return;
  try {
    const salvo = await store.getItemAsync(CHAVE_IDIOMA);
    if (suportado(salvo) && salvo !== i18n.language) await i18n.changeLanguage(salvo);
  } catch {
    // segue com o idioma do aparelho
  }
}

/** Troca o idioma do app e guarda a escolha no aparelho. */
export async function trocarIdioma(codigo) {
  if (!suportado(codigo)) return;
  await i18n.changeLanguage(codigo);
  const store = carregarSecureStore();
  try {
    await store?.setItemAsync(CHAVE_IDIOMA, codigo);
  } catch {
    // a troca vale para esta sessão mesmo sem salvar
  }
}

export default i18n;
