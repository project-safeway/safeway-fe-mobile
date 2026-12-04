require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function criarJwt({ role = 'DRIVER', expSegundos }) {
  const payload = Buffer.from(JSON.stringify({ sub: 'u1', role, exp: expSegundos })).toString('base64url');
  return `eyJhbGciOiJSUzI1NiJ9.${payload}.sig`;
}

async function carregarSessao(handlerFetch) {
  const chamadas = [];
  const redirecionamentos = [];
  const storage = new Map();

  const context = vm.createContext({
    Buffer,
    atob,
    Date,
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {} },
    fetch: async (url, opcoes) => {
      const req = {
        url,
        method: opcoes.method,
        headers: opcoes.headers,
        body: opcoes.body ? JSON.parse(opcoes.body) : undefined,
      };
      chamadas.push(req);
      const res = await handlerFetch(req, chamadas.length);
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        text: async () => (typeof res.body === 'string' ? res.body : JSON.stringify(res.body ?? '')),
      };
    },
  });

  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: { host: 'localhost' } } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: (r) => redirecionamentos.push(r) });
  }, { context });
  const expo = new vm.SyntheticModule(['requireOptionalNativeModule'], function () {
    this.setExport('requireOptionalNativeModule', () => null);
  }, { context });

  const colors = new vm.SourceTextModule(ler('constants', 'colors.js'), { context });
  await colors.link(() => {
    throw new Error('Import inesperado em colors.js');
  });
  await colors.evaluate();

  const responsavel = new vm.SourceTextModule(ler('utils', 'responsavel.js'), { context });
  await responsavel.link((nome) => {
    if (nome === '../constants/colors') return colors;
    throw new Error(`Import inesperado em responsavel.js: ${nome}`);
  });
  await responsavel.evaluate();

  const api = new vm.SourceTextModule(ler('services', 'api.js'), { context });
  await api.link((nome) => {
    if (nome === 'expo-constants') return constants;
    if (nome === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${nome}`);
  });
  await api.evaluate();

  const pushToken = new vm.SourceTextModule(ler('services', 'pushToken.js'), { context });
  await pushToken.link((nome) => {
    if (nome === './api') return api;
    throw new Error(`Import inesperado em pushToken.js: ${nome}`);
  });
  await pushToken.evaluate();

  const sessaoSegura = new vm.SourceTextModule(ler('services', 'sessaoSegura.js'), { context });
  await sessaoSegura.link((nome) => {
    if (nome === 'expo') return expo;
    throw new Error(`Import inesperado em sessaoSegura.js: ${nome}`);
  });
  await sessaoSegura.evaluate();

  sessaoSegura.namespace.definirArmazenamentoSessao({
    setItemAsync: async (k, v) => storage.set(k, v),
    getItemAsync: async (k) => storage.get(k) ?? null,
    deleteItemAsync: async (k) => storage.delete(k),
  });

  const auth = new vm.SourceTextModule(ler('services', 'auth.js'), { context });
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
    auth: auth.namespace,
    sessaoSegura: sessaoSegura.namespace,
    responsavel: responsavel.namespace,
    chamadas,
    redirecionamentos,
    storage,
  };
}

test('entrar persiste sessao criptografada, restaurarSessao renova JWT expirado e sair revoga refresh token', async () => {
  const agora = Math.floor(Date.now() / 1000);
  const jwtValido = criarJwt({ role: 'GUARDIAN', expSegundos: agora + 3600 });
  const jwtExpirado = criarJwt({ role: 'GUARDIAN', expSegundos: agora - 120 });
  const jwtRenovado = criarJwt({ role: 'GUARDIAN', expSegundos: agora + 7200 });

  const { api, auth, sessaoSegura, responsavel, chamadas, storage } = await carregarSessao((req) => {
    if (req.url.endsWith('/auth/login')) {
      return {
        status: 200,
        body: { accessToken: jwtValido, refreshToken: 'rt-1', expiresIn: 3600 },
      };
    }
    if (req.url.endsWith('/auth/refresh')) {
      return {
        status: 200,
        body: { accessToken: jwtRenovado, refreshToken: 'rt-2', expiresIn: 7200 },
      };
    }
    return { status: 204, body: '' };
  });

  assert.equal(responsavel.tokenJwtExpirado(jwtValido), false);
  assert.equal(responsavel.tokenJwtExpirado(jwtExpirado), true);
  assert.equal(responsavel.tokenJwtExpirado('invalido'), true);

  // 1. Login salva access + refresh no storage seguro
  await auth.entrar('maria@exemplo.com', 'segura123');
  assert.equal(storage.get('safeway_access_token'), jwtValido);
  assert.equal(storage.get('safeway_refresh_token'), 'rt-1');

  // 2. Restauração com JWT ainda válido não chama /auth/refresh
  api.definirToken(null);
  const r1 = await auth.restaurarSessao();
  assert.equal(r1.autenticado, true);
  assert.equal(r1.role, 'GUARDIAN');
  assert.equal(api.obterToken(), jwtValido);
  assert.equal(chamadas.length, 1);

  // 3. Restauração com JWT expirado aciona POST /auth/refresh e rotaciona os tokens
  await sessaoSegura.salvarSessaoSegura({ accessToken: jwtExpirado, refreshToken: 'rt-1' });
  api.definirToken(null);
  const r2 = await auth.restaurarSessao();
  assert.equal(r2.autenticado, true);
  assert.equal(r2.role, 'GUARDIAN');
  assert.equal(api.obterToken(), jwtRenovado);
  assert.equal(storage.get('safeway_access_token'), jwtRenovado);
  assert.equal(storage.get('safeway_refresh_token'), 'rt-2');
  assert.equal(chamadas[1].url, 'http://localhost:8080/auth/refresh');
  assert.deepEqual(chamadas[1].body, { refreshToken: 'rt-1' });

  // 4. Logout limpa storage e revoga o refresh token no servidor
  auth.sair();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(api.obterToken(), null);
  assert.equal(storage.size, 0);
  assert.equal(chamadas[2].url, 'http://localhost:8080/auth/logout');
  assert.deepEqual(chamadas[2].body, { refreshToken: 'rt-2' });
});

test('apiCore renova sessao automaticamente em 401 e repete a requisicao com novo JWT', async () => {
  const agora = Math.floor(Date.now() / 1000);
  const jwtNovo = criarJwt({ role: 'DRIVER', expSegundos: agora + 3600 });

  const { api, sessaoSegura, chamadas, redirecionamentos } = await carregarSessao((req) => {
    if (req.url.endsWith('/auth/refresh')) {
      return { status: 200, body: { accessToken: jwtNovo, refreshToken: 'rt-rotacionado' } };
    }
    if (req.url.endsWith('/users/me')) {
      if (req.headers.Authorization === 'Bearer jwt-expirado') {
        return { status: 401, body: 'Unauthorized' };
      }
      return { status: 200, body: { id: 'u1', name: 'Carlos' } };
    }
    return { status: 200, body: {} };
  });

  api.definirToken('jwt-expirado');
  await sessaoSegura.salvarSessaoSegura({ accessToken: 'jwt-expirado', refreshToken: 'rt-inicial' });

  const perfil = await api.apiCore.get('/users/me');

  assert.equal(perfil.name, 'Carlos');
  assert.equal(api.obterToken(), jwtNovo);
  assert.deepEqual(redirecionamentos, []);
  assert.equal(chamadas.length, 3);
  assert.equal(chamadas[0].url, 'http://localhost:8080/users/me');
  assert.equal(chamadas[1].url, 'http://localhost:8080/auth/refresh');
  assert.equal(chamadas[2].url, 'http://localhost:8080/users/me');
  assert.equal(chamadas[2].headers.Authorization, `Bearer ${jwtNovo}`);
});
