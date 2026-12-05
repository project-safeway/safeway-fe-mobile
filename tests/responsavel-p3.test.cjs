require('./helpers/i18n.cjs');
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

test('convite GENERIC exige endereco no aceite e endpoints de aprovacao respeitam contrato da core-api', async () => {
  const { utils, service, chamadas } = await carregarResponsavel();

  // STUDENT_SPECIFIC não exige endereço
  const errosEspecifico = utils.validarAceiteConvite({
    tipoConvite: 'STUDENT_SPECIFIC',
    nome: 'Maria Silva',
    email: 'maria@exemplo.com',
    telefone: '(11) 98765-4321',
    senha: 'segura123',
  });
  assert.deepEqual(JSON.parse(JSON.stringify(errosEspecifico)), {});

  const payloadEspecifico = utils.montarPayloadAceiteConvite({
    tipoConvite: 'STUDENT_SPECIFIC',
    nome: 'Maria Silva',
    email: 'maria@exemplo.com',
    telefone: '(11) 98765-4321',
    senha: 'segura123',
  });
  assert.equal(payloadEspecifico.address, undefined);

  // GENERIC exige endereço completo
  const errosGenericoSemEndereco = utils.validarAceiteConvite({
    tipoConvite: 'GENERIC',
    nome: 'Maria Silva',
    email: 'maria@exemplo.com',
    telefone: '(11) 98765-4321',
    senha: 'segura123',
    endereco: utils.criarEnderecoConviteVazio(),
  });
  assert.ok(errosGenericoSemEndereco.cep);
  assert.ok(errosGenericoSemEndereco.logradouro);
  assert.ok(errosGenericoSemEndereco.numero);
  assert.ok(errosGenericoSemEndereco.bairro);
  assert.ok(errosGenericoSemEndereco.cidade);
  assert.ok(errosGenericoSemEndereco.uf);

  const payloadGenerico = utils.montarPayloadAceiteConvite({
    tipoConvite: 'GENERIC',
    nome: 'Maria Silva',
    email: 'maria@exemplo.com',
    telefone: '(11) 98765-4321',
    senha: 'segura123',
    endereco: {
      cep: '01310-100',
      logradouro: 'Av. Paulista',
      numero: '1000',
      complemento: 'Apto 12',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'sp',
    },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(payloadGenerico.address)), {
    street: 'Av. Paulista',
    number: '1000',
    additionalDetails: 'Apto 12',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    federalUnit: 'SP',
    zipCode: '01310100',
    type: 'Residential',
    principal: true,
  });

  // Validação e deduplicação da aprovação
  const vazio = utils.montarPayloadAprovacaoConvite({ studentIds: [] });
  assert.ok(vazio.erro);
  assert.equal(vazio.payload, null);

  const aprovado = utils.montarPayloadAprovacaoConvite({
    studentIds: ['s1', 's1', 's2'],
    preRegistrationGuardianId: 'g-pre-1',
  });
  assert.equal(aprovado.erro, null);
  assert.deepEqual(JSON.parse(JSON.stringify(aprovado.payload)), {
    studentIds: ['s1', 's2'],
    preRegistrationGuardianId: 'g-pre-1',
  });

  // Endpoints de convite genérico e aprovação
  await service.criarConviteGenerico();
  await service.listarConvitesPendentes();
  await service.aprovarConvitePendente('inv-1', aprovado.payload);
  await service.cancelarConvite('inv-2');

  assert.equal(chamadas[0].method, 'POST');
  assert.equal(chamadas[0].url, 'http://localhost:8080/guardian-invitations');
  assert.deepEqual(chamadas[0].body, { type: 'GENERIC' });
  assert.equal(chamadas[1].method, 'GET');
  assert.equal(chamadas[1].url, 'http://localhost:8080/guardian-invitations/pending');
  assert.equal(chamadas[2].method, 'POST');
  assert.equal(chamadas[2].url, 'http://localhost:8080/guardian-invitations/inv-1/approve');
  assert.deepEqual(chamadas[2].body, {
    studentIds: ['s1', 's2'],
    preRegistrationGuardianId: 'g-pre-1',
  });
  assert.equal(chamadas[3].method, 'DELETE');
  assert.equal(chamadas[3].url, 'http://localhost:8080/guardian-invitations/inv-2');
});

