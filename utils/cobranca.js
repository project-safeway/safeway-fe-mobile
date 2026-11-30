import { formatCurrency, isoToBR } from './formatters';
import { montarLinkWhatsApp, normalizarTelefone } from './mensagens';

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

/**
 * Escolhe o responsável mais adequado para cobrança: primeiro responsável ativo com telefone válido.
 * @param {{ name?: string, primaryPhoneNumber?: string, secondaryPhoneNumber?: string, active?: boolean }[]} [guardians]
 * @returns {{ nome: string | null, telefone: string | null }}
 */
export function selecionarResponsavelCobranca(guardians = []) {
  const lista = Array.isArray(guardians) ? guardians.filter(Boolean) : [];
  if (!lista.length) return { nome: null, telefone: null };

  const ativos = lista.filter((g) => g.active !== false);
  const candidatos = ativos.length ? ativos : lista;

  for (const g of candidatos) {
    const telefone = normalizarTelefone(g.primaryPhoneNumber) || normalizarTelefone(g.secondaryPhoneNumber);
    if (telefone) {
      return { nome: g.name?.trim() || null, telefone };
    }
  }

  return { nome: candidatos[0]?.name?.trim() || null, telefone: null };
}

/**
 * Monta uma mensagem cordial de cobrança para envio pelo WhatsApp, com a chave Pix em linha própria
 * para o responsável copiar facilmente.
 *
 * @param {Object} dados
 * @param {string} dados.nomeAluno
 * @param {string|null} [dados.nomeResponsavel]
 * @param {number|string} dados.valorMensalidade
 * @param {string} dados.dataVencimento YYYY-MM-DD
 * @param {'PENDENTE'|'ATRASADO'|string} [dados.status]
 * @param {string|null} [dados.chavePix]
 * @param {string|null} [dados.nomeMotorista]
 */
export function montarMensagemCobranca({
  nomeAluno,
  nomeResponsavel,
  valorMensalidade,
  dataVencimento,
  status = 'PENDENTE',
  chavePix,
  nomeMotorista,
}) {
  const saudacao = primeiroNome(nomeResponsavel) ? `Olá, ${primeiroNome(nomeResponsavel)}!` : 'Olá!';
  const aluno = String(nomeAluno || 'seu filho(a)').trim();
  const valor = formatCurrency(valorMensalidade);
  const vencimento = isoToBR(dataVencimento) || dataVencimento || '';
  const atrasada = status === 'ATRASADO';

  const corpo = atrasada
    ? `Passando para lembrar que a mensalidade do transporte escolar de ${aluno} (${valor}), com vencimento em ${vencimento}, está em atraso.`
    : `Passando para lembrar sobre a mensalidade do transporte escolar de ${aluno} no valor de ${valor}, com vencimento em ${vencimento}.`;

  const pixLimpo = String(chavePix ?? '').trim();
  const blocoPix = pixLimpo
    ? `\n\nPara facilitar o pagamento via Pix, segue a chave (pronta para copiar):\n${pixLimpo}`
    : '';

  const motorista = String(nomeMotorista ?? '').trim();
  const despedida = `\n\nQualquer dúvida, estou à disposição!${motorista ? `\n— ${motorista}` : ''}`;

  return `${saudacao} ${corpo}${blocoPix}${despedida}`;
}

/**
 * Gera o deep link `https://wa.me/...` da cobrança ou `null` quando não há telefone válido.
 * @param {Object} dados
 * @param {string|null} dados.telefone
 */
export function montarLinkCobrancaWhatsApp({ telefone, ...dados }) {
  const mensagem = montarMensagemCobranca(dados);
  return montarLinkWhatsApp(telefone, mensagem);
}
