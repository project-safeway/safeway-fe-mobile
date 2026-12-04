const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PASTA_PT = path.join(__dirname, '..', '..', 'i18n', 'locales', 'pt');

function carregarPortugues() {
  const recursos = {};
  for (const arquivo of fs.readdirSync(PASTA_PT)) {
    if (arquivo.endsWith('.json')) {
      recursos[path.basename(arquivo, '.json')] = JSON.parse(fs.readFileSync(path.join(PASTA_PT, arquivo), 'utf8'));
    }
  }
  return recursos;
}

/** `t` simplificado (namespace, chaves aninhadas, {{interpolação}}, plural _one/_other) sobre os textos em português. */
function criarTraducaoPortugues() {
  const recursos = carregarPortugues();
  const buscar = (namespace, caminho) =>
    caminho.split('.').reduce((no, parte) => (no == null ? undefined : no[parte]), recursos[namespace]);

  return function t(chave, opcoes = {}) {
    const [namespace, caminho] = chave.includes(':') ? chave.split(':') : ['comum', chave];
    let valor;
    if (typeof opcoes.count === 'number') {
      valor = buscar(namespace, `${caminho}_${opcoes.count === 1 ? 'one' : 'other'}`);
    }
    if (valor === undefined) valor = buscar(namespace, caminho);
    if (valor === undefined) return chave;
    if (typeof valor !== 'string') return opcoes.returnObjects ? valor : chave;
    return valor.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, nome) => (opcoes[nome] ?? `{{${nome}}}`).toString());
  };
}

/** Módulo sintético que substitui `i18n/traduzir.js` nos testes com `vm.SourceTextModule`. */
async function criarModuloTraducao(context) {
  const t = criarTraducaoPortugues();
  const modulo = new vm.SyntheticModule(
    ['t', 'localeAtual'],
    function () {
      this.setExport('t', t);
      this.setExport('localeAtual', () => 'pt-BR');
    },
    { context }
  );
  await modulo.link(() => {});
  await modulo.evaluate();
  return modulo;
}

const modulosPorContexto = new WeakMap();
const SEM_CONTEXTO = {};

function moduloTraducaoDo(context) {
  const chave = context ?? SEM_CONTEXTO;
  if (!modulosPorContexto.has(chave)) modulosPorContexto.set(chave, criarModuloTraducao(context));
  return modulosPorContexto.get(chave);
}

const SourceTextModuleOriginal = vm.SourceTextModule;

// Os testes ligam cada import à mão e falham com import inesperado; `i18n/traduzir` é resolvido aqui para todos.
class SourceTextModuleComTraducao extends SourceTextModuleOriginal {
  constructor(codigo, opcoes = {}) {
    super(codigo, opcoes);
    this.contextoDoTeste = opcoes.context;
  }

  link(linker) {
    return super.link((especificador, ...resto) =>
      /(^|\/)i18n\/traduzir(\.js)?$/.test(especificador)
        ? moduloTraducaoDo(this.contextoDoTeste)
        : linker(especificador, ...resto)
    );
  }
}

vm.SourceTextModule = SourceTextModuleComTraducao;

module.exports = { criarModuloTraducao, criarTraducaoPortugues };