test('listarMensalidadesFilhosPaginadas envia ano, page e size e opcoesAnosMensalidade gera anos decrescentes', async () => {
  const { utils, service, chamadas } = await carregarResponsavel();

  assert.deepEqual(JSON.parse(JSON.stringify(utils.opcoesAnosMensalidade(2026, 4))), [2026, 2025, 2024, 2023]);
  assert.deepEqual(JSON.parse(JSON.stringify(utils.opcoesAnosMensalidade(2026, 1))), [2026]);

  const pag1 = await service.listarMensalidadesFilhosPaginadas({ ano: 2025, page: 1, size: 15 });
  assert.equal(chamadas[0].url, 'http://localhost:8081/api/v1/guardian/mensalidades?page=1&size=15&ano=2025');
  assert.deepEqual(JSON.parse(JSON.stringify(pag1.itens)), []);
  assert.equal(pag1.temMais, false);

  await service.listarMensalidadesFilhosPaginadas({ alunoId: 'a1', page: 0, size: 20 });
  assert.equal(chamadas[1].url, 'http://localhost:8081/api/v1/guardian/mensalidades?page=0&size=20&alunoId=a1');
});

test('formatarDistanciaCurta e formatarEtaVan exibem distancia e tempo estimado ao vivo', async () => {
  const { utils } = await carregarResponsavel();

  assert.equal(utils.formatarDistanciaCurta(420), '420 m');
  assert.equal(utils.formatarDistanciaCurta(1460), '1,5 km');
  assert.equal(utils.formatarDistanciaCurta(null), null);

  assert.equal(
    utils.formatarEtaVan({ vanEtaMinutes: 4, vanDistanceMeters: 1200, todayStatus: 'WAITING' }),
    'Van a caminho • ~4 min (1,2 km)'
  );
  assert.equal(
    utils.formatarEtaVan({ vanEtaMinutes: 6, vanDistanceMeters: 850, todayStatus: 'PRESENT' }),
    'Em trajeto • ~6 min (850 m)'
  );
  assert.equal(utils.formatarEtaVan({ todayStatus: 'WAITING' }), 'Van a caminho ao vivo');

  assert.equal(
    utils.formatarEtaVan({
      vanEtaMinutes: 5,
      vanDistanceMeters: 1000,
      todayStatus: 'WAITING',
      todayRouteType: 'TO_SCHOOL',
    }),
    'Van a caminho de casa • ~5 min (1,0 km)'
  );
  assert.equal(
    utils.formatarEtaVan({
      vanEtaMinutes: 8,
      vanDistanceMeters: 2400,
      todayStatus: 'PRESENT',
      todayRouteType: 'TO_SCHOOL',
    }),
    'A caminho da escola • ~8 min (2,4 km)'
  );
  assert.equal(
    utils.formatarEtaVan({
      vanEtaMinutes: 3,
      vanDistanceMeters: 600,
      todayStatus: 'WAITING',
      todayRouteType: 'FROM_SCHOOL',
    }),
    'Van a caminho da escola • ~3 min (600 m)'
  );
  assert.equal(
    utils.formatarEtaVan({
      vanEtaMinutes: 7,
      vanDistanceMeters: 1800,
      todayStatus: 'PRESENT',
      todayRouteType: 'FROM_SCHOOL',
    }),
    'A caminho de casa • ~7 min (1,8 km)'
  );
});

