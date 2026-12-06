import {
  categoriaDaDespesa,
  composicaoDespesas,
  dentroDoPeriodo,
  hojeISO,
  mesPorExtenso,
  periodoAtalho,
  resumirAlertasFinanceiros,
  resumoDoPeriodo,
} from '../utils/financeiro';
import { formatCurrency, isoToBR } from '../utils/formatters';
import { linkLocalizacao, normalizarTelefone } from '../utils/mensagens';
import { proximoAlunoDaChamada } from '../utils/rotaAtiva';
import { mockAlunosDetalhe, mockMotorista } from '../data/mock';
import { buscarAluno } from './alunos';
import { obterToken } from './api';
import { buscarUsuario } from './usuario';

/*
 * Simula a ia-api com regras simples, só para a demonstração funcionar sem backend.
 * A API real usa um modelo de IA; o formato de entrada e saída é o mesmo (CONTRATO-IA.md).
 */

const normalizar = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const palavrasDe = (texto) => texto.split(/[^a-z0-9]+/).filter(Boolean);

// "não entrou" contém "entrou": ausência é testada primeiro, depois entrega, depois presença.
const AUSENTE =
  /\b(falt(ou|aram|a|ando)|ausentes?|nao (veio|vieram|vai|vao|entrou|entraram|subiu|subiram|embarcou|embarcaram|apareceu|apareceram|esta|estao|ta|tao))\b/;
const ENTREGUE =
  /\b(entreg(ue|ues|uei|amos|ou|aram)|deixei|desce(u|ram)|desembarc(ou|aram)|ficou na (escola|casa)|ficaram na (escola|casa))\b/;
const PRESENTE =
  /\b(entr(ou|aram|ando)|sub(iu|iram)|embarc(ou|aram)|cheg(ou|aram)|presentes?|na van|veio|vieram)\b/;
const CONSULTA_CHAMADA =
  /(quem (falta|ainda)|quantos (alunos|presentes|embarcaram|entraram)|faltam embarcar|chamada|a bordo)/;
const FINANCEIRO =
  /(financ|saldo|receit|despes|gast|lucr|dinheiro|mensalidad|receb|caixa|pag|mes passado|ultimo mes|este mes)/;
const ATRASO =
  /(transito|parad[oa]s?\b|congestion|engarrafa|atras(o|ad|ar|ei|ando)|acidente|demor|lentid|travad|esperando|aguardando)/;
const ESPERANDO_ALUNO = /(esperando|aguardando|na porta|em frente|na frente)/;
const COMBUSTIVEL = /(posto|abastec|combustiv|gasolina|etanol|alcool|diesel|gnv|encher o tanque)/;
const BRIEFING = /(briefing|resumo do dia|bom dia|como esta meu dia|resumo matinal)/;
const VERBO_DESPESA = /\b(abastec(i|eu)|gastei|paguei|lance|lancar|registra(r)?|anota(r)?|comprei|despesa)\b/;

const STATUS_FALADO = { PRESENTE: 'presente', AUSENTE: 'ausente', ENTREGUE: 'entregue' };

const primeiroNome = (nome) => String(nome || '').split(' ')[0];
const listar = (nomes) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0] ?? '';

/** Alunos citados no trecho, resolvendo xarás pelo sobrenome quando ele foi dito. */
function alunosNoTrecho(trecho, alunos) {
  const palavras = new Set(palavrasDe(trecho));
  const porPrimeiroNome = new Map();
  alunos.forEach((aluno) => {
    const [primeiro, ...resto] = palavrasDe(normalizar(aluno.nome));
    if (!palavras.has(primeiro)) return;
    porPrimeiroNome.set(primeiro, [...(porPrimeiroNome.get(primeiro) || []), { aluno, resto }]);
  });

  const encontrados = [];
  const ambiguos = [];
  porPrimeiroNome.forEach((candidatos) => {
    if (candidatos.length === 1) return encontrados.push(candidatos[0].aluno);
    const comSobrenome = candidatos.filter((c) => c.resto.some((p) => palavras.has(p)));
    if (comSobrenome.length === 1) encontrados.push(comSobrenome[0].aluno);
    else ambiguos.push(candidatos.map((c) => c.aluno.nome));
  });
  return { encontrados, ambiguos };
}

