import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { confirmarExclusaoPagamento } from '../../../components/financeiro/confirmacoes';
import { colors } from '../../../constants/colors';
import { useFinanceiro } from '../../../contexts/FinanceiroContext';
import { brToISO, isoToBR, maskDate, maskMoney, parseMoney } from '../../../utils/formatters';
import { categoriaDaDespesa, hojeISO } from '../../../utils/financeiro';
import { isRequired } from '../../../utils/validators';

export default function DespesaFormScreen() {
  const { t } = useTranslation('financeiro');
  const { id } = useLocalSearchParams();
  const { pagamentos, criarPagamento, atualizarPagamento, excluirPagamento } = useFinanceiro();
  const editando = pagamentos.find((p) => String(p.id) === String(id));

  const [descricao, setDescricao] = useState(editando?.descricao ?? '');
  const [valor, setValor] = useState(editando ? maskMoney(Number(editando.valorPagamento).toFixed(2)) : '');
  const [data, setData] = useState(isoToBR(editando?.dataPagamento ?? hojeISO()));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const categoria = descricao.trim() ? categoriaDaDespesa(descricao) : null;

  const salvar = async () => {
    const valorPagamento = parseMoney(valor);
    const dataPagamento = brToISO(data);
    const next = {};
    if (!isRequired(descricao)) next.descricao = t('validacao.descricaoObrigatoria');
    if (isNaN(valorPagamento) || valorPagamento <= 0) next.valor = t('validacao.valorMaiorQueZero');
    if (!dataPagamento) next.data = t('validacao.dataValida');
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = { dataPagamento, valorPagamento, descricao: descricao.trim() };
    setLoading(true);
    const salvo = editando ? await atualizarPagamento(editando.id, body) : await criarPagamento(body);
    setLoading(false);
    if (salvo) router.back();
  };

  return (
    <KeyboardScreen edges={['top']}>
      <BackHeader
        title={editando ? t('despesa.tituloEditar') : t('despesa.tituloNova')}
        subtitle={editando ? t('despesa.subtituloEditar') : t('despesa.subtituloNova')}
      />

      <Input
        label={t('despesa.descricao')}
        placeholder={t('despesa.descricaoPlaceholder')}
        value={descricao}
        onChangeText={setDescricao}
        error={errors.descricao}
      />
      {categoria ? (
        <View style={styles.categoria}>
          <View style={[styles.categoriaDot, { backgroundColor: categoria.color }]} />
          <Text style={styles.categoriaText}>
            {t('despesa.categoriaGrafico', { categoria: t(`categorias.${categoria.key}`) })}
          </Text>
        </View>
      ) : null}

      <View style={styles.row}>
        <View style={styles.col}>
          <Input
            label={t('despesa.valor')}
            placeholder="0,00"
            value={valor}
            onChangeText={(v) => setValor(maskMoney(v))}
            keyboardType="number-pad"
            error={errors.valor}
          />
        </View>
        <View style={styles.col}>
          <Input
            label={t('despesa.data')}
            placeholder={t('filtros.placeholderData')}
            value={data}
            onChangeText={(v) => setData(maskDate(v))}
            keyboardType="number-pad"
            error={errors.data}
          />
        </View>
      </View>

      <View style={styles.actions}>
        <Button
          title={t('comum:acoes.cancelar')}
          variant="outline"
          onPress={() => router.back()}
          style={styles.actionBtn}
        />
        <Button
          title={editando ? t('despesa.atualizar') : t('despesa.registrar')}
          onPress={salvar}
          loading={loading}
          style={styles.actionBtn}
        />
      </View>

      {editando ? (
        <TouchableOpacity
          style={styles.excluir}
          onPress={() => confirmarExclusaoPagamento(editando, excluirPagamento, () => router.back())}
        >
          <Ionicons name="trash-outline" size={18} color={colors.error} />
          <Text style={styles.excluirText}>{t('despesa.excluir')}</Text>
        </TouchableOpacity>
      ) : null}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  categoria: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6, marginBottom: 14 },
  categoriaDot: { width: 8, height: 8, borderRadius: 4 },
  categoriaText: { fontSize: 12, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: { flex: 1, borderRadius: 14 },
  excluir: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingVertical: 10,
  },
  excluirText: { color: colors.error, fontWeight: '700', fontSize: 14 },
});
