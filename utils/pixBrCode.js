const GUI_PIX = 'br.gov.bcb.pix';
const NOME_PADRAO = 'SAFEWAY TRANSPORTE';
const CIDADE_PADRAO = 'SAO PAULO';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CPF_FORMATADO_RE = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/;
const CNPJ_FORMATADO_RE = /^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/;

/**
 * Calcula o checksum CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF) exigido pelo padrão EMV/Pix.
 * @param {string} payload
 * @returns {string} 4 dígitos hexadecimais em maiúsculas
 */
export function calcularCrc16Ccitt(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Monta um campo TLV do padrão EMVCo: ID (2) + tamanho (2) + valor.
 * @param {string} id
 * @param {string} valor
 */
export function montarCampoEmv(id, valor) {
  const texto = String(valor ?? '');
  const tamanho = String(texto.length).padStart(2, '0');
  return `${id}${tamanho}${texto}`;
}

/**
 * Normaliza a chave Pix conforme regras do Banco Central (e-mail/EVP minúsculo, CPF/CNPJ só dígitos,
 * telefone formatado em E.164 com +55).
 * @param {string|null|undefined} chave
 */
export function normalizarChavePix(chave) {
  if (typeof chave !== 'string') return '';
  const limpa = chave.trim();
  if (!limpa) return '';

  if (limpa.includes('@') || UUID_RE.test(limpa)) {
    return limpa.toLowerCase().slice(0, 77);
  }

  if (CPF_FORMATADO_RE.test(limpa) || CNPJ_FORMATADO_RE.test(limpa)) {
    return limpa.replace(/\D/g, '');
  }

  if (limpa.startsWith('+')) {
    const digitos = limpa.replace(/\D/g, '');
    return digitos ? `+${digitos}`.slice(0, 77) : '';
  }

  if (/[()]/.test(limpa)) {
    const digitos = limpa.replace(/\D/g, '');
    if (digitos.length === 10 || digitos.length === 11) return `+55${digitos}`;
    if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
      return `+${digitos}`;
    }
  }

  return limpa.slice(0, 77);
}

/**
 * Remove acentos e caracteres não-ASCII para garantir compatibilidade com leitores bancários EMV.
 * @param {string|null|undefined} texto
 * @param {number} maxLen
 * @param {{ maiusculo?: boolean }} [opcoes]
 */
export function sanitizarTextoEmv(texto, maxLen, { maiusculo = false } = {}) {
  const semAcento = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .,:;/_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const formatado = maiusculo ? semAcento.toUpperCase() : semAcento;
  return formatado.slice(0, Math.max(0, maxLen)).trim();
}

/**
 * Sanitiza o TXID estático do Pix (alfanumérico até 25 caracteres ou '***').
 * @param {string|null|undefined} txid
 */
export function normalizarTxid(txid) {
  const limpo = String(txid ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 25);
  return limpo || '***';
}

/**
 * Monta um TXID curto e compatível com o padrão Pix estático a partir do ID da mensalidade.
 * @param {string|number|null|undefined} mensalidadeId
 */
export function montarTxidMensalidade(mensalidadeId) {
  if (mensalidadeId === null || mensalidadeId === undefined) return '***';
  const base = String(mensalidadeId).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!base) return '***';
  return `SW${base.slice(0, 23)}`;
}

/**
 * Monta uma descrição curta ASCII para o campo 26.02 do Pix da mensalidade.
 * @param {string|null|undefined} nomeAluno
 * @param {string|null|undefined} dataVencimento YYYY-MM-DD
 */
export function montarDescricaoPixMensalidade(nomeAluno, dataVencimento) {
  const primeiroNome = sanitizarTextoEmv(String(nomeAluno || '').trim().split(/\s+/)[0], 18);
  const matchData = String(dataVencimento || '').match(/^(\d{4})-(\d{2})/);
  const competencia = matchData ? `${matchData[2]}/${matchData[1]}` : '';
  const partes = ['Mensalidade', primeiroNome || 'SafeWay', competencia].filter(Boolean);
  return sanitizarTextoEmv(partes.join(' '), 45);
}

/**
 * Gera um Pix Copia e Cola (BR Code EMV estático) com valor exato, recebedor, descrição e CRC16-CCITT.
 * Retorna `null` se não houver chave Pix válida.
 *
 * @param {Object} dados
 * @param {string|null|undefined} dados.chave
 * @param {number|string|null} [dados.valor]
 * @param {string|null} [dados.nomeRecebedor]
 * @param {string|null} [dados.cidade]
 * @param {string|null} [dados.descricao]
 * @param {string|null} [dados.txid]
 * @returns {string|null}
 */
export function gerarPixBrCode({
  chave,
  valor,
  nomeRecebedor,
  cidade = CIDADE_PADRAO,
  descricao = '',
  txid = '***',
} = {}) {
  const chaveNorm = normalizarChavePix(chave);
  if (!chaveNorm) return null;

  const campoGui = montarCampoEmv('00', GUI_PIX);
  const campoChave = montarCampoEmv('01', chaveNorm);

  // O campo 26 aceita no máximo 99 caracteres no padrão EMVCo (tamanho de 2 dígitos).
  const espacoDesc = 99 - campoGui.length - campoChave.length - 4;
  const descLimpa = espacoDesc > 0 ? sanitizarTextoEmv(descricao, Math.min(72, espacoDesc)) : '';
  const campoDesc = descLimpa ? montarCampoEmv('02', descLimpa) : '';
  const contaPix = `${campoGui}${campoChave}${campoDesc}`;

  const valorNum = typeof valor === 'string' ? Number(valor.replace(',', '.')) : Number(valor);
  const campoValor =
    Number.isFinite(valorNum) && valorNum > 0 ? montarCampoEmv('54', valorNum.toFixed(2)) : '';

  const nome = sanitizarTextoEmv(nomeRecebedor, 25, { maiusculo: true }) || NOME_PADRAO;
  const cidadeNorm = sanitizarTextoEmv(cidade, 15, { maiusculo: true }) || CIDADE_PADRAO;
  const adicional = montarCampoEmv('05', normalizarTxid(txid));

  const payloadSemCrc = [
    montarCampoEmv('00', '01'),
    montarCampoEmv('26', contaPix),
    montarCampoEmv('52', '0000'),
    montarCampoEmv('53', '986'),
    campoValor,
    montarCampoEmv('58', 'BR'),
    montarCampoEmv('59', nome),
    montarCampoEmv('60', cidadeNorm),
    montarCampoEmv('62', adicional),
    '6304',
  ].join('');

  return `${payloadSemCrc}${calcularCrc16Ccitt(payloadSemCrc)}`;
}

/**
 * Valida a integridade estrutural básica e o CRC16-CCITT de um BR Code Pix.
 * @param {string|null|undefined} brCode
 */
export function validarCrcPixBrCode(brCode) {
  if (typeof brCode !== 'string' || brCode.length < 12) return false;
  if (brCode.slice(-8, -4) !== '6304') return false;
  const corpo = brCode.slice(0, -4);
  const crc = brCode.slice(-4).toUpperCase();
  return calcularCrc16Ccitt(corpo) === crc;
}
