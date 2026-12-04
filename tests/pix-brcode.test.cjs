require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const qrcode = require('qrcode-generator');

async function carregarModulos() {
  const context = vm.createContext({});
  const ler = (pasta, arquivo) => fs.readFileSync(path.join(__dirname, '..', pasta, arquivo), 'utf8');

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

  return { pix: pixBrCode.namespace, cobranca: cobranca.namespace };
}

function parsearTlv(payload) {
  const campos = {};
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    const val = payload.slice(i + 4, i + 4 + len);
    campos[id] = val;
    i += 4 + len;
  }
  return campos;
}

test('calcularCrc16Ccitt bate com o vetor padrão 123456789 e exemplo oficial do Banco Central', async () => {
  const { pix } = await carregarModulos();

  assert.equal(pix.calcularCrc16Ccitt('123456789'), '29B1');

  // Exemplo estático oficial do Manual de Padrões para Iniciação do Pix (BCB)
  const exemploBcb =
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000' +
    '5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
  assert.equal(pix.validarCrcPixBrCode(exemploBcb), true);
  assert.equal(pix.validarCrcPixBrCode(`${exemploBcb.slice(0, -1)}0`), false);
});

test('normalizarChavePix trata e-mail, EVP, CPF/CNPJ formatados e telefone brasileiro', async () => {
  const { pix } = await carregarModulos();

  assert.equal(pix.normalizarChavePix('  Carlos@SafeWay.COM '), 'carlos@safeway.com');
  assert.equal(
    pix.normalizarChavePix('123E4567-E12B-12D1-A456-426655440000'),
    '123e4567-e12b-12d1-a456-426655440000'
  );
  assert.equal(pix.normalizarChavePix('123.456.789-01'), '12345678901');
  assert.equal(pix.normalizarChavePix('12.345.678/0001-99'), '12345678000199');
  assert.equal(pix.normalizarChavePix('(11) 98765-4321'), '+5511987654321');
  assert.equal(pix.normalizarChavePix('+55 (11) 98765-4321'), '+5511987654321');
  assert.equal(pix.normalizarChavePix('12345678901'), '12345678901');
  assert.equal(pix.normalizarChavePix('   '), '');
});

test('gerarPixBrCode produz TLV EMV completo, ASCII, com CRC valido e respeita limite de 99 chars no campo 26', async () => {
  const { pix } = await carregarModulos();

  const brCode = pix.gerarPixBrCode({
    chave: 'carlos@safeway.com',
    valor: 450.5,
    nomeRecebedor: 'José Antônio da Conceição Filho',
    cidade: 'São Paulo',
    descricao: 'Mensalidade Enzo 11/2026',
    txid: 'SW-2026-11-ENZO',
  });

  assert.ok(brCode);
  assert.equal(pix.validarCrcPixBrCode(brCode), true);

  const campos = parsearTlv(brCode);
  assert.equal(campos['00'], '01');
  assert.equal(campos['52'], '0000');
  assert.equal(campos['53'], '986');
  assert.equal(campos['54'], '450.50');
  assert.equal(campos['58'], 'BR');
  assert.equal(campos['59'], 'JOSE ANTONIO DA CONCEICAO');
  assert.ok(campos['59'].length <= 25);
  assert.equal(campos['60'], 'SAO PAULO');

  const contaPix = parsearTlv(campos['26']);
  assert.equal(contaPix['00'], 'br.gov.bcb.pix');
  assert.equal(contaPix['01'], 'carlos@safeway.com');
  assert.equal(contaPix['02'], 'Mensalidade Enzo 11/2026');
  assert.ok(campos['26'].length <= 99);

  const adicional = parsearTlv(campos['62']);
  assert.equal(adicional['05'], 'SW202611ENZO');

  // Chave longa + descrição longa nunca estoura os 99 caracteres do campo 26
  const brCodeChaveLonga = pix.gerarPixBrCode({
    chave: 'a'.repeat(70) + '@x.com',
    valor: 300,
    descricao: 'Descricao muito longa que nao cabe inteira dentro do campo 26',
  });
  assert.equal(pix.validarCrcPixBrCode(brCodeChaveLonga), true);
  assert.ok(parsearTlv(brCodeChaveLonga)['26'].length <= 99);

  // Sem chave retorna null; sem valor omite campo 54
  assert.equal(pix.gerarPixBrCode({ chave: '' }), null);
  const semValor = pix.gerarPixBrCode({ chave: 'carlos@safeway.com' });
  assert.equal(parsearTlv(semValor)['54'], undefined);
  assert.equal(parsearTlv(parsearTlv(semValor)['62'])['05'], '***');
});

test('gerarPixMensalidade integra com cobranca e gera payload encodavel em QR Code', async () => {
  const { pix, cobranca } = await carregarModulos();

  const brCode = cobranca.gerarPixMensalidade({
    mensalidadeId: '550e8400-e29b-41d4-a716-446655440000',
    nomeAluno: 'Enzo Silva',
    valorMensalidade: 450,
    dataVencimento: '2026-11-10',
    chavePix: 'carlos@safeway.com',
    nomeMotorista: 'Carlos Eduardo',
  });

  assert.equal(pix.validarCrcPixBrCode(brCode), true);
  assert.ok(brCode.includes('450.00'));
  assert.ok(brCode.includes('CARLOS EDUARDO'));

  // Garante que o QR Code SVG gera matriz válida sem exceções
  const qr = qrcode(0, 'M');
  qr.addData(brCode, 'Byte');
  qr.make();
  assert.ok(qr.getModuleCount() >= 29);

  const msg = cobranca.montarMensagemCobranca({
    mensalidadeId: '550e8400-e29b-41d4-a716-446655440000',
    nomeAluno: 'Enzo Silva',
    nomeResponsavel: 'Maria Silva',
    valorMensalidade: 450,
    dataVencimento: '2026-11-10',
    status: 'PENDENTE',
    chavePix: 'carlos@safeway.com',
    nomeMotorista: 'Carlos Eduardo',
  });

  assert.ok(msg.includes('Pix Copia e Cola'));
  assert.ok(msg.includes(`\n${brCode}\n`));
  assert.ok(msg.includes('\ncarlos@safeway.com\n'));
});
