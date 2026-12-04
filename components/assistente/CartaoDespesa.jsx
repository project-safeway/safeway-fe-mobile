import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '../../constants/colors';
import { categoriaDaDespesa } from '../../utils/financeiro';
import { brToISO, formatCurrency, isoToBR, maskDate, maskMoney, parseMoney } from '../../utils/formatters';

/**
 * Rascunho de despesa retornado pela ação `REGISTRAR_DESPESA`.
 * Nada é salvo pela IA: o motorista confirma com 1 toque ("Salvar") ou por voz ("pode salvar").
 *
 * @param {Object} props
 * @param {{ id: string, acao: { valorPagamento: number, dataPagamento: string, descricao: string, categoria?: string },
 *   status: 'pendente'|'salva'|'descartado', salvando?: boolean }} props.rascunho
 * @param {() => void} props.onSalvar
 * @param {(dados: { valorPagamento: number, dataPagamento: string, descricao: string, categoria: string }) => void} props.onEditar
 * @param {() => void} props.onDescartar
 */
export function CartaoDespesa({ rascunho, onSalvar, onEditar, onDescartar }) {
  const { t } = useTranslation('assistente');
  const { acao, status, salvando } = rascunho;
  const [editando, setEditando] = useState(false);
  const [descricao, setDescricao] = useState(acao.descricao || '');
  const [valorTexto, setValorTexto] = useState(maskMoney(Number(acao.valorPagamento || 0).toFixed(2)));
  const [dataTexto, setDataTexto] = useState(isoToBR(acao.dataPagamento));
  const [erroEdicao, setErroEdicao] = useState(null);

  const descartado = status === 'descartado';
  const salva = status === 'salva';
  const categoria = categoriaDaDespesa(acao.descricao);

  const confirmarEdicao = () => {
    const descLimpa = descricao.trim();
    const valorNum = parseMoney(valorTexto);
    const dataIso = brToISO(dataTexto);
    if (descLimpa.length < 2) {
      setErroEdicao(t('cartaoDespesa.erroDescricao'));
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setErroEdicao(t('cartaoDespesa.erroValor'));
      return;
    }
    if (!dataIso) {
      setErroEdicao(t('cartaoDespesa.erroData'));
      return;
    }
    setErroEdicao(null);
    onEditar({
      descricao: descLimpa,
      valorPagamento: Math.round(valorNum * 100) / 100,
      dataPagamento: dataIso,
      categoria: categoriaDaDespesa(descLimpa).key,
    });
    setEditando(false);
  };

  return (
    <View style={[styles.cartao, descartado && styles.cartaoDescartado]}>
      <View style={styles.topo}>
        <View style={styles.iconBox}>
          <Ionicons name="receipt-outline" size={15} color={colors.primaryDark} />
        </View>
        <Text style={styles.titulo}>{t('cartaoDespesa.titulo')}</Text>
        {salva ? (
          <Text style={[styles.selo, styles.seloSalva]}>{t('cartaoDespesa.salva')}</Text>
        ) : descartado ? (
          <Text style={[styles.selo, styles.seloDescartado]}>{t('cartaoDespesa.descartada')}</Text>
        ) : (
          <Text style={[styles.selo, styles.seloPendente]}>{t('cartaoDespesa.aguardandoConfirmacao')}</Text>
        )}
      </View>

      {editando ? (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            value={descricao}
            onChangeText={(v) => {
              setDescricao(v);
              if (erroEdicao) setErroEdicao(null);
            }}
            placeholder={t('cartaoDespesa.descricaoPlaceholder')}
            placeholderTextColor={colors.textMuted}
            maxLength={200}
          />
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.col]}
              value={valorTexto}
              onChangeText={(v) => {
                setValorTexto(maskMoney(v));
                if (erroEdicao) setErroEdicao(null);
              }}
              placeholder="0,00"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
            />
            <TextInput
              style={[styles.input, styles.col]}
              value={dataTexto}
              onChangeText={(v) => {
                setDataTexto(maskDate(v));
                if (erroEdicao) setErroEdicao(null);
              }}
              placeholder={t('cartaoDespesa.dataPlaceholder')}
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
            />
          </View>
          {erroEdicao ? <Text style={styles.erro}>{erroEdicao}</Text> : null}
          <View style={styles.botoes}>
            <TouchableOpacity style={[styles.botao, styles.botaoPrincipal]} onPress={confirmarEdicao}>
              <Text style={styles.botaoPrincipalTexto}>{t('cartaoDespesa.aplicar')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.botao}
              onPress={() => {
                setDescricao(acao.descricao || '');
                setValorTexto(maskMoney(Number(acao.valorPagamento || 0).toFixed(2)));
                setDataTexto(isoToBR(acao.dataPagamento));
                setErroEdicao(null);
                setEditando(false);
              }}
            >
              <Text style={styles.botaoTexto}>{t('comum:acoes.cancelar')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.resumo}>
            <Text style={[styles.valor, descartado && styles.riscado]}>
              {formatCurrency(acao.valorPagamento)}
            </Text>
            <View style={[styles.catBadge, { backgroundColor: colors.primarySoft }]}>
              <Text style={styles.catTexto}>{categoria.label}</Text>
            </View>
          </View>
          <Text style={[styles.descricao, descartado && styles.riscado]}>{acao.descricao}</Text>
          <Text style={styles.data}>
            {t('cartaoDespesa.data', { data: isoToBR(acao.dataPagamento) || acao.dataPagamento })}
          </Text>

          {descartado || salva ? null : (
            <View style={styles.botoes}>
              <TouchableOpacity
                style={[styles.botao, styles.botaoSalvar, salvando && styles.desabilitado]}
                onPress={onSalvar}
                disabled={salvando}
                accessibilityRole="button"
                accessibilityLabel={t('cartaoDespesa.salvarDespesaDe', { valor: formatCurrency(acao.valorPagamento) })}
              >
                {salvando ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Ionicons name="checkmark-circle" size={15} color={colors.white} />
                )}
                <Text style={styles.botaoPrincipalTexto}>
                  {salvando ? t('cartaoDespesa.salvando') : t('cartaoDespesa.salvarNoFinanceiro')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.botao}
                onPress={() => setEditando(true)}
                disabled={salvando}
              >
                <Ionicons name="create-outline" size={15} color={colors.text} />
                <Text style={styles.botaoTexto}>{t('comum:acoes.editar')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.botao} onPress={onDescartar} disabled={salvando}>
                <Ionicons name="trash-outline" size={15} color={colors.error} />
                <Text style={[styles.botaoTexto, styles.textoErro]}>{t('cartaoDespesa.descartar')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    borderRadius: 16,
    padding: 14,
    gap: 7,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cartaoDescartado: { opacity: 0.55 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  selo: {
    fontSize: 10,
    fontWeight: '700',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  seloPendente: { backgroundColor: colors.warningBg, color: colors.warningText },
  seloSalva: { backgroundColor: colors.successBg, color: colors.success },
  seloDescartado: { backgroundColor: colors.borderLight, color: colors.textMuted },
  resumo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  valor: { fontSize: 20, fontWeight: '700', color: colors.text },
  catBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  catTexto: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  descricao: { fontSize: 14, fontWeight: '600', color: colors.text },
  data: { fontSize: 12, color: colors.textMuted },
  riscado: { textDecorationLine: 'line-through' },
  form: { gap: 8, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8 },
  col: { flex: 1 },
  input: {
    fontSize: 14,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.backgroundAlt,
  },
  erro: { fontSize: 12, color: colors.error },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  botaoSalvar: { backgroundColor: colors.primary, borderColor: colors.primary },
  botaoPrincipal: { backgroundColor: colors.primary, borderColor: colors.primary },
  botaoTexto: { fontSize: 13, fontWeight: '700', color: colors.text },
  botaoPrincipalTexto: { fontSize: 13, fontWeight: '700', color: colors.white },
  textoErro: { color: colors.error },
  desabilitado: { opacity: 0.6 },
});
