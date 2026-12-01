const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarResponsavel() {
  const chamadas = [];
  const context = vm.createContext({
    Buffer,
    atob,
    FormData,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: () => {} },
    fetch: async (url, opcoes) => {
      chamadas.push({
        url,
        method: opcoes.method,
        body: opcoes.body ? JSON.parse(opcoes.body) : undefined,
        headers: opcoes.headers,
      });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify([]),
      };
    },
  });

  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

  const colors = new vm.SourceTextModule(ler('constants', 'colors.js'), { context });
  await colors.link(() => {
    throw new Error('Import inesperado em colors.js');
  });
  await colors.evaluate();

  const utilsResp = new vm.SourceTextModule(ler('utils', 'responsavel.js'), { context });
  await utilsResp.link((nome) => {
    if (nome === '../constants/colors') return colors;
    throw new Error(`Import inesperado em responsavel.js: ${nome}`);
  });
  await utilsResp.evaluate();

  const constants = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', { expoConfig: { extra: { api: { host: 'localhost' } } } });
  }, { context });
  const router = new vm.SyntheticModule(['router'], function () {
    this.setExport('router', { replace: () => {} });
  }, { context });

  const api = new vm.SourceTextModule(ler('services', 'api.js'), { context });
  await api.link((nome) => {
    if (nome === 'expo-constants') return constants;
    if (nome === 'expo-router') return router;
    throw new Error(`Import inesperado em api.js: ${nome}`);
  });
  await api.evaluate();

  const paginacao = new vm.SourceTextModule(ler('utils', 'paginacao.js'), { context });
  await paginacao.link(() => {
    throw new Error('Import inesperado em paginacao.js');
  });
  await paginacao.evaluate();

  const svcResp = new vm.SourceTextModule(ler('services', 'responsavel.js'), { context });
  await svcResp.link((nome) => {
    if (nome === './api') return api;
    if (nome === '../utils/paginacao') return paginacao;
    throw new Error(`Import inesperado em services/responsavel.js: ${nome}`);
  });
  await svcResp.evaluate();

  api.namespace.definirToken('jwt-teste');
  return { utils: utilsResp.namespace, service: svcResp.namespace, chamadas };
}

test('rotaInicialPorPerfil e extrairRoleDoJwt direcionam GUARDIAN e DRIVER corretamente', async () => {
  const { utils } = await carregarResponsavel();

  assert.equal(utils.rotaInicialPorPerfil('GUARDIAN'), '/(responsavel)');
  assert.equal(utils.rotaInicialPorPerfil('guardian'), '/(responsavel)');
  assert.equal(utils.rotaInicialPorPerfil('DRIVER'), '/(app)');
  assert.equal(utils.rotaInicialPorPerfil(null), '/(app)');

  const payload = Buffer.from(JSON.stringify({ sub: 'u1', role: 'GUARDIAN' })).toString('base64url');
  const fakeJwt = `eyJhbGciOiJSUzI1NiJ9.${payload}.sig`;
  assert.equal(utils.extrairRoleDoJwt(fakeJwt), 'GUARDIAN');
  assert.equal(utils.extrairRoleDoJwt('invalido'), null);
});

test('infoStatusViagemHoje e filtrarParadasSemFaltantes preservam escolas e alunos ativos', async () => {
  const { utils } = await carregarResponsavel();

  assert.equal(utils.infoStatusViagemHoje('PRESENT').rotulo, 'Embarcou na van');
  assert.equal(utils.infoStatusViagemHoje('DELIVERED').rotulo, 'Entregue com segurança');
  assert.equal(utils.infoStatusViagemHoje('ABSENT').rotulo, 'Não vai hoje (Ausente)');
  assert.equal(utils.infoStatusViagemHoje('DESCONHECIDO').rotulo, 'Aguardando embarque');

  const paradas = [
    { key: 'aluno-a1', tipo: 'aluno', id: 'a1', nome: 'Enzo' },
    { key: 'aluno-a2', tipo: 'aluno', id: 'a2', nome: 'Valentina' },
    { key: 'escola-e1', tipo: 'escola', id: 'e1', nome: 'Colégio Sol' },
  ];
  const filtradas = utils.filtrarParadasSemFaltantes(paradas, [{ studentId: 'a1' }]);
  assert.deepEqual(
    filtradas.map((p) => p.key),
    ['aluno-a2', 'escola-e1']
  );
});

test('services/responsavel chama endpoints corretos da core-api e financial-api', async () => {
  const { service, chamadas } = await carregarResponsavel();

  await service.listarMeusFilhos();
  await service.avisarFaltaFilho('a1', { absenceDate: '2026-12-01', reason: 'Consulta' });
  await service.listarMensalidadesFilhos();
  await service.listarFaltasDaRota('r1', '2026-12-01');
  await service.criarConviteResponsavel({ studentId: 'a1' });
  await service.consultarConvitePublico('tok-123');

  assert.equal(chamadas[0].url, 'http://localhost:8080/guardian-portal/students');
  assert.equal(chamadas[1].method, 'POST');
  assert.equal(chamadas[1].url, 'http://localhost:8080/guardian-portal/students/a1/absences');
  assert.equal(chamadas[2].url, 'http://localhost:8081/api/v1/guardian/mensalidades');
  assert.equal(chamadas[3].url, 'http://localhost:8080/routes/r1/absences?date=2026-12-01');
  assert.equal(chamadas[4].url, 'http://localhost:8080/guardian-invitations');
  assert.equal(chamadas[4].body.type, 'STUDENT_SPECIFIC');
  assert.equal(chamadas[5].url, 'http://localhost:8080/guardian-invitations/public/tok-123');
  assert.equal(chamadas[5].headers.Authorization, undefined);
});

test('deep link de convite monta URL, extrai token de vários formatos e inclui fallback na mensagem', async () => {
  const { utils } = await carregarResponsavel();

  assert.equal(utils.montarLinkConvite('abc-123'), 'safeway://convite?token=abc-123');
  assert.equal(utils.montarLinkConvite('  tok+1/2  '), 'safeway://convite?token=tok%2B1%2F2');
  assert.equal(utils.montarLinkConvite('   '), null);

  assert.equal(utils.extrairTokenConvite('abc-123'), 'abc-123');
  assert.equal(utils.extrairTokenConvite(['abc-123', 'outro']), 'abc-123');
  assert.equal(utils.extrairTokenConvite('safeway://convite?token=abc-123'), 'abc-123');
  assert.equal(utils.extrairTokenConvite('safeway://convite?foo=1&token=tok%2B1%2F2#secao'), 'tok+1/2');
  assert.equal(utils.extrairTokenConvite('   '), '');
  assert.equal(utils.extrairTokenConvite(undefined), '');

  const msgAluno = utils.montarMensagemConvite({ nomeAluno: 'Enzo Silva', token: 'tok-999' });
  assert.match(msgAluno, /Enzo Silva/);
  assert.match(msgAluno, /safeway:\/\/convite\?token=tok-999/);
  assert.match(msgAluno, /\ntok-999$/);

  const msgGenerica = utils.montarMensagemConvite({ token: 'gen-001' });
  assert.match(msgGenerica, /acompanhar a van escolar,/);
  assert.match(msgGenerica, /safeway:\/\/convite\?token=gen-001/);
});
