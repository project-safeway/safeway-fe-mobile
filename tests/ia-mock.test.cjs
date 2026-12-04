require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarIaMock({ token = 'jwt-teste', respostas = {} } = {}) {
  const chamadas = [];
  const context = vm.createContext({
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {}, log: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({ url, method: opcoes.method, headers: opcoes.headers });
      const caminho = new URL(url).pathname;
      const resposta = respostas[caminho];
      if (!resposta) {
        return { ok: false, status: 404, text: async () => 'Not found' };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(resposta),
      };
    },
  });

  const ler = (...partes) => fs.readFileSync(path.join(__dirname, '..', ...partes), 'utf8');

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: { host: 'localhost' } } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: () => {} });
  }, { context });
  const colors = new vm.SyntheticModule(['colors'], function () {
    this.setExport('colors', {
      warning: '#1', success: '#2', successBg: '#3', error: '#4', errorBg: '#5',
      textMuted: '#6', borderLight: '#7', primary: '#8', chartBrown: '#9', primaryDark: '#a', chartLight: '#b',
    });
  }, { context });
  const expoFs = new vm.SyntheticModule(['File', 'Paths'], function () {
    this.setExport('File', class {});
    this.setExport('Paths', { cache: '/tmp' });
  }, { context });

  const modulos = new Map();
  async function avaliar(chave, caminhoRelativo, resolver) {
    if (modulos.has(chave)) return modulos.get(chave);
    const mod = new vm.SourceTextModule(ler(...caminhoRelativo), { context });
    await mod.link(resolver);
    await mod.evaluate();
    modulos.set(chave, mod);
    return mod;
  }

  const financeiro = await avaliar('financeiro', ['utils', 'financeiro.js'], (n) => {
    if (n === '../constants/colors') return colors;
    throw new Error(`Import inesperado em financeiro.js: ${n}`);
  });
  const formatters = await avaliar('formatters', ['utils', 'formatters.js'], () => {
    throw new Error('Import inesperado em formatters.js');
  });
  const mensagens = await avaliar('mensagens', ['utils', 'mensagens.js'], () => {
    throw new Error('Import inesperado em mensagens.js');
  });
  const rotaAtiva = await avaliar('rotaAtiva', ['utils', 'rotaAtiva.js'], () => {
    throw new Error('Import inesperado em rotaAtiva.js');
  });
  const mockData = await avaliar('mock', ['data', 'mock.js'], () => {
    throw new Error('Import inesperado em mock.js');
  });
  const api = await avaliar('api', ['services', 'api.js'], (n) => {
    if (n === 'expo-constants') return constants;
    if (n === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${n}`);
  });
  const alunos = await avaliar('alunos', ['services', 'alunos.js'], (n) => {
    if (n === './api') return api;
    throw new Error(`Import inesperado em alunos.js: ${n}`);
  });
  const usuario = await avaliar('usuario', ['services', 'usuario.js'], (n) => {
    if (n === './api') return api;
    if (n === 'expo-file-system') return expoFs;
    throw new Error(`Import inesperado em usuario.js: ${n}`);
  });
  const iaMock = await avaliar('iaMock', ['services', 'iaMock.js'], (n) => {
    if (n === '../utils/financeiro') return financeiro;
    if (n === '../utils/formatters') return formatters;
    if (n === '../utils/mensagens') return mensagens;
    if (n === '../utils/rotaAtiva') return rotaAtiva;
    if (n === '../data/mock') return mockData;
    if (n === './alunos') return alunos;
    if (n === './api') return api;
    if (n === './usuario') return usuario;
    throw new Error(`Import inesperado em iaMock.js: ${n}`);
  });

  api.namespace.definirToken(token);
  return { responderMock: iaMock.namespace.responderMock, chamadas };
}

test('iaMock resolve telefones de alunos UUID reais via GET /students/{id} e nome do motorista via GET /users/me', async () => {
  const enzoId = 'aaaaaaaa-0000-0000-0000-000000000001';
  const { responderMock, chamadas } = await carregarIaMock({
    respostas: {
      '/users/me': { id: 'u1', name: 'Carlos Silva' },
      [`/students/${enzoId}`]: {
        id: enzoId,
        name: 'Enzo Gabriel',
        guardians: [
          { id: 'g1', name: 'Carla Silva', primaryPhoneNumber: '(11) 99999-8888', active: true },
          { id: 'g2', name: 'Inativo', primaryPhoneNumber: '(11) 98888-7777', active: false },
        ],
      },
    },
  });

  const resposta = await responderMock(
    { conversaId: null, texto: 'Tô parado no trânsito', itinerarioId: 'r1', localizacao: null },
    {
      chamada: {
        nomeItinerario: 'Manhã',
        alunos: [{ id: enzoId, nome: 'Enzo Gabriel' }],
        presencas: { [enzoId]: 'PRESENTE' },
      },
      mensalidades: [],
      pagamentos: [],
      atrasoMs: 0,
    }
  );

  assert.equal(resposta.acoes.length, 1);
  assert.equal(resposta.acoes[0].tipo, 'ENVIAR_MENSAGEM_RESPONSAVEL');
  assert.equal(resposta.acoes[0].alunoId, enzoId);
  assert.equal(resposta.acoes[0].responsavelNome, 'Carla Silva');
  assert.equal(resposta.acoes[0].telefone, '5511999998888');
  assert.match(resposta.acoes[0].mensagem, /Aqui é o Carlos/);
  assert.ok(chamadas.some((c) => c.url.endsWith(`/students/${enzoId}`)));
  assert.ok(chamadas.some((c) => c.url.endsWith('/users/me')));
});

test('iaMock faz fallback para mockAlunosDetalhe quando nao ha sessao ativa', async () => {
  const { responderMock, chamadas } = await carregarIaMock({ token: null });

  const resposta = await responderMock(
    { conversaId: null, texto: 'Tô parado no trânsito', itinerarioId: '1', localizacao: null },
    {
      chamada: {
        nomeItinerario: 'Manhã',
        alunos: [{ id: 1, nome: 'Enzo Gabriel' }],
        presencas: { 1: 'PRESENTE' },
      },
      mensalidades: [],
      pagamentos: [],
      atrasoMs: 0,
    }
  );

  assert.equal(chamadas.length, 0);
  assert.equal(resposta.acoes.length, 1);
  assert.equal(resposta.acoes[0].tipo, 'ENVIAR_MENSAGEM_RESPONSAVEL');
  assert.ok(resposta.acoes[0].telefone.startsWith('55'));
});