const statusDoTrecho = (trecho) =>
  AUSENTE.test(trecho) ? 'AUSENTE' : ENTREGUE.test(trecho) ? 'ENTREGUE' : PRESENTE.test(trecho) ? 'PRESENTE' : null;

/** "Enzo e Valentina entraram, deixei a Mariana na escola" → status por aluno. */
function interpretarPresencas(texto, alunos) {
  const trechos = normalizar(texto).split(/[,.;!?]| e | mas /);
  const status = new Map();
  const ambiguos = [];
  let pendentes = [];
  let ultimoStatus = null;

  trechos.forEach((trecho) => {
    const resultado = alunosNoTrecho(trecho, alunos);
    ambiguos.push(...resultado.ambiguos);
    pendentes.push(...resultado.encontrados);
    const statusTrecho = statusDoTrecho(trecho);
    if (!statusTrecho) return;
    pendentes.forEach((aluno) => status.set(aluno.id, { aluno, status: statusTrecho }));
    pendentes = [];
    ultimoStatus = statusTrecho;
  });

  if (ultimoStatus) {
    pendentes.forEach((aluno) => status.set(aluno.id, { aluno, status: ultimoStatus }));
    pendentes = [];
  }
  return { marcacoes: [...status.values()], semStatus: pendentes, ambiguos };
}

const contarABordo = (presencas) => Object.values(presencas).filter((s) => s === 'PRESENTE').length;

function responderPresencas({ marcacoes, semStatus, ambiguos }, chamada) {
  const acoes = marcacoes.map(({ aluno, status }) => ({
    tipo: 'MARCAR_PRESENCA',
    alunoId: aluno.id,
    nomeAluno: aluno.nome,
    status,
  }));
  const partes = [];

  if (acoes.length === 1) {
    const [acao] = acoes;
    partes.push(`Pronto! Marquei ${acao.nomeAluno} como ${STATUS_FALADO[acao.status]}.`);
  } else if (acoes.length > 1) {
    const grupo = (status) => acoes.filter((a) => a.status === status).map((a) => primeiroNome(a.nomeAluno));
    const presentes = grupo('PRESENTE');
    const ausentes = grupo('AUSENTE');
    const entregues = grupo('ENTREGUE');
    partes.push(
      [
        'Pronto!',
        presentes.length && `Presentes: ${listar(presentes)}.`,
        ausentes.length && `Ausentes: ${listar(ausentes)}.`,
        entregues.length && `Entregues: ${listar(entregues)}.`,
      ]
        .filter(Boolean)
        .join(' ')
    );
  }

  if (acoes.length) {
    const presencas = { ...chamada.presencas };
    const marcados = { ...(chamada.marcados || {}) };
    acoes.forEach((a) => {
      presencas[a.alunoId] = a.status;
      marcados[a.alunoId] = true;
    });
    partes.push(`Agora são ${contarABordo(presencas)} de ${Object.keys(presencas).length} alunos na van.`);
    const proximo = proximoAlunoDaChamada({ ...chamada, presencas, marcados });
    if (proximo.aluno) {
      const local = [proximo.aluno.rua, proximo.aluno.bairro].filter(Boolean).join(', bairro ') || proximo.aluno.endereco;
      const prefixo = proximo.tipo === 'entrega' ? 'Próxima entrega' : 'Próximo da rota';
      partes.push(`${prefixo}: ${proximo.aluno.nome}${local ? `, em ${local}` : ''}.`);
    }
  }
  ambiguos.forEach((nomes) => partes.push(`Tem mais de um aluno com esse nome: ${listar(nomes)}. Qual deles?`));
  if (semStatus.length) {
    partes.push(`Não entendi se ${listar(semStatus.map((a) => primeiroNome(a.nome)))} entrou na van, faltou ou foi entregue.`);
  }

  return { resposta: partes.join('\n'), acoes };
}

