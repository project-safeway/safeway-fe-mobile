import { montarLinkWhatsApp } from './mensagens';
import { proximoAlunoDaChamada } from './rotaAtiva';

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

function textoEndereco(parada) {
  if (!parada) return '';
  if (parada.address) {
    const a = parada.address;
    const rua = [a.street, a.number].filter(Boolean).join(', ');
    const completo = [rua, a.neighborhood, a.city, a.federalUnit].filter(Boolean).join(', ');
    if (completo) return completo;
  }
  return [parada.endereco, parada.cidade].filter(Boolean).join(', ');
}

function coordsDe(parada) {
  const lat = parada?.coordenada?.latitude ?? parseFloat(parada?.address?.latitude);
  const lng = parada?.coordenada?.longitude ?? parseFloat(parada?.address?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/**
 * Link para abrir navegação passo a passo no Google Maps até a parada.
 * @param {object|null} parada
 */
export function montarLinkGoogleMapsNavegacao(parada) {
  if (!parada) return null;
  const coords = coordsDe(parada);
  if (coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}&travelmode=driving`;
  }
  const endereco = textoEndereco(parada);
  if (!endereco) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(endereco)}&travelmode=driving`;
}

/**
 * Link para abrir navegação no Waze até a parada.
 * @param {object|null} parada
 */
export function montarLinkWazeNavegacao(parada) {
  if (!parada) return null;
  const coords = coordsDe(parada);
  if (coords) {
    return `https://waze.com/ul?ll=${coords.lat},${coords.lng}&navigate=yes`;
  }
  const endereco = textoEndereco(parada);
  if (!endereco) return null;
  return `https://waze.com/ul?q=${encodeURIComponent(endereco)}&navigate=yes`;
}

/**
 * Mensagem rápida "Chegando em 5 min" para o responsável da próxima parada.
 * @param {Object} dados
 * @param {string} dados.nomeAluno
 * @param {string|null} [dados.nomeResponsavel]
 * @param {string|null} [dados.nomeMotorista]
 * @param {number} [dados.minutos]
 * @param {'TO_SCHOOL'|'FROM_SCHOOL'|string} [dados.tipoViagem]
 */
export function montarMensagemChegando({
  nomeAluno,
  nomeResponsavel,
  nomeMotorista,
  minutos = 5,
  tipoViagem = 'TO_SCHOOL',
}) {
  const saudacao = primeiroNome(nomeResponsavel) ? `Olá, ${primeiroNome(nomeResponsavel)}!` : 'Olá!';
  const apresentacao = primeiroNome(nomeMotorista)
    ? `Aqui é ${primeiroNome(nomeMotorista)}, da van escolar.`
    : 'Aqui é o motorista da van escolar.';
  const aluno = primeiroNome(nomeAluno) || 'seu filho(a)';

  const acao =
    tipoViagem === 'FROM_SCHOOL'
      ? `Estou chegando em cerca de ${minutos} minutos para deixar ${aluno}.`
      : `Estou chegando em cerca de ${minutos} minutos para buscar ${aluno}. Pode ir se preparando!`;

  return `${saudacao} ${apresentacao} ${acao}`;
}

/**
 * Monta o deep link `https://wa.me/...` do aviso "Chegando em 5 min".
 * @param {Object} dados
 * @param {string|null} dados.telefone
 */
export function montarLinkChegandoWhatsApp({ telefone, ...dados }) {
  return montarLinkWhatsApp(telefone, montarMensagemChegando(dados));
}

/**
 * Determina a próxima parada ativa do trajeto (aluno para embarque, escola na ida, ou aluno para entrega na volta).
 * @param {object[]} paradas paradas retornadas por `buildTrajeto` + `coordenada`/`endereco`
 * @param {object|null} chamada chamada ativa do `ChamadaContext`
 * @param {'TO_SCHOOL'|'FROM_SCHOOL'|string} [tipoViagem]
 */
export function proximaParadaDaRota(paradas = [], chamada = null, tipoViagem = 'TO_SCHOOL') {
  if (!Array.isArray(paradas) || !paradas.length) return null;
  if (!chamada) return paradas[0];

  const proximo = proximoAlunoDaChamada(chamada);
  if (proximo.tipo === 'embarque' && proximo.aluno) {
    const paradaAluno = paradas.find((p) => p.tipo === 'aluno' && p.id === proximo.aluno.id);
    if (paradaAluno) return { ...paradaAluno, etapa: 'embarque' };
  }

  if (proximo.tipo === 'entrega' && proximo.aluno) {
    if (tipoViagem === 'TO_SCHOOL') {
      const aBordoIds = new Set(
        (chamada.alunos || [])
          .filter((a) => chamada.presencas?.[a.id] === 'PRESENTE')
          .map((a) => a.id)
      );
      const escolasComAlunos = new Set(
        paradas
          .filter((p) => p.tipo === 'aluno' && aBordoIds.has(p.id) && p.escola)
          .map((p) => p.escola)
      );
      const paradaEscola =
        paradas.find((p) => p.tipo === 'escola' && escolasComAlunos.has(p.nome)) ||
        paradas.find((p) => p.tipo === 'escola');
      if (paradaEscola) return { ...paradaEscola, etapa: 'escola' };
    }

    const paradaEntrega = paradas.find((p) => p.tipo === 'aluno' && p.id === proximo.aluno.id);
    if (paradaEntrega) return { ...paradaEntrega, etapa: 'entrega' };
  }

  return null;
}
