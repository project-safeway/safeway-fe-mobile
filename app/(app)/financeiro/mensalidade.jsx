import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { Select } from '../../../components/Select';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { EstadoCarregamento } from '../../../components/EstadoCarregamento';
import { colors } from '../../../constants/colors';
import { useFinanceiro } from '../../../contexts/FinanceiroContext';
import { useCarregar } from '../../../hooks/useCarregar';
import { listarAlunos } from '../../../services/alunos';
import { isoToBR, maskDate, maskMoney } from '../../../utils/formatters';
import { hojeISO } from '../../../utils/financeiro';
import {
  montarPayloadMensalidade,
  sugerirVencimentoPorDia,
  validarNovaMensalidade,
} from '../../../utils/mensalidadeForm';

const STATUS_OPTIONS = ['PENDENTE', 'ATRASADO', 'PAGO'];

export default function NovaMensalidadeScreen() {
  const { t } = useTranslation('financeiro');
  const { criarMensalidade } = useFinanceiro();
  const { dados: alunos, erro: erroAlunos, recarregar } = useCarregar(listarAlunos);

  const [alunoId, setAlunoId] = useState('');
  const [valor, setValor] = useState('');
  const [dataVencimento, setDataVencimento] = useState(isoToBR(hojeISO()));
  const [status, setStatus] = useState('PENDENTE');
  const [valorPago, setValorPago] = useState('');
  const [dataPagamento, setDataPagamento] = useState(isoToBR(hojeISO()));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const opcoesAlunos = useMemo(
    () =>
      (alunos || []).map((aluno) => ({
        value: aluno.id,
        label: aluno.school?.name ? `${aluno.name} (${aluno.school.name})` : aluno.name,
      })),
    [alunos]
  );

  const selecionarAluno = (id) => {
    setAlunoId(id);
    const aluno = (alunos || []).find((a) => a.id === id);
    if (!aluno) return;
    if (aluno.monthlyFee !== null && aluno.monthlyFee !== undefined) {
      const formatado = maskMoney(Number(aluno.monthlyFee).toFixed(2));
      setValor(formatado);
      if (status === 'PAGO') setValorPago(formatado);
    }
    const sugerida = sugerirVencimentoPorDia(aluno.dueDate);
    if (sugerida) setDataVencimento(sugerida);
  };

  const alterarStatus = (novoStatus) => {
    setStatus(novoStatus);
    if (novoStatus === 'PAGO' && !valorPago && valor) {
      setValorPago(valor);
    }
  };

  const salvar = async () => {
    const estado = { alunoId, valor, dataVencimento, status, valorPago, dataPagamento };
    const next = validarNovaMensalidade(estado);
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    const criada = await criarMensalidade(montarPayloadMensalidade(estado));
    setLoading(false);
    if (criada) router.back();
  };

  return (
    <KeyboardScreen edges={['top']}>
      <BackHeader title={t('mensalidade.titulo')} subtitle={t('mensalidade.subtitulo')} />

      {!alunos ? (
        <EstadoCarregamento erro={erroAlunos} onTentarNovamente={recarregar} />
      ) : alunos.length === 0 ? (
        <Text style={styles.hint}>{t('mensalidade.semAlunos')}</Text>
      ) : (
        <>
          <Select
            label={t('mensalidade.aluno')}
            placeholder={t('mensalidade.selecioneAluno')}
            value={alunoId}
            options={opcoesAlunos}
            onChange={selecionarAluno}
            error={errors.alunoId}
          />

          <View style={styles.row}>
            <View style={styles.col}>
              <Input
                label={t('mensalidade.valor')}
                placeholder="0,00"
                value={valor}
                onChangeText={(v) => setValor(maskMoney(v))}
                keyboardType="number-pad"
                error={errors.valor}
              />
            </View>
            <View style={styles.col}>
              <Input
                label={t('mensalidade.vencimento')}
                placeholder={t('filtros.placeholderData')}
                value={dataVencimento}
                onChangeText={(v) => setDataVencimento(maskDate(v))}
                keyboardType="number-pad"
                error={errors.dataVencimento}
              />
            </View>
          </View>

          <Select
            label={t('mensalidade.status')}
            value={status}
            options={STATUS_OPTIONS.map((value) => ({ value, label: t(`status.${value}`) }))}
            onChange={alterarStatus}
          />

          {status === 'PAGO' ? (
            <View style={styles.row}>
              <View style={styles.col}>
                <Input
                  label={t('mensalidade.valorPago')}
                  placeholder="0,00"
                  value={valorPago}
                  onChangeText={(v) => setValorPago(maskMoney(v))}
                  keyboardType="number-pad"
                  error={errors.valorPago}
                />
              </View>
              <View style={styles.col}>
                <Input
                  label={t('mensalidade.dataPagamento')}
                  placeholder={t('filtros.placeholderData')}
                  value={dataPagamento}
                  onChangeText={(v) => setDataPagamento(maskDate(v))}
                  keyboardType="number-pad"
                  error={errors.dataPagamento}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              title={t('comum:acoes.cancelar')}
              variant="outline"
              onPress={() => router.back()}
              style={styles.actionBtn}
            />
            <Button title={t('mensalidade.criar')} onPress={salvar} loading={loading} style={styles.actionBtn} />
          </View>
        </>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: 16 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: { flex: 1, borderRadius: 14 },
});
