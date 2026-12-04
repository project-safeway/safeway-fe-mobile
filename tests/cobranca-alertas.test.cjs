require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarModulos() {
  const context = vm.createContext({});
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

  const pixBrCode = new vm.SourceTextModule(ler('utils', 'pixBrCode.js'), { context });
  await pixBrCode.link(() => {
    throw new Error('Import inesperado em pixBrCode.js');
  });
  await pixBrCode.evaluate();

  const cobranca = new vm.SourceTextModule(ler('utils', 'cobranca.js'), { context });
  await cobranca.link((nome) => {
    if (nome === './formatters') return formatters;
    if (nome === './mensagens') return mensagens;
    if (nome === './pixBrCode') return pixBrCode;
    throw new Error(`Import inesperado em cobranca.js: ${nome}`);
  });
  await cobranca.evaluate();

  const financeiro = new vm.SourceTextModule(ler('utils', 'financeiro.js'), { context });
  await financeiro.link((nome) => {
    if (nome === '../constants/colors') return colors;
    throw new Error(`Import inesperado em financeiro.js: ${nome}`);
  });
  await financeiro.evaluate();

  return { cobranca: cobranca.namespace, financeiro: financeiro.namespace };
}

test('selecionarResponsavelCobranca prioriza responsavel ativo com telefone valido', async () => {
  const { cobranca } = await carregarModulos();

  const escolhido = cobranca.selecionarResponsavelCobranca([
    { name: 'Inativo', primaryPhoneNumber: '11999998888', active: false },
    { name: 'Sem Telefone', primaryPhoneNumber: '123', active: true },
    { name: 'Maria Silva', primaryPhoneNumber: '', secondaryPhoneNumber: '(11) 98765-4321', active: true },
  ]);

  assert.deepEqual(JSON.parse(JSON.stringify(escolhido)), {
    nome: 'Maria Silva',
    telefone: '5511987654321',
  });
});

test('montarMensagemCobranca e link WhatsApp incluem valor, vencimento e chave Pix pronta para copiar', async () => {
  const { cobranca } = await carregarModulos();

  const msgAtrasada = cobranca.montarMensagemCobranca({
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
    valorMensalidade: 450,
    dataVencimento: '2026-11-10',
    status: 'ATRASADO',
    chavePix: 'carlos@safeway.com',
    nomeMotorista: 'Carlos',
  });

  assert.match(msgAtrasada, /Olá, Maria!/);
  assert.match(msgAtrasada, /Enzo Silva/);
  assert.match(msgAtrasada, /450,00/);
  assert.match(msgAtrasada, /10\/11\/2026/);
  assert.match(msgAtrasada, /em atraso/);
  assert.match(msgAtrasada, /\ncarlos@safeway\.com\n/);
  assert.match(msgAtrasada, /— Carlos$/);

  const msgSemPix = cobranca.montarMensagemCobranca({
    nomeAluno: 'Enzo Silva',
    valorMensalidade: 450,
    dataVencimento: '2026-11-30',
    status: 'PENDENTE',
    chavePix: '',
  });
  assert.ok(!msgSemPix.includes('Pix'));

  const link = cobranca.montarLinkCobrancaWhatsApp({
    telefone: '(11) 98765-4321',
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
    valorMensalidade: 450,
    dataVencimento: '2026-11-10',
    status: 'ATRASADO',
    chavePix: 'carlos@safeway.com',
  });
  assert.ok(link.startsWith('https://wa.me/5511987654321?text='));
  assert.equal(cobranca.montarLinkCobrancaWhatsApp({ telefone: '', nomeAluno: 'Enzo' }), null);
});

test('resumirAlertasFinanceiros contabiliza vencendo hoje, em atraso e ignora pagas/canceladas', async () => {
  const { financeiro } = await carregarModulos();

  const resumoMisto = financeiro.resumirAlertasFinanceiros(
    [
      { status: 'PENDENTE', dataVencimento: '2026-11-30', valorMensalidade: 400 },
      { status: 'PENDENTE', dataVencimento: '2026-11-30', valorMensalidade: 350 },
      { status: 'ATRASADO', dataVencimento: '2026-11-10', valorMensalidade: 500 },
      { status: 'PENDENTE', dataVencimento: '2026-11-25', valorMensalidade: 300 },
      { status: 'PENDENTE', dataVencimento: '2026-12-05', valorMensalidade: 450 },
      { status: 'PAGO', dataVencimento: '2026-11-30', valorMensalidade: 400 },
      { status: 'CANCELADO', dataVencimento: '2026-11-10', valorMensalidade: 400 },
    ],
    '2026-11-30'
  );

  assert.equal(resumoMisto.vencemHoje, 2);
  assert.equal(resumoMisto.emAtraso, 2);
  assert.equal(resumoMisto.totalAlertas, 4);
  assert.equal(resumoMisto.valorTotal, 1550);
  assert.equal(resumoMisto.resumo, '2 mensalidades vencem hoje • 2 em atraso');
  assert.deepEqual(JSON.parse(JSON.stringify(resumoMisto.filtroPadrao)), {
    status: 'PENDENTE,ATRASADO',
    periodo: 'todos',
  });

  const soHoje = financeiro.resumirAlertasFinanceiros(
    [{ status: 'PENDENTE', dataVencimento: '2026-11-30', valorMensalidade: 400 }],
    '2026-11-30'
  );
  assert.equal(soHoje.resumo, '1 mensalidade vence hoje');
  assert.deepEqual(JSON.parse(JSON.stringify(soHoje.filtroPadrao)), {
    status: 'PENDENTE',
    periodo: 'hoje',
  });

  const soAtraso = financeiro.resumirAlertasFinanceiros(
    [{ status: 'ATRASADO', dataVencimento: '2026-11-10', valorMensalidade: 400 }],
    '2026-11-30'
  );
  assert.equal(soAtraso.resumo, '1 mensalidade em atraso');
  assert.deepEqual(JSON.parse(JSON.stringify(soAtraso.filtroPadrao)), {
    status: 'ATRASADO',
    periodo: 'todos',
  });

  const vazio = financeiro.resumirAlertasFinanceiros(
    [{ status: 'PAGO', dataVencimento: '2026-11-30', valorMensalidade: 400 }],
    '2026-11-30'
  );
  assert.equal(vazio.totalAlertas, 0);
  assert.equal(vazio.resumo, null);
});
