require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarApi({ extraApi = {}, status = 200, body = '{}' } = {}) {
  const chamadas = [];
  const redirecionamentos = [];
  const context = vm.createContext({
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({ url, method: opcoes.method, headers: opcoes.headers });
      return { ok: status >= 200 && status < 300, status, text: async () => body };
    },
  });

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: extraApi } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: (rota) => redirecionamentos.push(rota) });
  }, { context });

  const codigo = fs.readFileSync(path.join(__dirname, '..', 'services', 'api.js'), 'utf8');
  const mod = new vm.SourceTextModule(codigo, { context });
  await mod.link((nome) => {
    if (nome === 'expo-constants') return constants;
    if (nome === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${nome}`);
  });
  await mod.evaluate();

  return { api: mod.namespace, chamadas, redirecionamentos };
}

test('prioriza CORE_API_URL e FINANCIAL_API_URL em HTTPS removendo barra final', async () => {
  const { api, chamadas } = await carregarApi({
    extraApi: {
      host: '192.168.0.10',
      coreUrl: 'https://core.safeway.app/',
      financialUrl: 'https://fin.safeway.app///',
    },
  });
  api.definirToken('jwt-1');

  await api.apiCore.get('/users/me');
  await api.apiFinanceiro.get('/api/v1/mensalidades');

  assert.equal(chamadas[0].url, 'https://core.safeway.app/users/me');
  assert.equal(chamadas[1].url, 'https://fin.safeway.app/api/v1/mensalidades');
});

test('mantem fallback http://<API_HOST>:8080/8081 quando URLs explicitas nao estao configuradas', async () => {
  const { api, chamadas } = await carregarApi({
    extraApi: { host: '192.168.0.50' },
  });
  api.definirToken('jwt-1');

  await api.apiCore.get('/students');
  await api.apiFinanceiro.get('/api/v1/pagamentos');

  assert.equal(chamadas[0].url, 'http://192.168.0.50:8080/students');
  assert.equal(chamadas[1].url, 'http://192.168.0.50:8081/api/v1/pagamentos');
});

test('preserva diagnostico de 401 sem deslogar na API financeira mesmo em HTTPS', async () => {
  const { api, redirecionamentos } = await carregarApi({
    extraApi: { financialUrl: 'https://fin.safeway.app' },
    status: 401,
    body: '{}',
  });
  api.definirToken('jwt-1');

  await assert.rejects(() => api.apiFinanceiro.get('/api/v1/mensalidades'), /chaves RSA/);
  assert.equal(api.obterToken(), 'jwt-1');
  assert.deepEqual(redirecionamentos, []);
});

test('lanca erro claro quando nem URLs nem API_HOST estao configurados', async () => {
  const { api } = await carregarApi({ extraApi: {} });

  await assert.rejects(() => api.apiCore.get('/users/me'), /CORE_API_URL/);
});
