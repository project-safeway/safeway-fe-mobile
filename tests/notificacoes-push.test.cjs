require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarPushEAuth() {
  const chamadas = [];
  const context = vm.createContext({
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({
        url,
        method: opcoes.method,
        headers: opcoes.headers,
        body: opcoes.body ? JSON.parse(opcoes.body) : undefined,
      });
      return {
        ok: true,
        status: 204,
        text: async () => '',
      };
    },
  });

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: { host: 'localhost' } } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: () => {} });
  }, { context });

  const ler = (arquivo) => fs.readFileSync(path.join(__dirname, '..', 'services', arquivo), 'utf8');
  const api = new vm.SourceTextModule(ler('api.js'), { context });
  await api.link((nome) => {
    if (nome === 'expo-constants') return constants;
    if (nome === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${nome}`);
  });
  await api.evaluate();

  const pushToken = new vm.SourceTextModule(ler('pushToken.js'), { context });
  await pushToken.link((nome) => {
    if (nome === './api') return api;
    throw new Error(`Import inesperado em pushToken.js: ${nome}`);
  });
  await pushToken.evaluate();

  const sessaoSegura = new vm.SyntheticModule(
    ['carregarSessaoSegura', 'limparSessaoSegura', 'salvarSessaoSegura'],
    function () {
      this.setExport('carregarSessaoSegura', async () => ({ accessToken: null, refreshToken: null }));
      this.setExport('limparSessaoSegura', async () => true);
      this.setExport('salvarSessaoSegura', async () => true);
    },
    { context }
  );
  const responsavel = new vm.SyntheticModule(
    ['extrairRoleDoJwt', 'tokenJwtExpirado'],
    function () {
      this.setExport('extrairRoleDoJwt', () => null);
      this.setExport('tokenJwtExpirado', () => true);
    },
    { context }
  );

  const auth = new vm.SourceTextModule(ler('auth.js'), { context });
  await auth.link((nome) => {
    if (nome === './api') return api;
    if (nome === './pushToken') return pushToken;
    if (nome === './sessaoSegura') return sessaoSegura;
    if (nome === '../utils/responsavel') return responsavel;
    throw new Error(`Import inesperado em auth.js: ${nome}`);
  });
  await auth.evaluate();

  return {
    api: api.namespace,
    pushToken: pushToken.namespace,
    auth: auth.namespace,
    chamadas,
  };
}

test('registrarPushToken envia POST autenticado e sair() remove o token antes de limpar a sessao', async () => {
  const { api, pushToken, auth, chamadas } = await carregarPushEAuth();

  api.definirToken('jwt-usuario');
  await pushToken.registrarPushToken({
    token: 'ExponentPushToken[abc123]',
    platform: 'android',
  });

  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].method, 'POST');
  assert.equal(chamadas[0].url, 'http://localhost:8080/users/me/push-token');
  assert.equal(chamadas[0].headers.Authorization, 'Bearer jwt-usuario');
  assert.deepEqual(chamadas[0].body, {
    token: 'ExponentPushToken[abc123]',
    platform: 'android',
  });
  assert.equal(pushToken.obterUltimoPushToken(), 'ExponentPushToken[abc123]');

  auth.sair();
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(api.obterToken(), null);
  assert.equal(pushToken.obterUltimoPushToken(), null);
  assert.equal(chamadas.length, 2);
  assert.equal(chamadas[1].method, 'DELETE');
  assert.equal(
    chamadas[1].url,
    'http://localhost:8080/users/me/push-token?token=ExponentPushToken%5Babc123%5D'
  );
  assert.equal(chamadas[1].headers.Authorization, 'Bearer jwt-usuario');

  // Chamar sair novamente sem token push registrado não faz nova requisição
  auth.sair();
  assert.equal(chamadas.length, 2);
});
