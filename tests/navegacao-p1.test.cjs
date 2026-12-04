require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarModulosP1() {
  const context = vm.createContext({ setTimeout, clearTimeout });
  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

  const colors = new vm.SourceTextModule(ler('constants', 'colors.js'), { context });
  await colors.link(() => {
    throw new Error('Import inesperado em colors.js');
  });
  await colors.evaluate();

  const formatters = new vm.SourceTextModule(ler('utils', 'formatters.js'), { context });
  await formatters.link(() => {
    throw new Error('Import inesperado em formatters.js');
  });
  await formatters.evaluate();

  const mensagens = new vm.SourceTextModule(ler('utils', 'mensagens.js'), { context });
  await mensagens.link(() => {
    throw new Error('Import inesperado em mensagens.js');
  });
  await mensagens.evaluate();

  const rotaAtiva = new vm.SourceTextModule(ler('utils', 'rotaAtiva.js'), { context });
  await rotaAtiva.link(() => {
    throw new Error('Import inesperado em rotaAtiva.js');
  });
  await rotaAtiva.evaluate();

  const navegacao = new vm.SourceTextModule(ler('utils', 'navegacao.js'), { context });
  await navegacao.link((nome) => {
    if (nome === './mensagens') return mensagens;
    if (nome === './rotaAtiva') return rotaAtiva;
    throw new Error(`Import inesperado em navegacao.js: ${nome}`);
  });
  await navegacao.evaluate();

  const financeiro = new vm.SourceTextModule(ler('utils', 'financeiro.js'), { context });
  await financeiro.link((nome) => {
    if (nome === '../constants/colors') return colors;
    throw new Error(`Import inesperado em financeiro.js: ${nome}`);
  });
  await financeiro.evaluate();

  const mockData = new vm.SyntheticModule(['mockAlunosDetalhe', 'mockMotorista'], function () {
    this.setExport('mockAlunosDetalhe', {});
    this.setExport('mockMotorista', { nome: 'Carlos Silva' });
  }, { context });
  const alunosSvc = new vm.SyntheticModule(['buscarAluno'], function () {
    this.setExport('buscarAluno', async () => null);
  }, { context });
  const apiSvc = new vm.SyntheticModule(['obterToken'], function () {
    this.setExport('obterToken', () => null);
  }, { context });
  const usuarioSvc = new vm.SyntheticModule(['buscarUsuario'], function () {
    this.setExport('buscarUsuario', async () => null);
  }, { context });

  const iaMock = new vm.SourceTextModule(ler('services', 'iaMock.js'), { context });
  await iaMock.link((nome) => {
    if (nome === '../utils/financeiro') return financeiro;
    if (nome === '../utils/formatters') return formatters;
    if (nome === '../utils/mensagens') return mensagens;
    if (nome === '../utils/rotaAtiva') return rotaAtiva;
    if (nome === '../data/mock') return mockData;
    if (nome === './alunos') return alunosSvc;
    if (nome === './api') return apiSvc;
    if (nome === './usuario') return usuarioSvc;
    throw new Error(`Import inesperado em iaMock.js: ${nome}`);
  });
  await iaMock.evaluate();

  return {
    mensagens: mensagens.namespace,
    rotaAtiva: rotaAtiva.namespace,
    navegacao: navegacao.namespace,
    iaMock: iaMock.namespace,
  };
}

test('monta links de navegacao Waze e Google Maps com coordenadas e fallback por endereco', async () => {
  const { navegacao } = await carregarModulosP1();

  const comCoords = { coordenada: { latitude: -23.5613, longitude: -46.6565 } };
  assert.equal(
    navegacao.montarLinkGoogleMapsNavegacao(comCoords),
    'https://www.google.com/maps/dir/?api=1&destination=-23.5613,-46.6565&travelmode=driving'
  );
  assert.equal(
    navegacao.montarLinkWazeNavegacao(comCoords),
    'https://waze.com/ul?ll=-23.5613,-46.6565&navigate=yes'
  );

  const soEndereco = { endereco: 'Rua das Flores, 200 - Jardins', cidade: 'São Paulo' };
  assert.ok(navegacao.montarLinkGoogleMapsNavegacao(soEndereco).includes('destination=Rua%20das%20Flores'));
  assert.ok(navegacao.montarLinkWazeNavegacao(soEndereco).includes('?q=Rua%20das%20Flores'));

  assert.equal(navegacao.montarLinkWazeNavegacao({}), null);
  assert.equal(navegacao.montarLinkGoogleMapsNavegacao(null), null);
});

test('monta mensagem e link WhatsApp Chegando em 5 min para ida e volta', async () => {
  const { navegacao } = await carregarModulosP1();

  const ida = navegacao.montarMensagemChegando({
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
    nomeMotorista: 'Carlos',
    minutos: 5,
    tipoViagem: 'TO_SCHOOL',
  });
  assert.match(ida, /Olá, Maria!/);
  assert.match(ida, /5 minutos para buscar Enzo/);

  const volta = navegacao.montarMensagemChegando({
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
    tipoViagem: 'FROM_SCHOOL',
  });
  assert.match(volta, /5 minutos para deixar Enzo/);

  const link = navegacao.montarLinkChegandoWhatsApp({
    telefone: '(11) 98765-4321',
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
  });
  assert.ok(link.startsWith('https://wa.me/5511987654321?text='));
});

