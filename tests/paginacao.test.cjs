require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarModulos(respostasPorUrl) {
  const chamadas = [];
  const context = vm.createContext({
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({ url, method: opcoes.method });
      const payload = typeof respostasPorUrl === 'function' ? respostasPorUrl(url) : respostasPorUrl;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(payload),
      };
    },
  });

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: { host: 'localhost' } } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: () => {} });
  }, { context });

  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

  const paginacao = new vm.SourceTextModule(ler('utils', 'paginacao.js'), { context });
  await paginacao.link(() => {
    throw new Error('Import inesperado em paginacao.js');
  });
  await paginacao.evaluate();

  const api = new vm.SourceTextModule(ler('services', 'api.js'), { context });
  await api.link((nome) => {
    if (nome === 'expo-constants') return constants;
    if (nome === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${nome}`);
  });
  await api.evaluate();

  const financeiro = new vm.SourceTextModule(ler('services', 'financeiro.js'), { context });
  await financeiro.link((nome) => {
    if (nome === './api') return api;
    if (nome === '../utils/paginacao') return paginacao;
    throw new Error(`Import inesperado em financeiro.js: ${nome}`);
  });
  await financeiro.evaluate();

  const chamadasSvc = new vm.SourceTextModule(ler('services', 'chamadas.js'), { context });
  await chamadasSvc.link((nome) => {
    if (nome === './api') return api;
    if (nome === '../utils/paginacao') return paginacao;
    throw new Error(`Import inesperado em chamadas.js: ${nome}`);
  });
  await chamadasSvc.evaluate();

  api.namespace.definirToken('token-teste');
  return {
    paginacao: paginacao.namespace,
    financeiro: financeiro.namespace,
    chamadasSvc: chamadasSvc.namespace,
    chamadas,
  };
}

test('extrairPagina normaliza Page classico, PagedModel e array puro', async () => {
  const { paginacao } = await carregarModulos({});

  const classico = paginacao.extrairPagina({
    content: [{ id: '1' }, { id: '2' }],
    number: 0,
    totalPages: 3,
    totalElements: 5,
    last: false,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(classico)), {
    itens: [{ id: '1' }, { id: '2' }],
    pagina: 0,
    totalPaginas: 3,
    totalItens: 5,
    temMais: true,
  });

  const pagedModel = paginacao.extrairPagina({
    content: [{ id: '3' }],
    page: { number: 1, totalPages: 2, totalElements: 3 },
  });
  assert.equal(pagedModel.pagina, 1);
  assert.equal(pagedModel.temMais, false);
  assert.equal(pagedModel.totalItens, 3);

  const arrayPuro = paginacao.extrairPagina([{ id: 'a' }]);
  assert.equal(arrayPuro.temMais, false);
  assert.equal(arrayPuro.totalItens, 1);
});

test('mesclarSemDuplicatas atualiza registros repetidos e preserva ordem', async () => {
  const { paginacao } = await carregarModulos({});

  const mesclado = paginacao.mesclarSemDuplicatas(
    [
      { id: '1', valor: 100 },
      { id: '2', valor: 200 },
    ],
    [
      { id: '2', valor: 250 },
      { id: '3', valor: 300 },
    ]
  );

  assert.deepEqual(JSON.parse(JSON.stringify(mesclado)), [
    { id: '1', valor: 100 },
    { id: '2', valor: 250 },
    { id: '3', valor: 300 },
  ]);
});

test('servicos financeiros paginados enviam page, size=30 e filtros de periodo/status', async () => {
  const { financeiro, chamadas } = await carregarModulos({
    content: [{ id: 'm-1' }],
    number: 1,
    totalPages: 3,
    totalElements: 75,
    last: false,
  });

  const resMensalidade = await financeiro.listarMensalidadesPaginadas({
    page: 1,
    dataInicio: '2026-11-01',
    dataFim: '2026-11-30',
    status: ['PENDENTE', 'ATRASADO'],
  });
  assert.equal(resMensalidade.temMais, true);
  assert.equal(resMensalidade.totalItens, 75);
  assert.equal(
    chamadas[0].url,
    'http://localhost:8081/api/v1/mensalidades?page=1&size=30&sort=dataVencimento%2Cdesc&dataInicio=2026-11-01&dataFim=2026-11-30&status=PENDENTE&status=ATRASADO'
  );

  await financeiro.listarPagamentosPaginados({
    page: 0,
    dataInicio: '2026-11-01',
    dataFim: '2026-11-30',
  });
  assert.equal(
    chamadas[1].url,
    'http://localhost:8081/api/v1/pagamentos?page=0&size=30&sort=dataPagamento%2Cdesc&dataInicio=2026-11-01&dataFim=2026-11-30'
  );
});

test('listarMensalidades percorre multiplas paginas sem truncar em size=1000', async () => {
  const paginas = [
    { content: [{ id: 'm-1' }, { id: 'm-2' }], number: 0, totalPages: 2, totalElements: 3, last: false },
    { content: [{ id: 'm-3' }], number: 1, totalPages: 2, totalElements: 3, last: true },
  ];
  const { financeiro, chamadas } = await carregarModulos((url) => {
    const match = /page=(\d+)/.exec(url);
    return paginas[Number(match?.[1] || 0)];
  });

  const todos = await financeiro.listarMensalidades({ dataInicio: '2026-06-01', dataFim: '2026-11-30' });

  assert.equal(todos.length, 3);
  assert.equal(chamadas.length, 2);
  assert.ok(chamadas[0].url.includes('page=0&size=50'));
  assert.ok(chamadas[1].url.includes('page=1&size=50'));
});

test('listarChamadasPaginadas usa size=20 e filtro de status no servidor', async () => {
  const { chamadasSvc, chamadas } = await carregarModulos({
    content: [{ id: 'c-1' }],
    number: 0,
    totalPages: 2,
    totalElements: 25,
    last: false,
  });

  const res = await chamadasSvc.listarChamadasPaginadas('rota-1', {
    page: 0,
    status: 'FINISHED',
  });

  assert.equal(res.temMais, true);
  assert.equal(res.totalItens, 25);
  assert.equal(
    chamadas[0].url,
    'http://localhost:8080/routes/rota-1/attendances?page=0&size=20&sort=createdAt%2Cdesc&status=FINISHED'
  );
});