test('deveExibirMapaAoVivo acompanha ida, embarque e trajeto completo ate marcar como entregue', async () => {
  const { utils } = await carregarResponsavel();
  const base = {
    homeLatitude: -23.5489,
    homeLongitude: -46.6388,
    schoolLatitude: -23.5614,
    schoolLongitude: -46.6558,
    todayRouteType: 'TO_SCHOOL',
  };

  assert.equal(utils.deveExibirMapaAoVivo({ ...base, todayStatus: 'WAITING' }), false);

  // Rota iniciada, mas ainda existem outras crianças antes do filho -> mapa bloqueado!
  const aguardandoNaFila = {
    ...base,
    todayStatus: 'WAITING',
    todayAttendanceStatus: 'IN_PROGRESS',
    liveTrackingAllowed: false,
    stopsBeforeStudent: 2,
  };
  assert.equal(utils.deveExibirMapaAoVivo(aguardandoNaFila), false);
  assert.equal(utils.aguardandoVezNaRota(aguardandoNaFila), true);

  // Filho virou o próximo embarque -> mapa liberado!
  const proximoEmbarque = {
    ...base,
    todayStatus: 'WAITING',
    todayAttendanceStatus: 'IN_PROGRESS',
    liveTrackingAllowed: true,
    stopsBeforeStudent: 0,
  };
  assert.equal(utils.deveExibirMapaAoVivo(proximoEmbarque), true);
  assert.equal(utils.aguardandoVezNaRota(proximoEmbarque), false);

  // Filho embarcou (PRESENT) -> mapa continua liberado até chegar na escola!
  assert.equal(
    utils.deveExibirMapaAoVivo({
      ...base,
      todayStatus: 'PRESENT',
      todayAttendanceStatus: 'IN_PROGRESS',
      liveTrackingAllowed: true,
      vanLatitude: -23.553,
      vanLongitude: -46.645,
      vanUpdatedAt: '2026-12-04T10:15:00Z',
    }),
    true
  );

  assert.equal(
    utils.deveExibirMapaAoVivo({
      ...base,
      todayStatus: 'PRESENT',
      todayAttendanceStatus: 'IN_PROGRESS',
    }),
    true
  );

  assert.equal(
    utils.deveExibirMapaAoVivo({
      ...base,
      todayStatus: 'DELIVERED',
      todayAttendanceStatus: 'IN_PROGRESS',
      vanLatitude: -23.5614,
      vanLongitude: -46.6558,
      vanUpdatedAt: '2026-12-04T10:30:00Z',
    }),
    false
  );

  assert.equal(
    utils.deveExibirMapaAoVivo({
      ...base,
      todayStatus: 'ABSENT',
      todayAttendanceStatus: 'IN_PROGRESS',
      vanUpdatedAt: '2026-12-04T10:15:00Z',
    }),
    false
  );
});

test('montarTrajetoResponsavel e linkMapaTrajetoResponsavel montam origem, destino e direcoes corretamente', async () => {
  const { utils } = await carregarResponsavel();

  const idaEmbarcado = utils.montarTrajetoResponsavel({
    todayRouteType: 'TO_SCHOOL',
    todayStatus: 'PRESENT',
    vanLatitude: -23.553,
    vanLongitude: -46.645,
    homeLatitude: -23.5489,
    homeLongitude: -46.6388,
    schoolLatitude: -23.5614,
    schoolLongitude: -46.6558,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(idaEmbarcado.origem)), { latitude: -23.5489, longitude: -46.6388 });
  assert.deepEqual(JSON.parse(JSON.stringify(idaEmbarcado.destino)), { latitude: -23.5614, longitude: -46.6558 });
  assert.deepEqual(JSON.parse(JSON.stringify(idaEmbarcado.proximoDestino)), { latitude: -23.5614, longitude: -46.6558 });
  assert.equal(idaEmbarcado.pontosMapa.length, 3);
  assert.equal(
    utils.linkMapaTrajetoResponsavel(idaEmbarcado),
    'https://www.google.com/maps/dir/?api=1&origin=-23.553000,-46.645000&destination=-23.561400,-46.655800&travelmode=driving'
  );

  const voltaAguardando = utils.montarTrajetoResponsavel({
    todayRouteType: 'FROM_SCHOOL',
    todayStatus: 'WAITING',
    homeLatitude: -23.5489,
    homeLongitude: -46.6388,
    schoolLatitude: -23.5614,
    schoolLongitude: -46.6558,
  });
  assert.equal(voltaAguardando.ehVolta, true);
  assert.deepEqual(JSON.parse(JSON.stringify(voltaAguardando.origem)), { latitude: -23.5614, longitude: -46.6558 });
  assert.deepEqual(JSON.parse(JSON.stringify(voltaAguardando.destino)), { latitude: -23.5489, longitude: -46.6388 });
  assert.deepEqual(JSON.parse(JSON.stringify(voltaAguardando.proximoDestino)), { latitude: -23.5614, longitude: -46.6558 });

  const soVan = utils.montarTrajetoResponsavel({
    todayStatus: 'PRESENT',
    vanLatitude: -23.553,
    vanLongitude: -46.645,
  });
  assert.equal(utils.linkMapaTrajetoResponsavel(soVan), 'https://www.google.com/maps?q=-23.553000,-46.645000');
});
