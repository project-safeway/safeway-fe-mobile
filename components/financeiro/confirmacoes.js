import { Alert } from 'react-native';
import { t } from '../../i18n/traduzir';
import { formatCurrency } from '../../utils/formatters';

export function confirmarPagamentoMensalidade(mensalidade, pagar) {
  Alert.alert(
    t('financeiro:confirmacoes.pagamentoTitulo'),
    t('financeiro:confirmacoes.pagamentoMensagem', {
      nome: mensalidade.nomeAluno,
      valor: formatCurrency(mensalidade.valorMensalidade),
    }),
    [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      { text: t('financeiro:confirmacoes.pagamentoConfirmar'), onPress: () => pagar(mensalidade.id) },
    ]
  );
}

export function confirmarCancelamentoMensalidade(mensalidade, cancelar) {
  Alert.alert(
    t('financeiro:confirmacoes.cancelamentoTitulo'),
    t('financeiro:confirmacoes.cancelamentoMensagem', {
      nome: mensalidade.nomeAluno,
      valor: formatCurrency(mensalidade.valorMensalidade),
    }),
    [
      { text: t('comum:acoes.voltar'), style: 'cancel' },
      {
        text: t('financeiro:confirmacoes.cancelamentoConfirmar'),
        style: 'destructive',
        onPress: () => cancelar(mensalidade.id),
      },
    ]
  );
}

/** Ações de uma mensalidade em aberto (pendente ou atrasada). */
export function acoesMensalidade(mensalidade, pagar, cancelar) {
  Alert.alert(mensalidade.nomeAluno, `${formatCurrency(mensalidade.valorMensalidade)}`, [
    { text: t('comum:acoes.voltar'), style: 'cancel' },
    {
      text: t('financeiro:confirmacoes.cancelarMensalidade'),
      style: 'destructive',
      onPress: () => confirmarCancelamentoMensalidade(mensalidade, cancelar),
    },
    {
      text: t('financeiro:confirmacoes.marcarComoPaga'),
      onPress: () => confirmarPagamentoMensalidade(mensalidade, pagar),
    },
  ]);
}

export function confirmarExclusaoPagamento(pagamento, excluir, onExcluido) {
  Alert.alert(
    t('financeiro:confirmacoes.exclusaoTitulo'),
    t('financeiro:confirmacoes.exclusaoMensagem', { descricao: pagamento.descricao }),
    [
      { text: t('comum:acoes.cancelar'), style: 'cancel' },
      {
        text: t('financeiro:confirmacoes.exclusaoConfirmar'),
        style: 'destructive',
        onPress: async () => {
          if (await excluir(pagamento.id)) onExcluido?.();
        },
      },
    ]
  );
}