function responderChamada(chamada) {
  const comStatus = (status) => chamada.alunos.filter((a) => chamada.presencas[a.id] === status);
  const presentes = comStatus('PRESENTE');
  const entregues = comStatus('ENTREGUE');
  const faltam = comStatus('AUSENTE');
  const linhas = [`${chamada.nomeItinerario}: ${presentes.length} de ${chamada.alunos.length} alunos na van.`];
  if (entregues.length) linhas.push(`Já entregues: ${listar(entregues.map((a) => primeiroNome(a.nome)))}.`);
  if (faltam.length) linhas.push(`Ainda não embarcaram: ${listar(faltam.map((a) => primeiroNome(a.nome)))}.`);
  else linhas.push('Todos os alunos já embarcaram.');
  return linhas.join('\n');
}

/** Normaliza responsáveis vindos da core-api (guardians) ou do mock local. */
function normalizarResponsaveis(lista = []) {
  return (lista || [])
    .filter((r) => r && r.active !== false && r.ativo !== false)
    .map((r) => ({
      nome: r.nome ?? r.name ?? '',
      tel1: r.tel1 ?? r.primaryPhoneNumber ?? null,
      tel2: r.tel2 ?? r.secondaryPhoneNumber ?? null,
    }));
}

/**
 * Busca responsáveis do aluno: primeiro no mapa informado, depois na core-api (`GET /students/{id}`)
 * quando há sessão ativa, e por último no mock estático (`mockAlunosDetalhe`).
 */
async function responsaveisDe(alunoId, { responsaveisPorAluno, buscarAlunoFn } = {}) {
  if (responsaveisPorAluno && Object.prototype.hasOwnProperty.call(responsaveisPorAluno, alunoId)) {
    return normalizarResponsaveis(responsaveisPorAluno[alunoId]);
  }
  if (buscarAlunoFn || obterToken()) {
    try {
      const detalhe = await (buscarAlunoFn || buscarAluno)(alunoId);
      const encontrados = normalizarResponsaveis(detalhe?.guardians || detalhe?.responsaveis);
      if (encontrados.length) return encontrados;
    } catch {
      // Fallback silencioso para o mock estático em modo offline/demo
    }
  }
  return normalizarResponsaveis(mockAlunosDetalhe[alunoId]?.responsaveis);
}

async function montarRascunhos(alunos, motivo, montarTexto, opcoes = {}) {
  const acoes = [];
  const semTelefone = [];
  const listas = await Promise.all(alunos.map((aluno) => responsaveisDe(aluno.id, opcoes)));

  alunos.forEach((aluno, indice) => {
    const responsaveis = listas[indice];
    if (!responsaveis.length) semTelefone.push(primeiroNome(aluno.nome));
    responsaveis.forEach((responsavel) => {
      const telefone = normalizarTelefone(responsavel.tel1) ?? normalizarTelefone(responsavel.tel2);
      if (!telefone) return semTelefone.push(primeiroNome(aluno.nome));
      acoes.push({
        tipo: 'ENVIAR_MENSAGEM_RESPONSAVEL',
        motivo,
        alunoId: aluno.id,
        nomeAluno: aluno.nome,
        responsavelNome: responsavel.nome,
        telefone,
        mensagem: montarTexto(aluno, responsavel),
      });
    });
  });
  return { acoes, semTelefone: [...new Set(semTelefone)] };
}

