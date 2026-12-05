import { colors } from '../constants/colors';
import { t } from '../i18n/traduzir';

const statusViagem = (status, visual) => ({
  ...visual,
  get rotulo() {
    return t(`responsavel:statusViagem.${status}.rotulo`);
  },
  get descricao() {
    return t(`responsavel:statusViagem.${status}.descricao`);
  },
});

export const STATUS_VIAGEM_HOJE = {
  WAITING: statusViagem('WAITING', {
    cor: colors.warningText,
    fundo: colors.warningBg,
    icone: 'time-outline',
  }),
  PRESENT: statusViagem('PRESENT', {
    cor: colors.successAlt,
    fundo: colors.successBg,
    icone: 'bus-outline',
  }),
  DELIVERED: statusViagem('DELIVERED', {
    cor: colors.info,
    fundo: colors.infoBg,
    icone: 'checkmark-done-circle-outline',
  }),
  ABSENT: statusViagem('ABSENT', {
    cor: colors.error,
    fundo: colors.errorBg,
    icone: 'close-circle-outline',
  }),
};

export function infoStatusViagemHoje(status) {
  return STATUS_VIAGEM_HOJE[status] ?? STATUS_VIAGEM_HOJE.WAITING;
}

/** Define a rota inicial autenticada conforme o papel do usuário. */
export function rotaInicialPorPerfil(role) {
  return String(role || '').toUpperCase() === 'GUARDIAN' ? '/(responsavel)' : '/(app)';
}

