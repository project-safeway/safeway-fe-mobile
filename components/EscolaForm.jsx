import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Input } from './Input';
import { Button } from './Button';
import { colors } from '../constants/colors';
import { t as traduzir } from '../i18n/traduzir';
import { maskCEP } from '../utils/formatters';
import { isRequired } from '../utils/validators';

const opcaoNivelEnsino = (value) => ({
  value,
  get label() {
    return traduzir(`alunos:niveisEnsino.${value}`);
  },
});

export const NIVEIS_ENSINO = [
  opcaoNivelEnsino('DAYCARE_CENTER'),
  opcaoNivelEnsino('KINDERGARTEN'),
  opcaoNivelEnsino('MIDDLE_SCHOOL'),
  opcaoNivelEnsino('HIGH_SCHOOL'),
];

/**
 * Formulário de escola (cadastro e edição), com o payload no formato da API.
 * @param {Object} props
 * @param {{ name?: string, educationLevel?: string, address?: object }} [props.initialValues] SchoolResponse
 * @param {string} props.submitLabel
 * @param {(payload: object) => Promise<void> | void} props.onSubmit
 * @param {() => void} [props.onCancel] exibe o botão Cancelar ao lado do envio
 */
export function EscolaForm({ initialValues, submitLabel, onSubmit, onCancel }) {
  const { t } = useTranslation('alunos');
  const [nome, setNome] = useState(initialValues?.name ?? '');
  const [nivelEnsino, setNivelEnsino] = useState(initialValues?.educationLevel ?? '');
  const [endereco, setEndereco] = useState(() => {
    const address = initialValues?.address ?? {};
    return {
      cep: maskCEP(String(address.zipCode ?? '')),
      logradouro: address.street ?? '',
      numero: address.number ?? '',
      complemento: address.additionalDetails ?? '',
      bairro: address.neighborhood ?? '',
      cidade: address.city ?? '',
      uf: address.federalUnit ?? '',
    };
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const setEnd = (key, value) => setEndereco((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    const next = {};
    const obrigatorio = t('validacao.obrigatorio');
    if (!isRequired(nome)) next.nome = obrigatorio;
    if (!isRequired(nivelEnsino)) next.nivelEnsino = t('validacao.selecioneNivel');
    if (!isRequired(endereco.cep)) next.cep = obrigatorio;
    if (!isRequired(endereco.logradouro)) next.logradouro = obrigatorio;
    if (!isRequired(endereco.numero)) next.numero = obrigatorio;
    if (!isRequired(endereco.bairro)) next.bairro = obrigatorio;
    if (!isRequired(endereco.cidade)) next.cidade = obrigatorio;
    if (!isRequired(endereco.uf)) next.uf = obrigatorio;
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await onSubmit({
        name: nome.trim(),
        educationLevel: nivelEnsino,
        address: {
          street: endereco.logradouro.trim(),
          number: endereco.numero.trim(),
          additionalDetails: endereco.complemento.trim() || null,
          neighborhood: endereco.bairro.trim(),
          city: endereco.cidade.trim(),
          federalUnit: endereco.uf,
          zipCode: endereco.cep.replace(/\D/g, ''),
          type: 'School',
          principal: true,
        },
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Text style={styles.section}>{t('escolaForm.secaoEscola')}</Text>
      <Input
        label={t('escolaForm.nome')}
        placeholder={t('escolaForm.nomePlaceholder')}
        value={nome}
        onChangeText={setNome}
        error={errors.nome}
      />

      <Text style={styles.label}>{t('escolaForm.nivelEnsino')}</Text>
      <View style={styles.chips}>
        {NIVEIS_ENSINO.map((n) => (
          <Button
            key={n.value}
            title={n.label}
            variant={nivelEnsino === n.value ? 'primary' : 'soft'}
            onPress={() => setNivelEnsino(n.value)}
            style={styles.chip}
          />
        ))}
      </View>
      {errors.nivelEnsino ? <Text style={styles.error}>{errors.nivelEnsino}</Text> : null}

      <Text style={styles.section}>{t('escolaForm.secaoEndereco')}</Text>
      <Input
        label={t('campos.cep')}
        placeholder="00000-000"
        value={endereco.cep}
        onChangeText={(v) => setEnd('cep', maskCEP(v))}
        keyboardType="number-pad"
        error={errors.cep}
      />
      <Input
        label={t('campos.logradouro')}
        placeholder={t('campos.logradouroPlaceholder')}
        value={endereco.logradouro}
        onChangeText={(v) => setEnd('logradouro', v)}
        error={errors.logradouro}
      />
      <Input
        label={t('campos.numero')}
        placeholder={t('escolaForm.numeroPlaceholder')}
        value={endereco.numero}
        onChangeText={(v) => setEnd('numero', v)}
        error={errors.numero}
      />
      <Input
        label={t('campos.complemento')}
        placeholder={t('campos.complementoPlaceholder')}
        value={endereco.complemento}
        onChangeText={(v) => setEnd('complemento', v)}
      />
      <Input
        label={t('campos.bairro')}
        placeholder={t('escolaForm.bairroPlaceholder')}
        value={endereco.bairro}
        onChangeText={(v) => setEnd('bairro', v)}
        error={errors.bairro}
      />
      <Input
        label={t('campos.cidade')}
        placeholder={t('escolaForm.cidadePlaceholder')}
        value={endereco.cidade}
        onChangeText={(v) => setEnd('cidade', v)}
        error={errors.cidade}
      />
      <Input
        label={t('campos.uf')}
        placeholder="SP"
        value={endereco.uf}
        onChangeText={(v) => setEnd('uf', v.toUpperCase().slice(0, 2))}
        autoCapitalize="characters"
        error={errors.uf}
      />

      {onCancel ? (
        <View style={styles.actions}>
          <Button title={t('comum:acoes.cancelar')} variant="outline" onPress={onCancel} style={styles.actionBtn} />
          <Button title={submitLabel} onPress={submit} loading={loading} style={styles.actionBtn} />
        </View>
      ) : (
        <Button title={submitLabel} onPress={submit} loading={loading} style={styles.submit} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginTop: 8,
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12 },
  error: { color: colors.error, fontSize: 12, marginBottom: 8, marginTop: -4 },
  submit: { marginTop: 8, borderRadius: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  actionBtn: { flex: 1, borderRadius: 14 },
});
