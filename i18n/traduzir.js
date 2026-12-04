import i18n from 'i18next';

/**
 * Tradução fora de componentes React (utils, services, contexts).
 * Chame dentro de funções, nunca no topo do módulo: o texto precisa ser lido no idioma atual.
 * @param {string} chave "namespace:caminho.da.chave"
 * @param {object} [opcoes] interpolação (`{{nome}}`), `count` para plural etc.
 */
export function t(chave, opcoes) {
  return i18n.t(chave, opcoes);
}

const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };

/** Locale do `Intl` para o idioma atual (nomes de meses e dias). Valores em reais seguem `pt-BR`. */
export function localeAtual() {
  return LOCALES[i18n.language] ?? LOCALES.pt;
}