/** Decodifica o payload JSON de um JWT sem dependências externas. */
function decodificarPayloadJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length < 2) return null;
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const json =
      typeof atob === 'function'
        ? atob(base64 + pad)
        : Buffer.from(base64 + pad, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Extrai a claim `role` do payload de um JWT sem depender de bibliotecas externas. */
export function extrairRoleDoJwt(token) {
  const payload = decodificarPayloadJwt(token);
  return payload?.role ? String(payload.role).toUpperCase() : null;
}

/**
 * Verifica se o JWT expirou ou expirará dentro da margem informada (em segundos).
 * @param {string|null|undefined} token
 * @param {number} [margemSegundos=60]
 * @param {number} [agoraMs]
 */
export function tokenJwtExpirado(token, margemSegundos = 60, agoraMs = Date.now()) {
  const payload = decodificarPayloadJwt(token);
  if (!payload || typeof payload.exp !== 'number') return true;
  return payload.exp * 1000 <= agoraMs + margemSegundos * 1000;
}

/**
 * Remove paradas de alunos que já avisaram falta para a data, mantendo escolas e demais alunos
 * para reotimização de rota sem desperdício de trajeto.
 */
export function filtrarParadasSemFaltantes(paradas = [], faltas = []) {
  const ausentesIds = new Set((faltas || []).map((f) => String(f.studentId)));
  if (!ausentesIds.size) return [...paradas];
  return (paradas || []).filter((p) => !(p.tipo === 'aluno' && ausentesIds.has(String(p.id))));
}

/** Monta o deep link `safeway://convite?token=...` para abertura direta do convite no app. */
export function montarLinkConvite(token) {
  const limpo = extrairTokenConvite(token);
  if (!limpo) return null;
  return `safeway://convite?token=${encodeURIComponent(limpo)}`;
}

/**
 * Extrai e normaliza o token de convite recebido por parâmetro de rota (`useLocalSearchParams`),
 * colado como link completo (`safeway://convite?token=...`) ou digitado diretamente.
 */
export function extrairTokenConvite(valor) {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (typeof bruto !== 'string') return '';
  const texto = bruto.trim();
  if (!texto) return '';

  const matchQuery = texto.match(/[?&]token=([^&#\s]+)/i);
  if (matchQuery) {
    const capturado = matchQuery[1];
    try {
      return decodeURIComponent(capturado).trim();
    } catch {
      return capturado.trim();
    }
  }

  return texto;
}

/**
 * Monta a mensagem de compartilhamento do convite com deep link direto e código manual de fallback.
 * @param {{ nomeAluno?: string | null, token: string }} params
 */
export function montarMensagemConvite({ nomeAluno, token }) {
  const codigo = extrairTokenConvite(token);
  const link = montarLinkConvite(codigo);
  const alunoTexto = String(nomeAluno || '').trim();
  const abertura = alunoTexto
    ? `Olá! Para acompanhar a van escolar de ${alunoTexto}, avisar faltas e ver mensalidades no app SafeWay:`
    : 'Olá! Para acompanhar a van escolar, avisar faltas e ver mensalidades no app SafeWay:';

  if (!codigo || !link) return abertura;

  return (
    `${abertura}\n\n` +
    `Toque no link para abrir o convite direto no app:\n${link}\n\n` +
    `Se preferir, na tela de login toque em "Sou responsável (tenho convite)" e use o código:\n${codigo}`
  );
}

/** Cria o estado vazio do endereço exigido no aceite de convite genérico (`GENERIC`). */
export function criarEnderecoConviteVazio() {
  return {
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: '',
  };
}

/**
 * Valida o formulário de aceite de convite (`STUDENT_SPECIFIC` ou `GENERIC`).
 * Convites `GENERIC` exigem endereço completo conforme `GuardianInvitationService.accept`.
 */
export function validarAceiteConvite({ tipoConvite, nome, email, telefone, senha, endereco } = {}) {
  const erros = {};
  const nomeLimpo = String(nome || '').trim();
  const emailLimpo = String(email || '').trim();
  const telDigitos = String(telefone || '').replace(/\D/g, '');

  if (!nomeLimpo) erros.nome = t('responsavel:aceiteConvite.nome');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) erros.email = t('responsavel:aceiteConvite.email');
  if (telDigitos.length < 10 || telDigitos.length > 11) erros.telefone = t('responsavel:aceiteConvite.telefone');
  if (!senha || String(senha).length < 8) erros.senha = t('responsavel:aceiteConvite.senha');

  if (tipoConvite === 'GENERIC') {
    const end = endereco || {};
    if (String(end.cep || '').replace(/\D/g, '').length !== 8) erros.cep = t('responsavel:aceiteConvite.cep');
    if (!String(end.logradouro || '').trim()) erros.logradouro = t('responsavel:aceiteConvite.logradouro');
    if (!String(end.numero || '').trim()) erros.numero = t('responsavel:aceiteConvite.numero');
    if (!String(end.bairro || '').trim()) erros.bairro = t('responsavel:aceiteConvite.bairro');
    if (!String(end.cidade || '').trim()) erros.cidade = t('responsavel:aceiteConvite.cidade');
    if (String(end.uf || '').trim().length !== 2) erros.uf = t('responsavel:aceiteConvite.uf');
  }

  return erros;
}

/**
 * Monta o payload de `GuardianInvitationAcceptRequest` compatível com a core-api.
 */
export function montarPayloadAceiteConvite({ tipoConvite, nome, email, telefone, senha, endereco } = {}) {
  const payload = {
    name: String(nome || '').trim(),
    email: String(email || '').trim(),
    password: senha,
    primaryPhoneNumber: String(telefone || '').replace(/\D/g, ''),
  };

  if (tipoConvite === 'GENERIC' && endereco) {
    payload.address = {
      street: String(endereco.logradouro || '').trim(),
      number: String(endereco.numero || '').trim(),
      additionalDetails: String(endereco.complemento || '').trim() || null,
      neighborhood: String(endereco.bairro || '').trim(),
      city: String(endereco.cidade || '').trim(),
      federalUnit: String(endereco.uf || '').trim().toUpperCase().slice(0, 2),
      zipCode: String(endereco.cep || '').replace(/\D/g, ''),
      type: 'Residential',
      principal: true,
    };
  }

  return payload;
}

/**
 * Monta e valida o payload de `GuardianInvitationApprovalRequest` para `POST /guardian-invitations/{id}/approve`.
 * @param {{ studentIds?: string[], preRegistrationGuardianId?: string | null }} params
 */
export function montarPayloadAprovacaoConvite({ studentIds = [], preRegistrationGuardianId = null } = {}) {
  const unicos = Array.from(new Set((studentIds || []).filter(Boolean)));
  if (!unicos.length) {
    return { erro: t('responsavel:aprovacao.selecioneAluno'), payload: null };
  }
  return {
    erro: null,
    payload: {
      studentIds: unicos,
      ...(preRegistrationGuardianId ? { preRegistrationGuardianId } : {}),
    },
  };
}

/**
 * Gera a lista decrescente de anos para os chips de filtro de mensalidades do responsável.
 * @param {number} [anoBase]
 * @param {number} [quantidade]
 * @returns {number[]}
 */
export function opcoesAnosMensalidade(anoBase = new Date().getFullYear(), quantidade = 4) {
  const total = Math.max(1, Number(quantidade) || 1);
  return Array.from({ length: total }, (_, idx) => anoBase - idx);
}

/** Formata distância em metros para exibição curta ("450 m" ou "1,4 km"). */
export function formatarDistanciaCurta(metros) {
  if (metros === null || metros === undefined || metros === '') return null;
  const valor = Number(metros);
  if (!Number.isFinite(valor) || valor < 0) return null;
  if (valor < 1000) return `${Math.round(valor)} m`;
  return `${(valor / 1000).toFixed(1).replace('.', ',')} km`;
}

/**
 * Converte um par latitude/longitude em objeto de coordenada válida ou retorna null.
 * @param {number|string|null|undefined} latitude
 * @param {number|string|null|undefined} longitude
 * @returns {{ latitude: number, longitude: number } | null}
 */
export function coordenadaValida(latitude, longitude) {
  if (latitude === null || latitude === undefined || latitude === '') return null;
  if (longitude === null || longitude === undefined || longitude === '') return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { latitude: lat, longitude: lng };
}

/**
 * Monta os pontos do trajeto do aluno para exibição no mapa do responsável
 * (posição ao vivo da van + casa + escola + origem/destino conforme tipo de rota).
 */
export function montarTrajetoResponsavel(filho) {
  const van = coordenadaValida(filho?.vanLatitude, filho?.vanLongitude);
  const casa = coordenadaValida(filho?.homeLatitude, filho?.homeLongitude);
  const escola = coordenadaValida(filho?.schoolLatitude, filho?.schoolLongitude);
  const ehVolta = filho?.todayRouteType === 'FROM_SCHOOL';
  const origem = ehVolta ? escola : casa;
  const destino = ehVolta ? casa : escola;
  const proximoDestino = ehVolta
    ? filho?.todayStatus === 'PRESENT'
      ? casa
      : escola
    : filho?.todayStatus === 'PRESENT'
      ? escola
      : casa;
  const pontosRotaBase = origem && destino ? [origem, destino] : [];
  const pontosMapa = [van, origem, destino].filter(Boolean);

  return {
    van,
    casa,
    escola,
    origem,
    destino,
    proximoDestino,
    ehVolta,
    pontosRotaBase,
    pontosMapa,
  };
}

/**
 * Define se o bloco de mapa/acompanhamento ao vivo deve aparecer para o aluno:
 * libera somente quando o aluno for o próximo a embarcar (`liveTrackingAllowed === true`)
 * e mantém liberado durante todo o trajeto (`PRESENT`), encerrando ao marcar como entregue (`DELIVERED`) ou ausente (`ABSENT`).
 */
export function deveExibirMapaAoVivo(filho) {
  if (!filho) return false;
  if (filho.todayStatus === 'DELIVERED' || filho.todayStatus === 'ABSENT') return false;
  if (typeof filho.liveTrackingAllowed === 'boolean') {
    if (!filho.liveTrackingAllowed) return false;
    const trajeto = montarTrajetoResponsavel(filho);
    return trajeto.pontosMapa.length > 0 || Boolean(filho.vanUpdatedAt);
  }
  const viagemAtiva =
    filho.todayAttendanceStatus === 'IN_PROGRESS' ||
    Boolean(filho.vanUpdatedAt) ||
    filho.todayStatus === 'PRESENT';
  if (!viagemAtiva) return false;
  const trajeto = montarTrajetoResponsavel(filho);
  return trajeto.pontosMapa.length > 0 || Boolean(filho.vanUpdatedAt);
}

/**
 * Indica que a rota já começou, mas ainda há outras crianças antes do aluno —
 * o mapa permanece oculto por privacidade até que ele seja o próximo embarque.
 */
export function aguardandoVezNaRota(filho) {
  if (!filho) return false;
  return (
    filho.todayAttendanceStatus === 'IN_PROGRESS' &&
    filho.todayStatus === 'WAITING' &&
    filho.liveTrackingAllowed === false
  );
}

/**
 * Monta o link do Google Maps para o trajeto ou posição atual da van.
 * @param {{ van?: { latitude: number, longitude: number } | null, origem?: { latitude: number, longitude: number } | null, destino?: { latitude: number, longitude: number } | null, proximoDestino?: { latitude: number, longitude: number } | null }} params
 */
export function linkMapaTrajetoResponsavel({ van, origem, destino, proximoDestino } = {}) {
  const pontoOrigem = van || origem;
  const pontoDestino = van ? proximoDestino || destino : destino;
  if (pontoOrigem && pontoDestino) {
    const o = `${Number(pontoOrigem.latitude).toFixed(6)},${Number(pontoOrigem.longitude).toFixed(6)}`;
    const d = `${Number(pontoDestino.latitude).toFixed(6)},${Number(pontoDestino.longitude).toFixed(6)}`;
    return `https://www.google.com/maps/dir/?api=1&origin=${o}&destination=${d}&travelmode=driving`;
  }
  const unico = van || destino || origem;
  if (!unico) return null;
  return `https://www.google.com/maps?q=${Number(unico.latitude).toFixed(6)},${Number(unico.longitude).toFixed(6)}`;
}

/**
 * Monta o texto amigável do ETA ao vivo da van no portal do responsável.
 * @param {{ vanEtaMinutes?: number | null, vanDistanceMeters?: number | null, todayStatus?: string | null, todayRouteType?: string | null }} dados
 */
export function formatarEtaVan({ vanEtaMinutes, vanDistanceMeters, todayStatus, todayRouteType } = {}) {
  let prefixo;
  if (todayRouteType === 'FROM_SCHOOL') {
    prefixo =
      todayStatus === 'PRESENT'
        ? t('responsavel:eta.aCaminhoCasa')
        : t('responsavel:eta.vanIndoEscola');
  } else if (todayRouteType === 'TO_SCHOOL') {
    prefixo =
      todayStatus === 'PRESENT'
        ? t('responsavel:eta.aCaminhoEscola')
        : t('responsavel:eta.vanIndoCasa');
  } else {
    prefixo =
      todayStatus === 'PRESENT'
        ? t('responsavel:eta.emTrajeto')
        : t('responsavel:eta.vanACaminho');
  }

  const distancia = formatarDistanciaCurta(vanDistanceMeters);
  const temEta = Number.isFinite(Number(vanEtaMinutes)) && Number(vanEtaMinutes) > 0;
  if (temEta && distancia) {
    return `${prefixo} • ~${Math.round(Number(vanEtaMinutes))} min (${distancia})`;
  }
  if (temEta) {
    return `${prefixo} • ~${Math.round(Number(vanEtaMinutes))} min`;
  }
  if (distancia) {
    return `${prefixo} • ${distancia}`;
  }
  return t('responsavel:eta.aoVivo', { prefixo });
}