/** "Tô parado no trânsito" → rascunho para cada aluno a bordo; "esperando o Enzo" → só para o dele. */
async function responderAtraso(
  textoNormalizado,
  citados,
  chamada,
  { localizacao, nomeMotorista, responsaveisPorAluno, buscarAlunoFn }
) {
  const apresentacao = `Aqui é o ${primeiroNome(nomeMotorista)}, motorista da van escolar.`;
  const local = localizacao ? ` Minha localização agora: ${linkLocalizacao(localizacao)}` : '';

  let motivo;
  let alunos;
  let montarTexto;
  if (citados.length) {
    motivo = 'ATRASO_ALUNO';
    alunos = citados;
    montarTexto = ESPERANDO_ALUNO.test(textoNormalizado)
      ? (aluno, resp) =>
          `Olá, ${primeiroNome(resp.nome)}! ${apresentacao} Estou aqui na frente aguardando ${primeiroNome(aluno.nome)}. Pode avisar que a van chegou?${local}`
      : (aluno, resp) =>
          `Olá, ${primeiroNome(resp.nome)}! ${apresentacao} Vamos atrasar um pouco no trajeto de ${primeiroNome(aluno.nome)}. Aviso assim que estivermos chegando.${local}`;
  } else {
    motivo = 'ATRASO_GERAL';
    alunos = chamada.alunos.filter((a) => chamada.presencas[a.id] === 'PRESENTE');
    if (!alunos.length) {
      return {
        resposta: 'Nenhum aluno está a bordo agora, então não preparei mensagens de atraso.',
        acoes: [],
      };
    }
    montarTexto = (aluno, resp) =>
      `Olá, ${primeiroNome(resp.nome)}! ${apresentacao} Estamos com atraso por causa do trânsito. Está tudo bem com ${primeiroNome(aluno.nome)}, que segue com a gente na van. Aviso quando estivermos chegando.${local}`;
  }

  const { acoes, semTelefone } = await montarRascunhos(alunos, motivo, montarTexto, {
    responsaveisPorAluno,
    buscarAlunoFn,
  });
  const partes = [];
  if (acoes.length) {
    const alunosComMensagem = new Set(acoes.map((a) => a.alunoId)).size;
    partes.push(
      `Preparei ${acoes.length === 1 ? 'a mensagem' : `${acoes.length} mensagens`} de atraso para os responsáveis de ` +
        `${alunosComMensagem === 1 ? primeiroNome(acoes[0].nomeAluno) : `${alunosComMensagem} alunos`}. ` +
        'Diga "pode mandar" ou toque em Enviar para abrir o WhatsApp.'
    );
  }
  if (semTelefone.length) partes.push(`Não encontrei telefone válido do responsável de ${listar(semTelefone)}.`);
  return { resposta: partes.join(' ') || 'Não encontrei responsáveis para avisar.', acoes };
}

const POSTOS_FICTICIOS = [
  { revenda: 'Auto Posto Avenida Ltda', bandeira: 'Ipiranga', endereco: 'Av. Paulista, 2100', bairro: 'Bela Vista' },
  { revenda: 'Posto Consolação', bandeira: 'Shell', endereco: 'Rua da Consolação, 3120', bairro: 'Cerqueira César' },
  { revenda: 'Auto Posto Jardins', bandeira: 'Branca', endereco: 'Rua Estados Unidos, 845', bairro: 'Jardim América' },
  { revenda: 'Posto Rebouças', bandeira: 'Petrobras', endereco: 'Av. Rebouças, 1560', bairro: 'Pinheiros' },
];
const PRECO_BASE = { GASOLINA: 5.79, ETANOL: 3.89, DIESEL: 5.99, GNV: 4.49 };
const NOME_PRODUTO = { GASOLINA: 'gasolina', ETANOL: 'etanol', DIESEL: 'diesel', GNV: 'GNV' };

/** Coleta da ANP mais recente (fictícia): o sábado anterior a hoje. */
function dataColetaFicticia(hoje = new Date()) {
  const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - ((hoje.getDay() + 1) % 7 || 7));
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

function responderPostos(textoNormalizado) {
  const produto = /gnv/.test(textoNormalizado)
    ? 'GNV'
    : /diesel/.test(textoNormalizado)
      ? 'DIESEL'
      : /(etanol|alcool)/.test(textoNormalizado)
        ? 'ETANOL'
        : 'GASOLINA';
  const postos = POSTOS_FICTICIOS.map((posto, i) => ({
    ...posto,
    municipio: 'São Paulo',
    precoVenda: Math.round((PRECO_BASE[produto] + [0.2, 0, 0.35, 0.12][i]) * 100) / 100,
  })).sort((a, b) => a.precoVenda - b.precoVenda);
  const [maisBarato] = postos;

  return {
    resposta:
      `O ${NOME_PRODUTO[produto]} mais barato perto de você está no ${maisBarato.revenda}, ` +
      `na ${maisBarato.endereco}, por ${formatCurrency(maisBarato.precoVenda)}. As outras opções estão na lista.`,
    acoes: [
      { tipo: 'SUGERIR_POSTOS', produto, municipio: 'São Paulo', dataColeta: dataColetaFicticia(), postos },
    ],
  };
}

