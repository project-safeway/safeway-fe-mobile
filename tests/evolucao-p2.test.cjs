require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarModulosP2() {
  const context = vm.createContext({});
  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

  const colors = new vm.SourceTextModule(ler('constants', 'colors.js'), { context });
  await colors.link(() => {
    throw new Error('Import inesperado em colors.js');
  });
  await colors.evaluate();

  const constants = new vm.SourceTextModule(ler('utils', 'constants.js'), { context });
  await constants.link(() => {
    throw new Error('Import inesperado em constants.js');
  });
  await constants.evaluate();

  const formatters = new vm.SourceTextModule(ler('utils', 'formatters.js'), { context });
  await formatters.link(() => {
    throw new Error('Import inesperado em formatters.js');
  });
  await formatters.evaluate();

  const financeiro = new vm.SourceTextModule(ler('utils', 'financeiro.js'), { context });
  await financeiro.link((nome) => {
    if (nome === '../constants/colors') return colors;
    throw new Error(`Import inesperado em financeiro.js: ${nome}`);
  });
  await financeiro.evaluate();

  const filaOffline = new vm.SourceTextModule(ler('utils', 'filaOfflinePresencas.js'), { context });
  await filaOffline.link(() => {
    throw new Error('Import inesperado em filaOfflinePresencas.js');
  });
  await filaOffline.evaluate();

  const relatorios = new vm.SourceTextModule(ler('utils', 'relatorios.js'), { context });
  await relatorios.link((nome) => {
    if (nome === './financeiro') return financeiro;
    if (nome === './formatters') return formatters;
    if (nome === './constants') return constants;
    throw new Error(`Import inesperado em relatorios.js: ${nome}`);
  });
  await relatorios.evaluate();

  const lembretes = new vm.SourceTextModule(ler('utils', 'lembretes.js'), { context });
  await lembretes.link((nome) => {
    if (nome === './formatters') return formatters;
    if (nome === './financeiro') return financeiro;
    throw new Error(`Import inesperado em lembretes.js: ${nome}`);
  });
  await lembretes.evaluate();

  const lucratividade = new vm.SourceTextModule(ler('utils', 'lucratividade.js'), { context });
  await lucratividade.link((nome) => {
    if (nome === './financeiro') return financeiro;
    throw new Error(`Import inesperado em lucratividade.js: ${nome}`);
  });
  await lucratividade.evaluate();

  return {
    filaOffline: filaOffline.namespace,
    relatorios: relatorios.namespace,
    lembretes: lembretes.namespace,
    lucratividade: lucratividade.namespace,
  };
}

test('fila offline mescla pendencias por aluno, drena em lote e preserva itens em falha de rede', async () => {
  const { filaOffline } = await carregarModulosP2();

  let fila = [];
  fila = filaOffline.mesclarPendencia(fila, { chamadaId: 'c1', alunoId: 'a1', statusApi: 'PRESENT', atualizadoEm: 1 });
  fila = filaOffline.mesclarPendencia(fila, { chamadaId: 'c1', alunoId: 'a1', statusApi: 'DELIVERED', atualizadoEm: 2 });
  fila = filaOffline.mesclarPendencia(fila, { chamadaId: 'c1', alunoId: 'a2', statusApi: 'ABSENT', atualizadoEm: 3 });

  assert.equal(fila.length, 2);
  const grupos = filaOffline.agruparPendenciasPorChamada(fila);
  assert.deepEqual(JSON.parse(JSON.stringify(grupos)), [
    { chamadaId: 'c1', presencas: { a1: 'DELIVERED', a2: 'ABSENT' }, total: 2 },
  ]);

  const falhaRede = await filaOffline.drenarFilaOffline(fila, async () => {
    const err = new Error('Sem conexão');
    err.status = 0;
    throw err;
  });
  assert.equal(falhaRede.erroRede, true);
  assert.equal(falhaRede.restante.length, 2);

  const enviados = [];
  const sucesso = await filaOffline.drenarFilaOffline(fila, async (chamadaId, presencas) => {
    enviados.push({ chamadaId, presencas });
  });
  assert.equal(sucesso.erroRede, false);
  assert.equal(sucesso.sincronizados, 2);
  assert.equal(sucesso.restante.length, 0);
  assert.equal(enviados.length, 1);
});

