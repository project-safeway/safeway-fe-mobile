require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const ler = (...partes) => fs.readFileSync(path.join(raiz, ...partes), 'utf8');

async function carregarServicoIa({ iaApiUrl = null, respostaFetch = null, token = 'jwt-teste' } = {}) {
  const chamadas = [];
  const context = vm.createContext({
    AbortController,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    console: { warn: () => {}, log: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({ url, method: opcoes.method, headers: opcoes.headers });
      if (respostaFetch) return respostaFetch(url, opcoes);
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  const constants = new vm.SyntheticModule(
    ['default'],
    function () {
      this.setExport('default', {
        expoConfig: {
          extra: {
            ia: iaApiUrl ? { apiUrl: iaApiUrl } : {},
          },
        },
      });
    },
    { context }
  );
  const router = new vm.SyntheticModule(
    ['router'],
    function () {
      this.setExport('router', { replace: () => {} });
    },
    { context }
  );
  const i18nTraduzir = new vm.SyntheticModule(
    ['t'],
    function () {
      this.setExport('t', (chave) => chave);
    },
    { context }
  );
  const apiMod = new vm.SyntheticModule(
    ['ErroApi', 'definirToken', 'obterToken'],
    function () {
      class ErroApi extends Error {
        constructor(mensagem, status) {
          super(mensagem);
          this.status = status;
        }
      }
      this.setExport('ErroApi', ErroApi);
      this.setExport('definirToken', () => {});
      this.setExport('obterToken', () => token);
    },
    { context }
  );
  const stub = (exportsMap) =>
    new vm.SyntheticModule(
      Object.keys(exportsMap),
      function () {
        for (const [k, v] of Object.entries(exportsMap)) this.setExport(k, v);
      },
      { context }
    );

  const iaMockMod = new vm.SourceTextModule(ler('services', 'iaMock.js'), { context });
  await iaMockMod.link((spec) => {
    if (spec === '../utils/financeiro') {
      return stub({
        categoriaDaDespesa: () => 'outros',
        composicaoDespesas: () => ({}),
        dentroDoPeriodo: () => true,
        hojeISO: () => '2026-12-06',
        mesPorExtenso: () => '',
        periodoAtalho: () => ({}),
        resumirAlertasFinanceiros: () => ({}),
        resumoDoPeriodo: () => ({}),
      });
    }
    if (spec === '../utils/formatters') {
      return stub({
        formatCurrency: (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`,
        isoToBR: (v) => v,
      });
    }
    if (spec === '../utils/mensagens') {
      return stub({ linkLocalizacao: () => '', normalizarTelefone: (v) => v });
    }
    if (spec === '../utils/rotaAtiva') {
      return stub({ proximoAlunoDaChamada: () => null });
    }
    if (spec === '../data/mock') {
      return stub({ mockAlunosDetalhe: {}, mockMotorista: { nome: 'Motorista' } });
    }
    if (spec === './alunos') {
      return stub({ buscarAluno: async () => null });
    }
    if (spec === './api') {
      return apiMod;
    }
    if (spec === './usuario') {
      return stub({ buscarUsuario: async () => null });
    }
    throw new Error(`Import inesperado em iaMock: ${spec}`);
  });
  await iaMockMod.evaluate();

  const iaMod = new vm.SourceTextModule(ler('services', 'ia.js'), { context });
  await iaMod.link((spec) => {
    if (spec === 'expo-constants') return constants;
    if (spec === 'expo-router') return router;
    if (spec === '../i18n/traduzir') return i18nTraduzir;
    if (spec === './api') return apiMod;
    if (spec === './iaMock') return iaMockMod;
    throw new Error(`Import inesperado em ia.js: ${spec}`);
  });
  await iaMod.evaluate();

  return { ia: iaMod.namespace, iaMock: iaMockMod.namespace, chamadas };
}

test('obterDashboardMock devolve KPIs, séries de gráfico e exatamente 3 insights estruturados', async () => {
  const { iaMock } = await carregarServicoIa();
  const dados = await iaMock.obterDashboardMock({ municipio: 'Guarulhos', produto: 'ETANOL', atrasoMs: 0 });

  assert.equal(dados.municipio, 'Guarulhos');
  assert.equal(dados.produto, 'ETANOL');
  assert.ok(dados.totalRegistrosDataset > 0);
  assert.ok(dados.municipiosDisponiveis.length >= 3);
  assert.ok(dados.kpis.precoMedio > 0);
  assert.ok(dados.kpis.precoMinimo <= dados.kpis.precoMedio);
  assert.ok(dados.kpis.precoMaximo >= dados.kpis.precoMedio);
  assert.ok(dados.historico.length >= 3);
  assert.ok(dados.porBandeira.length >= 3);
  assert.ok(dados.postosMaisBaratos.length >= 3);
  assert.equal(dados.insights.length, 3);
  assert.deepEqual(
    Array.from(dados.insights, (i) => i.numero),
    [1, 2, 3]
  );
  assert.deepEqual(
    Array.from(dados.insights, (i) => i.categoria),
    ['economia', 'tendencia', 'mercado']
  );
  for (const insight of dados.insights) {
    assert.ok(insight.titulo.length > 3);
    assert.ok(insight.destaque.length > 0);
    assert.ok(insight.descricao.length > 10);
  }
});

test('buscarDashboardIA envia GET /ia/dashboard/insights com JWT e query params quando IA_API_URL está definida', async () => {
  const payloadFake = {
    municipio: 'São Paulo',
    produto: 'GASOLINA',
    geradoPorIa: true,
    provedor: 'gemini',
    insights: [
      { numero: 1, categoria: 'economia', titulo: 'T1', destaque: 'D1', descricao: 'Descricao 1 completa' },
      { numero: 2, categoria: 'tendencia', titulo: 'T2', destaque: 'D2', descricao: 'Descricao 2 completa' },
      { numero: 3, categoria: 'mercado', titulo: 'T3', destaque: 'D3', descricao: 'Descricao 3 completa' },
    ],
  };
  const { ia, chamadas } = await carregarServicoIa({
    iaApiUrl: 'http://192.168.0.10:8000',
    token: 'jwt-motorista',
    respostaFetch: async () => ({ ok: true, status: 200, json: async () => payloadFake }),
  });

  const resposta = await ia.buscarDashboardIA({ municipio: 'São Paulo', produto: 'DIESEL', forcar: true });
  assert.equal(resposta.geradoPorIa, true);
  assert.equal(resposta.insights.length, 3);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].method, 'GET');
  assert.equal(chamadas[0].headers.Authorization, 'Bearer jwt-motorista');
  assert.match(chamadas[0].url, /^http:\/\/192\.168\.0\.10:8000\/ia\/dashboard\/insights\?/);
  assert.match(chamadas[0].url, /produto=DIESEL/);
  assert.match(chamadas[0].url, /forcar=true/);
});

test('traduções do Dashboard IA estão presentes em pt, en e es', () => {
  for (const idioma of ['pt', 'en', 'es']) {
    const fin = JSON.parse(
      fs.readFileSync(path.join(raiz, 'i18n', 'locales', idioma, 'financeiro.json'), 'utf8')
    );
    const ini = JSON.parse(
      fs.readFileSync(path.join(raiz, 'i18n', 'locales', idioma, 'inicio.json'), 'utf8')
    );
    assert.ok(fin.dashboard.dashboardIa, `${idioma}: falta dashboard.dashboardIa`);
    assert.ok(fin.dashboardIa?.titulo, `${idioma}: falta dashboardIa.titulo`);
    assert.ok(fin.dashboardIa?.insightsTitulo, `${idioma}: falta dashboardIa.insightsTitulo`);
    assert.ok(fin.dashboardIa?.categorias?.economia, `${idioma}: falta categoria economia`);
    assert.ok(fin.dashboardIa?.categorias?.tendencia, `${idioma}: falta categoria tendencia`);
    assert.ok(fin.dashboardIa?.categorias?.mercado, `${idioma}: falta categoria mercado`);
    assert.ok(ini.atalhos.dashboardIa, `${idioma}: falta inicio.atalhos.dashboardIa`);
  }
});
