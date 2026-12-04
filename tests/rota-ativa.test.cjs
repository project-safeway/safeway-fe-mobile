require('./helpers/i18n.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function carregarRotaAtiva() {
  const context = vm.createContext({});
  const mod = new vm.SourceTextModule(
    fs.readFileSync(path.join(__dirname, '..', 'utils', 'rotaAtiva.js'), 'utf8'),
    { context }
  );
  await mod.link(() => {
    throw new Error('Import inesperado em rotaAtiva.js');
  });
  await mod.evaluate();
  return mod.namespace;
}

test('deveExibirBarraRotaAtiva oculta sem chamada, na tela da rota, no assistente e com teclado', async () => {
  const { deveExibirBarraRotaAtiva } = await carregarRotaAtiva();
  const chamada = { id: 'c1', itinerarioId: 'r1' };

  assert.equal(deveExibirBarraRotaAtiva(null, '/'), false);
  assert.equal(deveExibirBarraRotaAtiva(chamada, '/itinerarios/rota/r1'), false);
  assert.equal(deveExibirBarraRotaAtiva(chamada, '/assistente'), false);
  assert.equal(deveExibirBarraRotaAtiva(chamada, '/', true), false);

  assert.equal(deveExibirBarraRotaAtiva(chamada, '/'), true);
  assert.equal(deveExibirBarraRotaAtiva(chamada, '/financeiro/mensalidades'), true);
  assert.equal(deveExibirBarraRotaAtiva(chamada, '/itinerarios'), true);
});

test('formatarTempoDecorrido formata MM:SS, H:MM:SS e protege entradas invalidas ou futuras', async () => {
  const { formatarTempoDecorrido } = await carregarRotaAtiva();
  const base = Date.parse('2026-11-30T07:00:00Z');

  assert.equal(formatarTempoDecorrido('2026-11-30T07:00:00Z', base + 95 * 1000), '01:35');
  assert.equal(formatarTempoDecorrido('2026-11-30T07:00:00Z', base + (3600 + 305) * 1000), '1:05:05');
  assert.equal(formatarTempoDecorrido('2026-11-30T07:10:00Z', base), '00:00');
  assert.equal(formatarTempoDecorrido('invalido', base), '00:00');
  assert.equal(formatarTempoDecorrido(null, base), '00:00');
});

test('proximoAlunoDaChamada e resumoProgressoChamada acompanham embarque, entrega e conclusao', async () => {
  const { proximoAlunoDaChamada, resumoProgressoChamada, alunosAindaNaVan } = await carregarRotaAtiva();
  const alunos = [
    { id: 'a1', nome: 'Enzo Silva' },
    { id: 'a2', nome: 'Valentina Souza' },
    { id: 'a3', nome: 'Lucas Lima' },
  ];

  const emEmbarque = {
    alunos,
    presencas: { a1: 'PRESENTE', a2: 'AUSENTE', a3: 'AUSENTE' },
    marcados: { a1: true },
  };
  assert.equal(proximoAlunoDaChamada(emEmbarque).rotulo, 'Próximo: Valentina Souza');
  assert.equal(resumoProgressoChamada(emEmbarque).texto, '1/3 embarcados • faltam 2');
  assert.deepEqual(
    alunosAindaNaVan(emEmbarque).map((a) => a.id),
    ['a1']
  );

  const emEntrega = {
    alunos,
    presencas: { a1: 'ENTREGUE', a2: 'PRESENTE', a3: 'AUSENTE' },
    marcados: { a1: true, a2: true, a3: true },
  };
  assert.equal(proximoAlunoDaChamada(emEntrega).rotulo, 'Entregar: Valentina Souza');
  assert.equal(resumoProgressoChamada(emEntrega).texto, '1 na van • 1/3 entregues');
  assert.deepEqual(
    alunosAindaNaVan(emEntrega).map((a) => a.id),
    ['a2']
  );

  const concluida = {
    alunos,
    presencas: { a1: 'ENTREGUE', a2: 'ENTREGUE', a3: 'AUSENTE' },
    marcados: { a1: true, a2: true, a3: true },
  };
  assert.equal(proximoAlunoDaChamada(concluida).tipo, 'concluido');
  assert.equal(resumoProgressoChamada(concluida).texto, '2/3 entregues');
  assert.equal(alunosAindaNaVan(concluida).length, 0);
});