function periodoPedido(texto) {
  const hoje = new Date();
  if (/mes passado|ultimo mes/.test(texto)) {
    const base = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    return { periodo: periodoAtalho('mes', base), nome: `em ${mesPorExtenso(base, { lng: 'pt' }).toLowerCase()}` };
  }
  if (/\b(ano|anual)\b/.test(texto)) {
    return { periodo: periodoAtalho('ano', hoje), nome: `em ${hoje.getFullYear()}` };
  }
  return { periodo: periodoAtalho('mes', hoje), nome: `em ${mesPorExtenso(hoje, { lng: 'pt' }).toLowerCase()}` };
}

const STATUS_TEXTO = { PAGO: 'paga', PENDENTE: 'pendente', ATRASADO: 'atrasada', CANCELADO: 'cancelada' };

function responderMensalidadeDoAluno(texto, mensalidades) {
  const alunos = [...new Map(mensalidades.map((m) => [m.alunoId, { id: m.alunoId, nome: m.nomeAluno }])).values()];
  const { encontrados } = alunosNoTrecho(texto, alunos);
  if (encontrados.length !== 1) return null;

  const [aluno] = encontrados;
  const periodo = periodoAtalho('mes');
  const doMes = mensalidades.find((m) => m.alunoId === aluno.id && dentroDoPeriodo(m.dataVencimento, periodo));
  if (!doMes) return `Não encontrei mensalidade de ${aluno.nome} neste mês.`;

  const [ano, mes, dia] = doMes.dataVencimento.split('-');
  return (
    `A mensalidade de ${aluno.nome} deste mês é de ${formatCurrency(doMes.valorMensalidade)}, ` +
    `com vencimento em ${dia}/${mes}/${ano}, e está ${STATUS_TEXTO[doMes.status] ?? doMes.status.toLowerCase()}.`
  );
}

function responderFinanceiro(texto, mensalidades, pagamentos) {
  const doAluno = responderMensalidadeDoAluno(texto, mensalidades);
  if (doAluno) return doAluno;

  const { periodo, nome } = periodoPedido(texto);
  const { receita, despesas, saldo } = resumoDoPeriodo(mensalidades, pagamentos, periodo);
  const linhas = [
    `${nome.charAt(0).toUpperCase()}${nome.slice(1)} você recebeu ${formatCurrency(receita)} de mensalidades e gastou ${formatCurrency(despesas)}.`,
    `Saldo: ${formatCurrency(saldo)}${saldo < 0 ? ' (negativo)' : ''}.`,
  ];

  const abertas = mensalidades.filter(
    (m) => (m.status === 'PENDENTE' || m.status === 'ATRASADO') && dentroDoPeriodo(m.dataVencimento, periodo)
  );
  if (abertas.length) {
    const valorAberto = abertas.reduce((acc, m) => acc + (Number(m.valorMensalidade) || 0), 0);
    const atrasadas = abertas.filter((m) => m.status === 'ATRASADO').map((m) => primeiroNome(m.nomeAluno));
    linhas.push(
      `Ainda faltam receber ${formatCurrency(valorAberto)} de ${listar(abertas.map((m) => primeiroNome(m.nomeAluno)))}` +
        (atrasadas.length ? ` (em atraso: ${listar(atrasadas)}).` : '.')
    );
  }

  const { fatias } = composicaoDespesas(pagamentos.filter((p) => dentroDoPeriodo(p.dataPagamento, periodo)));
  const maior = [...fatias].sort((a, b) => b.valor - a.valor)[0];
  if (maior?.valor) linhas.push(`Sua maior despesa foi ${maior.label} (${maior.percentualInteiro}% do total).`);

  return linhas.join('\n');
}

function dataRelativaISO(textoNormalizado, hoje = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const formatar = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (/\bontem\b/.test(textoNormalizado)) {
    const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
    return formatar(ontem);
  }
  const matchData = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(textoNormalizado);
  if (matchData) {
    const dia = Number(matchData[1]);
    const mes = Number(matchData[2]);
    const ano = matchData[3] ? Number(matchData[3]) : hoje.getFullYear();
    const data = new Date(ano, mes - 1, dia);
    if (data.getDate() === dia && data.getMonth() === mes - 1) return formatar(data);
  }
  return hojeISO();
}

