import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { t } from '../i18n/traduzir';
import * as apiFinanceiro from '../services/financeiro';
import { listarAlunos } from '../services/alunos';
import { selecionarResponsavelCobranca } from '../utils/cobranca';
import { mesclarSemDuplicatas } from '../utils/paginacao';

const FinanceiroContext = createContext(null);

const ESTADO_PAGINA_INICIAL = { pagina: -1, temMais: false, totalItens: 0 };

/** Executa a ação na API; em erro avisa o motorista e devolve false. */
async function tentar(acao) {
  try {
    await acao();
    return true;
  } catch (erro) {
    Alert.alert(t('financeiro:contexto.erroAcao'), erro.message);
    return false;
  }
}

export function FinanceiroProvider({ children }) {
  const [mensalidades, setMensalidades] = useState([]);
  const [pagamentos, setPagamentos] = useState([]);
  const [paginacaoMensalidades, setPaginacaoMensalidades] = useState(ESTADO_PAGINA_INICIAL);
  const [paginacaoPagamentos, setPaginacaoPagamentos] = useState(ESTADO_PAGINA_INICIAL);
  const [carregandoMaisMensalidades, setCarregandoMaisMensalidades] = useState(false);
  const [carregandoMaisPagamentos, setCarregandoMaisPagamentos] = useState(false);
  const [responsaveis, setResponsaveis] = useState({});
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState(null);

  const filtrosMensalidadesRef = useRef({});
  const filtrosPagamentosRef = useRef({});
  const paginacaoMensalidadesRef = useRef(ESTADO_PAGINA_INICIAL);
  const paginacaoPagamentosRef = useRef(ESTADO_PAGINA_INICIAL);
  const carregandoMensalidadesRef = useRef(false);
  const carregandoPagamentosRef = useRef(false);

  const carregarResponsaveis = useCallback(() => {
    listarAlunos()
      .then((alunos) =>
        setResponsaveis(
          Object.fromEntries(alunos.map((a) => [a.id, selecionarResponsavelCobranca(a.guardians)]))
        )
      )
      .catch((e) => console.warn('[financeiro] responsáveis indisponíveis:', e.message));
  }, []);

  const recarregarMensalidades = useCallback(async (filtros = {}) => {
    filtrosMensalidadesRef.current = filtros;
    setErro(null);
    try {
      const resultado = await apiFinanceiro.listarMensalidadesPaginadas({ ...filtros, page: 0 });
      const estado = {
        pagina: resultado.pagina,
        temMais: resultado.temMais,
        totalItens: resultado.totalItens,
      };
      paginacaoMensalidadesRef.current = estado;
      setPaginacaoMensalidades(estado);
      setMensalidades(resultado.itens);
      setCarregado(true);
    } catch (e) {
      setErro(e);
    }
  }, []);

  const recarregarPagamentos = useCallback(async (filtros = {}) => {
    filtrosPagamentosRef.current = filtros;
    setErro(null);
    try {
      const resultado = await apiFinanceiro.listarPagamentosPaginados({ ...filtros, page: 0 });
      const estado = {
        pagina: resultado.pagina,
        temMais: resultado.temMais,
        totalItens: resultado.totalItens,
      };
      paginacaoPagamentosRef.current = estado;
      setPaginacaoPagamentos(estado);
      setPagamentos(resultado.itens);
      setCarregado(true);
    } catch (e) {
      setErro(e);
    }
  }, []);

  /** GET /api/v1/mensalidades (página 0), GET /api/v1/pagamentos (página 0) e GET /students */
  const recarregar = useCallback(async () => {
    setErro(null);
    try {
      const [resMensalidades, resPagamentos] = await Promise.all([
        apiFinanceiro.listarMensalidadesPaginadas({ ...filtrosMensalidadesRef.current, page: 0 }),
        apiFinanceiro.listarPagamentosPaginados({ ...filtrosPagamentosRef.current, page: 0 }),
      ]);
      const estadoMensalidades = {
        pagina: resMensalidades.pagina,
        temMais: resMensalidades.temMais,
        totalItens: resMensalidades.totalItens,
      };
      const estadoPagamentos = {
        pagina: resPagamentos.pagina,
        temMais: resPagamentos.temMais,
        totalItens: resPagamentos.totalItens,
      };
      paginacaoMensalidadesRef.current = estadoMensalidades;
      paginacaoPagamentosRef.current = estadoPagamentos;
      setPaginacaoMensalidades(estadoMensalidades);
      setPaginacaoPagamentos(estadoPagamentos);
      setMensalidades(resMensalidades.itens);
      setPagamentos(resPagamentos.itens);
      setCarregado(true);
    } catch (e) {
      setErro(e);
      return;
    }
    carregarResponsaveis();
  }, [carregarResponsaveis]);

  const carregarMaisMensalidades = useCallback(async () => {
    const atual = paginacaoMensalidadesRef.current;
    if (!atual.temMais || carregandoMensalidadesRef.current) return;
    carregandoMensalidadesRef.current = true;
    setCarregandoMaisMensalidades(true);
    try {
      const proximaPagina = atual.pagina + 1;
      const resultado = await apiFinanceiro.listarMensalidadesPaginadas({
        ...filtrosMensalidadesRef.current,
        page: proximaPagina,
      });
      const estado = {
        pagina: resultado.pagina,
        temMais: resultado.temMais,
        totalItens: resultado.totalItens,
      };
      paginacaoMensalidadesRef.current = estado;
      setPaginacaoMensalidades(estado);
      setMensalidades((prev) => mesclarSemDuplicatas(prev, resultado.itens));
    } catch (e) {
      Alert.alert(t('financeiro:contexto.erroMaisMensalidades'), e.message);
    } finally {
      carregandoMensalidadesRef.current = false;
      setCarregandoMaisMensalidades(false);
    }
  }, []);

  const carregarMaisPagamentos = useCallback(async () => {
    const atual = paginacaoPagamentosRef.current;
    if (!atual.temMais || carregandoPagamentosRef.current) return;
    carregandoPagamentosRef.current = true;
    setCarregandoMaisPagamentos(true);
    try {
      const proximaPagina = atual.pagina + 1;
      const resultado = await apiFinanceiro.listarPagamentosPaginados({
        ...filtrosPagamentosRef.current,
        page: proximaPagina,
      });
      const estado = {
        pagina: resultado.pagina,
        temMais: resultado.temMais,
        totalItens: resultado.totalItens,
      };
      paginacaoPagamentosRef.current = estado;
      setPaginacaoPagamentos(estado);
      setPagamentos((prev) => mesclarSemDuplicatas(prev, resultado.itens));
    } catch (e) {
      Alert.alert(t('financeiro:contexto.erroMaisDespesas'), e.message);
    } finally {
      carregandoPagamentosRef.current = false;
      setCarregandoMaisPagamentos(false);
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /** PATCH /api/v1/mensalidades/pagar/{id} */
  const pagarMensalidade = useCallback(
    (id) =>
      tentar(async () => {
        const atualizada = await apiFinanceiro.pagarMensalidade(id);
        setMensalidades((prev) => prev.map((m) => (m.id === id ? atualizada : m)));
      }),
    []
  );

  /** PATCH /api/v1/mensalidades/cancelar/{id} */
  const cancelarMensalidade = useCallback(
    (id) =>
      tentar(async () => {
        const atualizada = await apiFinanceiro.cancelarMensalidade(id);
        setMensalidades((prev) => prev.map((m) => (m.id === id ? atualizada : m)));
      }),
    []
  );

  /** PATCH /api/v1/mensalidades/desconto/{id}?valorDesconto= */
  const aplicarDesconto = useCallback(
    (id, valorDesconto) =>
      tentar(async () => {
        const atualizada = await apiFinanceiro.aplicarDescontoMensalidade(id, valorDesconto);
        setMensalidades((prev) => prev.map((m) => (m.id === id ? atualizada : m)));
      }),
    []
  );

  /** POST /api/v1/mensalidades/criar */
  const criarMensalidade = useCallback(
    (body) =>
      tentar(async () => {
        const criada = await apiFinanceiro.criarMensalidade(body);
        setMensalidades((prev) => mesclarSemDuplicatas([criada], prev));
      }),
    []
  );

  /** POST /api/v1/pagamentos/registrar — body: { dataPagamento, valorPagamento, descricao } */
  const criarPagamento = useCallback(
    (body) =>
      tentar(async () => {
        const criado = await apiFinanceiro.registrarPagamento(body);
        setPagamentos((prev) => mesclarSemDuplicatas([criado], prev));
      }),
    []
  );

  /** PATCH /api/v1/pagamentos/{id} — body: { dataPagamento, valorPagamento, descricao } */
  const atualizarPagamento = useCallback(
    (id, body) =>
      tentar(async () => {
        const atualizado = await apiFinanceiro.atualizarPagamento(id, body);
        setPagamentos((prev) => prev.map((p) => (p.id === id ? atualizado : p)));
      }),
    []
  );

  /** DELETE /api/v1/pagamentos/{id} */
  const excluirPagamento = useCallback(
    (id) =>
      tentar(async () => {
        await apiFinanceiro.excluirPagamento(id);
        setPagamentos((prev) => prev.filter((p) => p.id !== id));
      }),
    []
  );

  const nomeResponsavel = useCallback((alunoId) => responsaveis[alunoId]?.nome ?? null, [responsaveis]);
  const contatoResponsavel = useCallback((alunoId) => responsaveis[alunoId] ?? null, [responsaveis]);

  const value = useMemo(
    () => ({
      mensalidades,
      pagamentos,
      carregado,
      erro,
      temMaisMensalidades: paginacaoMensalidades.temMais,
      totalMensalidades: paginacaoMensalidades.totalItens,
      carregandoMaisMensalidades,
      temMaisPagamentos: paginacaoPagamentos.temMais,
      totalPagamentos: paginacaoPagamentos.totalItens,
      carregandoMaisPagamentos,
      recarregar,
      recarregarMensalidades,
      recarregarPagamentos,
      carregarMaisMensalidades,
      carregarMaisPagamentos,
      pagarMensalidade,
      cancelarMensalidade,
      aplicarDesconto,
      criarMensalidade,
      criarPagamento,
      atualizarPagamento,
      excluirPagamento,
      nomeResponsavel,
      contatoResponsavel,
    }),
    [
      mensalidades,
      pagamentos,
      carregado,
      erro,
      paginacaoMensalidades,
      carregandoMaisMensalidades,
      paginacaoPagamentos,
      carregandoMaisPagamentos,
      recarregar,
      recarregarMensalidades,
      recarregarPagamentos,
      carregarMaisMensalidades,
      carregarMaisPagamentos,
      pagarMensalidade,
      cancelarMensalidade,
      aplicarDesconto,
      criarMensalidade,
      criarPagamento,
      atualizarPagamento,
      excluirPagamento,
      nomeResponsavel,
      contatoResponsavel,
    ]
  );

  return <FinanceiroContext.Provider value={value}>{children}</FinanceiroContext.Provider>;
}

export function useFinanceiro() {
  const context = useContext(FinanceiroContext);
  if (!context) throw new Error('useFinanceiro precisa estar dentro de <FinanceiroProvider>');
  return context;
}