test('relatorios gera CSV UTF-8 BOM e resumo textual de financeiro e frequencia', async () => {
  const { relatorios } = await carregarModulosP2();

  const csvFin = relatorios.gerarCsvFinanceiro({
    periodoLabel: 'Novembro de 2026',
    mensalidades: [
      { nomeAluno: 'Enzo; Silva', dataVencimento: '2026-11-10', valorMensalidade: 450, status: 'PAGO', dataPagamento: '2026-11-09', valorPago: 450 },
      { nomeAluno: 'Valentina', dataVencimento: '2026-11-12', valorMensalidade: 400, status: 'ATRASADO' },
    ],
    pagamentos: [{ dataPagamento: '2026-11-15', descricao: 'Gasolina Posto Shell', valorPagamento: 180.5 }],
  });
  assert.ok(csvFin.startsWith('\uFEFF'));
  assert.match(csvFin, /Receita Recebida;450,00/);
  assert.match(csvFin, /Saldo Liquido;269,50/);
  assert.match(csvFin, /"Enzo; Silva"/);
  assert.match(csvFin, /Combustível;Gasolina Posto Shell;180,50/);

  const csvFreq = relatorios.gerarCsvFrequencia({
    nomeItinerario: 'Rota Manhã',
    registros: [
      { data: '10/11/2026', horarioRegistro: '07:00', nomeAluno: 'Enzo', escola: 'Colégio Sol', sala: '3A', responsavel: 'Maria', statusPresenca: 'ENTREGUE', statusChamada: 'FINISHED' },
      { data: '11/11/2026', horarioRegistro: '07:00', nomeAluno: 'Enzo', escola: 'Colégio Sol', sala: '3A', responsavel: 'Maria', statusPresenca: 'AUSENTE', statusChamada: 'FINISHED' },
    ],
  });
  assert.ok(csvFreq.startsWith('\uFEFF'));
  assert.match(csvFreq, /Enzo;Colégio Sol;1;1;50%/);
});

test('lembretes classifica urgencia, resume alertas e valida payload', async () => {
  const { lembretes } = await carregarModulosP2();

  assert.equal(lembretes.classificarUrgenciaLembrete({ dueDate: '2026-11-28' }, '2026-11-30').nivel, 'vencido');
  assert.equal(lembretes.classificarUrgenciaLembrete({ dueDate: '2026-12-05' }, '2026-11-30').nivel, 'proximo');
  assert.equal(lembretes.classificarUrgenciaLembrete({ dueDate: '2027-03-01' }, '2026-11-30').nivel, 'em_dia');

  const resumo = lembretes.resumirLembretesUrgentes(
    [{ dueDate: '2026-11-20' }, { dueDate: '2026-12-10' }, { dueDate: '2027-05-01' }],
    '2026-11-30'
  );
  assert.equal(resumo.vencidos, 1);
  assert.equal(resumo.proximos, 1);
  assert.equal(resumo.resumo, '1 vencido • 1 vence em breve');

  assert.ok(lembretes.validarLembreteForm({ category: 'OIL_CHANGE', title: 'Troca', dueDate: '', dueMileage: '' }).dueDate);
  const payload = lembretes.montarPayloadLembrete({
    category: 'SCHOOL_INSPECTION',
    title: ' Vistoria DETRAN ',
    dueDate: '15/12/2026',
    dueMileage: '120000',
    recurrenceMonths: '6',
    notes: '  Semestral  ',
  });
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    category: 'SCHOOL_INSPECTION',
    title: 'Vistoria DETRAN',
    dueDate: '2026-12-15',
    dueMileage: 120000,
    recurrenceMonths: 6,
    notes: 'Semestral',
  });
});

test('lucratividade divide receita de alunos em multiplas rotas e rateia custos proporcionalmente', async () => {
  const { lucratividade } = await carregarModulosP2();

  const resultado = lucratividade.calcularLucratividadePorRota({
    rotas: [
      { id: 'r-ida', name: 'Manhã Ida', routeType: 'TO_SCHOOL', active: true },
      { id: 'r-volta', name: 'Manhã Volta', routeType: 'FROM_SCHOOL', active: true },
    ],
    paradasPorRota: {
      'r-ida': [
        { type: 'ALUNO', id: 'a1' },
        { type: 'ALUNO', id: 'a2' },
        { type: 'ESCOLA', id: 'e1' },
      ],
      'r-volta': [
        { type: 'ALUNO', id: 'a1' },
        { type: 'ALUNO', id: 'a3' },
      ],
    },
    mensalidades: [
      { alunoId: 'a1', valorMensalidade: 400, valorPago: 400, status: 'PAGO' },
      { alunoId: 'a2', valorMensalidade: 500, valorPago: 500, status: 'PAGO' },
      { alunoId: 'a3', valorMensalidade: 300, status: 'PENDENTE' },
    ],
    pagamentos: [
      { descricao: 'Gasolina Posto X', valorPagamento: 200 },
      { descricao: 'Troca de óleo', valorPagamento: 100 },
    ],
  });

  // a1 participa das 2 rotas (200 cada); a2 só ida (500); a3 só volta (pendente).
  // Total participações = 4 (2 por rota -> 50% dos custos = R$ 150 cada).
  const ida = resultado.rotasAnalisadas.find((r) => r.id === 'r-ida');
  const volta = resultado.rotasAnalisadas.find((r) => r.id === 'r-volta');

  assert.equal(ida.receitaRecebida, 700);
  assert.equal(ida.custoTotal, 150);
  assert.equal(ida.custoCombustivel, 100);
  assert.equal(ida.custoManutencao, 50);
  assert.equal(ida.margemLiquida, 550);

  assert.equal(volta.receitaRecebida, 200);
  assert.equal(volta.receitaPrevista, 500);
  assert.equal(volta.custoTotal, 150);
  assert.equal(volta.margemLiquida, 50);

  assert.equal(resultado.totais.receitaRecebida, 900);
  assert.equal(resultado.totais.custoTotal, 300);
  assert.equal(resultado.totais.margemLiquida, 600);
});