/** Interpreta falas como "Abasteci 180 reais de gasolina hoje no Posto Ipiranga". */
export function interpretarDespesa(textoOriginal, textoNormalizado = normalizar(textoOriginal)) {
  if (!VERBO_DESPESA.test(textoNormalizado)) return null;
  const matchValor = /(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|r\$)?\b/i.exec(textoNormalizado);
  if (!matchValor) return null;
  const valorPagamento = Math.round(parseFloat(matchValor[1].replace(',', '.')) * 100) / 100;
  if (!Number.isFinite(valorPagamento) || valorPagamento <= 0) return null;

  const dataPagamento = dataRelativaISO(textoNormalizado);
  let descricao = String(textoOriginal || '')
    .replace(/\b(abasteci|abasteceu|gastei|paguei|lance|lança|lançar|registra|registrar|anota|anotar|comprei|despesa|uma|um)\b/gi, ' ')
    .replace(/r\$\s*\d+(?:[.,]\d{1,2})?/gi, ' ')
    .replace(/\b\d+(?:[.,]\d{1,2})?\s*(?:reais|real|reais\s+de)?\b/gi, ' ')
    .replace(/\b(hoje|ontem|de|com|em)\b/gi, (m, p1, offset) => (offset < 8 ? ' ' : m))
    .replace(/\b(hoje|ontem)\b/gi, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .replace(/^(de|com|em|na|no)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (descricao.length < 2) {
    descricao = /abastec/.test(textoNormalizado) ? 'Abastecimento' : 'Despesa da van';
  } else {
    descricao = `${descricao.charAt(0).toUpperCase()}${descricao.slice(1)}`;
  }

  return {
    valorPagamento,
    dataPagamento,
    descricao,
    categoria: categoriaDaDespesa(descricao).key,
  };
}

function responderBriefing(chamada, mensalidades) {
  const partes = [];
  if (chamada) {
    const aBordo = contarABordo(chamada.presencas);
    const total = chamada.alunos.length;
    partes.push(`Na ${chamada.nomeItinerario}, são ${total} alunos e ${aBordo} estão na van agora.`);
  } else {
    partes.push('Nenhuma rota foi iniciada ainda hoje.');
  }

  const alertas = resumirAlertasFinanceiros(mensalidades || []);
  if (alertas.resumo) {
    partes.push(`No financeiro, você tem ${alertas.resumo}, somando ${formatCurrency(alertas.valorTotal)}.`);
  } else {
    partes.push('No financeiro, não há mensalidades vencendo hoje nem em atraso.');
  }

  const { postos } = responderPostos('gasolina').acoes[0];
  const maisBarato = postos[0];
  partes.push(
    `A gasolina mais barata da pesquisa está no ${maisBarato.revenda} por ${formatCurrency(maisBarato.precoVenda)}.`
  );
  return partes.join(' ');
}

const AJUDA =
  'Posso registrar presenças, preparar despesas, fazer o briefing do dia, avisar sobre atrasos, achar postos e consultar seu financeiro. Experimente:\n' +
  '• "O Enzo entrou na van"\n' +
  '• "Abasteci 180 reais de gasolina hoje no Posto Ipiranga"\n' +
  '• "Me dê o briefing do dia"\n' +
  '• "Tô parado no trânsito"\n' +
  '• "Onde tem gasolina mais barata?"';

async function resolverNomeMotorista(nomeMotorista) {
  if (nomeMotorista) return nomeMotorista;
  if (obterToken()) {
    try {
      const perfil = await buscarUsuario();
      if (perfil?.name) return perfil.name;
    } catch {
      // Fallback para mockMotorista
    }
  }
  return mockMotorista.nome;
}

/**
 * @param {{ conversaId: string|null, texto: string, itinerarioId: string|null,
 *           localizacao: { latitude: number, longitude: number } | null }} body
 * @param {{ chamada: Object|null, mensalidades: Object[], pagamentos: Object[],
 *           nomeMotorista?: string, responsaveisPorAluno?: Object, buscarAlunoFn?: Function, atrasoMs?: number }} contexto
 */
export async function responderMock(
  body,
  { chamada, mensalidades, pagamentos, nomeMotorista, responsaveisPorAluno, buscarAlunoFn, atrasoMs = 700 }
) {
  if (atrasoMs > 0) await new Promise((resolve) => setTimeout(resolve, atrasoMs));
  const conversaId = body.conversaId ?? `mock-${Date.now()}`;
  const texto = normalizar(body.texto);
  const responder = (resposta, acoes = []) => ({ conversaId, resposta, acoes });

  if (BRIEFING.test(texto)) {
    return responder(responderBriefing(chamada, mensalidades));
  }

  const despesa = interpretarDespesa(body.texto, texto);
  if (despesa) {
    return responder(
      `Preparei o lançamento de ${formatCurrency(despesa.valorPagamento)} (${despesa.descricao}) em ${isoToBR(despesa.dataPagamento)}. ` +
        'Diga "pode salvar" ou toque em Salvar para registrar no financeiro.',
      [{ tipo: 'REGISTRAR_DESPESA', ...despesa }]
    );
  }

  if (COMBUSTIVEL.test(texto)) {
    const { resposta, acoes } = responderPostos(texto);
    return responder(resposta, acoes);
  }

  if (chamada) {
    const presencas = interpretarPresencas(body.texto, chamada.alunos);
    if (ATRASO.test(texto) && !FINANCEIRO.test(texto) && !presencas.marcacoes.length) {
      const citados = alunosNoTrecho(texto, chamada.alunos).encontrados;
      const { resposta, acoes } = await responderAtraso(texto, citados, chamada, {
        localizacao: body.localizacao,
        nomeMotorista: await resolverNomeMotorista(nomeMotorista),
        responsaveisPorAluno,
        buscarAlunoFn,
      });
      return responder(resposta, acoes);
    }
    const falouDePresenca =
      presencas.marcacoes.length ||
      presencas.ambiguos.length ||
      (presencas.semStatus.length && !FINANCEIRO.test(texto));
    if (falouDePresenca) {
      const { resposta, acoes } = responderPresencas(presencas, chamada);
      return responder(resposta, acoes);
    }
  }

  if (!chamada && ATRASO.test(texto) && !FINANCEIRO.test(texto)) {
    return responder('Nenhuma rota está em andamento. Inicie uma rota para eu preparar os avisos aos responsáveis.');
  }

  if (CONSULTA_CHAMADA.test(texto) || AUSENTE.test(texto) || ENTREGUE.test(texto) || PRESENTE.test(texto)) {
    if (!chamada) {
      return responder('Nenhuma rota está em andamento. Inicie uma rota na aba Itinerário para eu registrar as presenças.');
    }
    if (CONSULTA_CHAMADA.test(texto)) return responder(responderChamada(chamada));
  }

  if (FINANCEIRO.test(texto)) return responder(responderFinanceiro(texto, mensalidades, pagamentos));

  if (chamada && (AUSENTE.test(texto) || ENTREGUE.test(texto) || PRESENTE.test(texto))) {
    return responder(`Não encontrei esse aluno na ${chamada.nomeItinerario}.\n${responderChamada(chamada)}`);
  }

  return responder(AJUDA);
}

/**
 * Fallback local do Dashboard com IA (usado apenas quando IA_API_URL não está configurada).
 * @param {{ municipio?: string, produto?: string, atrasoMs?: number }} [opcoes]
 */
export async function obterDashboardMock({ municipio = 'São Paulo', produto = 'GASOLINA', atrasoMs = 350 } = {}) {
  if (atrasoMs > 0) await new Promise((resolve) => setTimeout(resolve, atrasoMs));
  const fatores = {
    GASOLINA: 1,
    'GASOLINA ADITIVADA': 1.05,
    ETANOL: 0.67,
    DIESEL: 1.02,
    GNV: 0.78,
  };
  const f = fatores[produto] ?? 1;
  const r = (v) => Number((v * f).toFixed(2));
  const media = r(6.14);
  const minimo = r(5.79);
  const maximo = r(6.59);
  const economiaLitro = Number((media - minimo).toFixed(2));
  const economiaMensal = Number((economiaLitro * 200).toFixed(2));

  return {
    municipio,
    produto,
    dataColeta: '2026-11-29',
    totalRegistrosDataset: 1420,
    municipiosDisponiveis: ['São Paulo', 'Guarulhos', 'Osasco', 'Santo André', 'São Bernardo do Campo'],
    kpis: {
      precoMedio: media,
      precoMinimo: minimo,
      precoMaximo: maximo,
      amplitude: Number((maximo - minimo).toFixed(2)),
      postosAnalisados: 184,
      variacaoPercentual: -1.4,
      variacaoReais: Number((-0.09 * f).toFixed(3)),
      direcaoTendencia: 'caindo',
      economiaPorLitro: economiaLitro,
      economiaMensalEstimada: economiaMensal,
      gastoMensalCombustivel: null,
      origemEconomia: 'referencia_200L',
    },
    historico: [
      { dataColeta: '2026-11-01', media: r(6.29), minimo: r(5.92), maximo: r(6.74), postos: 176 },
      { dataColeta: '2026-11-08', media: r(6.26), minimo: r(5.89), maximo: r(6.69), postos: 181 },
      { dataColeta: '2026-11-15', media: r(6.23), minimo: r(5.85), maximo: r(6.65), postos: 179 },
      { dataColeta: '2026-11-22', media: r(6.23), minimo: r(5.84), maximo: r(6.62), postos: 182 },
      { dataColeta: '2026-11-29', media, minimo, maximo, postos: 184 },
    ],
    porBandeira: [
      { bandeira: 'Bandeira Branca', precoMedio: r(5.96), precoMinimo: minimo, postos: 62 },
      { bandeira: 'Ipiranga', precoMedio: r(6.15), precoMinimo: r(5.89), postos: 44 },
      { bandeira: 'Vibra Energia', precoMedio: r(6.19), precoMinimo: r(5.94), postos: 39 },
      { bandeira: 'Shell', precoMedio: r(6.24), precoMinimo: r(5.99), postos: 39 },
    ],
    postosMaisBaratos: [
      {
        revenda: 'Auto Posto Mooca',
        bandeira: 'Bandeira Branca',
        endereco: 'Av. Paes de Barros, 1450',
        bairro: 'Mooca',
        municipio,
        precoVenda: minimo,
      },
      {
        revenda: 'Posto Tatuapé Express',
        bandeira: 'Ipiranga',
        endereco: 'Rua Tuiuti, 980',
        bairro: 'Tatuapé',
        municipio,
        precoVenda: r(5.89),
      },
      {
        revenda: 'Auto Posto Paulista Sul',
        bandeira: 'Vibra Energia',
        endereco: 'Av. Jabaquara, 2120',
        bairro: 'Saúde',
        municipio,
        precoVenda: r(5.94),
      },
    ],
    insights: [
      {
        numero: 1,
        categoria: 'economia',
        titulo: 'Economia direta escolhendo o posto mais barato',
        destaque: `R$ ${economiaMensal.toFixed(0)}/mês`,
        descricao: `Abastecer no menor preço (${formatCurrency(minimo)}/L) em vez da média (${formatCurrency(media)}/L) reduz o custo em ${formatCurrency(economiaLitro)}/L — cerca de ${formatCurrency(economiaMensal)} por mês em 200 L.`,
      },
      {
        numero: 2,
        categoria: 'tendencia',
        titulo: 'Queda consistente nas últimas coletas da ANP',
        destaque: '-1,4%',
        descricao: `O preço médio recuou 1,4% frente à coleta anterior, mas a diferença entre o posto mais barato e o mais caro ainda chega a ${formatCurrency(maximo - minimo)}/L em ${municipio}.`,
      },
      {
        numero: 3,
        categoria: 'mercado',
        titulo: 'Bandeira Branca lidera o menor preço médio',
        destaque: `${formatCurrency(r(5.96))}/L`,
        descricao: `Postos de Bandeira Branca registram a menor média (${formatCurrency(r(5.96))}/L), ficando ${formatCurrency(r(6.24) - r(5.96))}/L abaixo da média da bandeira mais cara na região.`,
      },
    ],
    geradoPorIa: false,
    provedor: 'mock',
    geradoEm: new Date().toISOString(),
    avisoIa: 'Modo demonstração (IA_API_URL não configurada). Conecte a safeway-ia-api para gerar insights ao vivo com Gemini/Claude.',
  };
}