test('proximaParadaDaRota prioriza embarque, escola na ida e entrega na volta, e swipe avanca status', async () => {
  const { navegacao, rotaAtiva } = await carregarModulosP1();

  const paradas = [
    { key: 'aluno-a1', tipo: 'aluno', id: 'a1', nome: 'Enzo', escola: 'Colégio Sol' },
    { key: 'escola-e1', tipo: 'escola', id: 'e1', nome: 'Colégio Sol' },
  ];
  const alunos = [{ id: 'a1', nome: 'Enzo' }];

  const p1 = navegacao.proximaParadaDaRota(
    paradas,
    { alunos, presencas: { a1: 'AUSENTE' }, marcados: {} },
    'TO_SCHOOL'
  );
  assert.equal(p1.key, 'aluno-a1');
  assert.equal(p1.etapa, 'embarque');

  const p2 = navegacao.proximaParadaDaRota(
    paradas,
    { alunos, presencas: { a1: 'PRESENTE' }, marcados: { a1: true } },
    'TO_SCHOOL'
  );
  assert.equal(p2.key, 'escola-e1');
  assert.equal(p2.etapa, 'escola');

  const p3 = navegacao.proximaParadaDaRota(
    paradas,
    { alunos, presencas: { a1: 'PRESENTE' }, marcados: { a1: true } },
    'FROM_SCHOOL'
  );
  assert.equal(p3.key, 'aluno-a1');
  assert.equal(p3.etapa, 'entrega');

  assert.equal(rotaAtiva.proximoStatusSwipeDireita('AUSENTE'), 'PRESENTE');
  assert.equal(rotaAtiva.proximoStatusSwipeDireita('PRESENTE'), 'ENTREGUE');
  assert.equal(rotaAtiva.proximoStatusSwipeDireita('ENTREGUE'), 'ENTREGUE');
});

test('interpretarConfirmacaoDespesa reconhece pode salvar, cancela e ignora frases livres', async () => {
  const { mensagens } = await carregarModulosP1();

  assert.equal(mensagens.interpretarConfirmacaoDespesa('pode salvar'), 'SALVAR');
  assert.equal(mensagens.interpretarConfirmacaoDespesa('salva essa despesa'), 'SALVAR');
  assert.equal(mensagens.interpretarConfirmacaoDespesa('sim'), 'SALVAR');
  assert.equal(mensagens.interpretarConfirmacaoDespesa('não salva'), 'DESCARTAR');
  assert.equal(mensagens.interpretarConfirmacaoDespesa('cancela'), 'DESCARTAR');
  assert.equal(mensagens.interpretarConfirmacaoDespesa('onde tem gasolina mais barata'), null);
});

test('iaMock interpreta despesas por voz, anuncia proximo aluno no embarque e gera briefing do dia', async () => {
  const { iaMock } = await carregarModulosP1();

  const respDespesa = await iaMock.responderMock(
    { conversaId: null, texto: 'Abasteci 180,50 reais de gasolina hoje no Posto Ipiranga', itinerarioId: null, localizacao: null },
    { chamada: null, mensalidades: [], pagamentos: [], atrasoMs: 0 }
  );
  assert.equal(respDespesa.acoes.length, 1);
  assert.equal(respDespesa.acoes[0].tipo, 'REGISTRAR_DESPESA');
  assert.equal(respDespesa.acoes[0].valorPagamento, 180.5);
  assert.equal(respDespesa.acoes[0].categoria, 'combustivel');

  const chamada = {
    id: 'c1',
    itinerarioId: 'r1',
    nomeItinerario: 'Rota Manhã',
    alunos: [
      { id: 'a1', nome: 'Enzo Silva', rua: 'Rua A', bairro: 'Centro' },
      { id: 'a2', nome: 'Valentina Souza', rua: 'Rua das Flores', bairro: 'Jardins' },
    ],
    presencas: { a1: 'AUSENTE', a2: 'AUSENTE' },
    marcados: {},
  };
  const respPresenca = await iaMock.responderMock(
    { conversaId: null, texto: 'Enzo entrou na van', itinerarioId: 'r1', localizacao: null },
    { chamada, mensalidades: [], pagamentos: [], atrasoMs: 0 }
  );
  assert.match(respPresenca.resposta, /Próximo da rota: Valentina Souza/);
  assert.match(respPresenca.resposta, /Rua das Flores/);

  const respBriefing = await iaMock.responderMock(
    { conversaId: null, texto: 'Me dê o briefing do dia', itinerarioId: 'r1', localizacao: null },
    {
      chamada,
      mensalidades: [{ status: 'ATRASADO', dataVencimento: '2026-01-10', valorMensalidade: 400 }],
      pagamentos: [],
      atrasoMs: 0,
    }
  );
  assert.match(respBriefing.resposta, /Rota Manhã/);
  assert.match(respBriefing.resposta, /1 mensalidade em atraso/);
  assert.match(respBriefing.resposta, /gasolina mais barata/i);
});
