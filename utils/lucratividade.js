import { categoriaDaDespesa } from './financeiro';

const arredondar2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Cruza receitas das mensalidades dos alunos de cada rota com custos de combustível, manutenção e demais despesas
 * do período, dividindo proporcionalmente a receita de alunos que participam de mais de uma rota (ex.: Ida e Volta)
 * e rateando os custos operacionais conforme a participação de alunos por rota.
 *
 * @param {Object} dados
 * @param {{ id: string, name: string, routeType?: string }[]} dados.rotas
 * @param {Record<string, { type?: string, id?: string, tipo?: string }[]>} dados.paradasPorRota
 * @param {object[]} dados.mensalidades mensalidades já filtradas no período desejado
 * @param {object[]} dados.pagamentos despesas já filtradas no período desejado
 */
export function calcularLucratividadePorRota({
  rotas = [],
  paradasPorRota = {},
  mensalidades = [],
  pagamentos = [],
}) {
  const rotasAtivas = (rotas || []).filter((r) => r && r.active !== false);

  // Mapeia alunos únicos por rota e em quantas rotas cada aluno participa (evita dupla contagem).
  const alunosPorRota = new Map();
  const qtdRotasPorAluno = new Map();

  for (const rota of rotasAtivas) {
    const paradas = paradasPorRota[rota.id] || [];
    const ids = new Set(
      paradas
        .filter((p) => p && (p.type === 'ALUNO' || p.tipo === 'aluno') && p.id)
        .map((p) => String(p.id))
    );
    alunosPorRota.set(rota.id, ids);
    for (const alunoId of ids) {
      qtdRotasPorAluno.set(alunoId, (qtdRotasPorAluno.get(alunoId) || 0) + 1);
    }
  }

  // Consolida receitas (recebida e prevista) por aluno no período.
  const receitaRecebidaAluno = new Map();
  const receitaPrevistaAluno = new Map();
  for (const m of mensalidades || []) {
    if (!m || m.status === 'CANCELADO' || !m.alunoId) continue;
    const alunoId = String(m.alunoId);
    const valorBase = Number(m.valorMensalidade) || 0;
    const valorPago = Number(m.valorPago ?? m.valorMensalidade) || 0;
    receitaPrevistaAluno.set(alunoId, (receitaPrevistaAluno.get(alunoId) || 0) + valorBase);
    if (m.status === 'PAGO') {
      receitaRecebidaAluno.set(alunoId, (receitaRecebidaAluno.get(alunoId) || 0) + valorPago);
    }
  }

  // Classifica despesas totais do período por categoria.
  let totalCombustivel = 0;
  let totalManutencao = 0;
  let totalOutros = 0;
  for (const p of pagamentos || []) {
    const valor = Number(p?.valorPagamento) || 0;
    const cat = categoriaDaDespesa(p?.descricao).key;
    if (cat === 'combustivel') totalCombustivel += valor;
    else if (cat === 'manutencao') totalManutencao += valor;
    else totalOutros += valor;
  }
  const custoTotalPeriodo = totalCombustivel + totalManutencao + totalOutros;

  const somaParticipacoes = [...alunosPorRota.values()].reduce((acc, set) => acc + set.size, 0);

  const rotasAnalisadas = rotasAtivas
    .map((rota) => {
      const alunosIds = alunosPorRota.get(rota.id) || new Set();
      const totalAlunos = alunosIds.size;

      let receitaRecebida = 0;
      let receitaPrevista = 0;
      for (const alunoId of alunosIds) {
        const divisor = qtdRotasPorAluno.get(alunoId) || 1;
        receitaRecebida += (receitaRecebidaAluno.get(alunoId) || 0) / divisor;
        receitaPrevista += (receitaPrevistaAluno.get(alunoId) || 0) / divisor;
      }

      const peso =
        somaParticipacoes > 0
          ? totalAlunos / somaParticipacoes
          : rotasAtivas.length > 0
            ? 1 / rotasAtivas.length
            : 0;

      const custoCombustivel = arredondar2(totalCombustivel * peso);
      const custoManutencao = arredondar2(totalManutencao * peso);
      const custoOutros = arredondar2(totalOutros * peso);
      const custoTotal = arredondar2(custoTotalPeriodo * peso);

      receitaRecebida = arredondar2(receitaRecebida);
      receitaPrevista = arredondar2(receitaPrevista);

      const margemLiquida = arredondar2(receitaRecebida - custoTotal);
      const margemPrevista = arredondar2(receitaPrevista - custoTotal);
      const margemPercentual =
        receitaRecebida > 0
          ? Math.round((margemLiquida / receitaRecebida) * 100)
          : custoTotal > 0
            ? -100
            : 0;

      return {
        id: rota.id,
        nome: rota.name,
        routeType: rota.routeType,
        totalAlunos,
        pesoPercentual: Math.round(peso * 100),
        receitaRecebida,
        receitaPrevista,
        custoCombustivel,
        custoManutencao,
        custoOutros,
        custoTotal,
        margemLiquida,
        margemPrevista,
        margemPercentual,
        receitaPorAluno: totalAlunos > 0 ? arredondar2(receitaPrevista / totalAlunos) : 0,
        custoPorAluno: totalAlunos > 0 ? arredondar2(custoTotal / totalAlunos) : 0,
      };
    })
    .sort((a, b) => b.margemLiquida - a.margemLiquida || a.nome.localeCompare(b.nome));

  const receitaRecebidaTotal = arredondar2(rotasAnalisadas.reduce((acc, r) => acc + r.receitaRecebida, 0));
  const receitaPrevistaTotal = arredondar2(rotasAnalisadas.reduce((acc, r) => acc + r.receitaPrevista, 0));
  const margemTotal = arredondar2(receitaRecebidaTotal - custoTotalPeriodo);

  return {
    rotasAnalisadas,
    totais: {
      receitaRecebida: receitaRecebidaTotal,
      receitaPrevista: receitaPrevistaTotal,
      custoCombustivel: arredondar2(totalCombustivel),
      custoManutencao: arredondar2(totalManutencao),
      custoOutros: arredondar2(totalOutros),
      custoTotal: arredondar2(custoTotalPeriodo),
      margemLiquida: margemTotal,
    },
  };
}
