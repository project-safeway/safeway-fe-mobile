import { useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Input } from '../../../components/Input';
import { Select } from '../../../components/Select';
import { Button } from '../../../components/Button';
import { BackHeader } from '../../../components/BackHeader';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { isRequired } from '../../../utils/validators';
import { HORARIO_OPTIONS, TIPO_VIAGEM_OPTIONS } from '../../../utils/constants';
import { criarItinerario } from '../../../services/itinerarios';

export default function CadastrarItinerarioScreen() {
  const { t } = useTranslation('itinerarios');
  const [nome, setNome] = useState('');
  const [horarioInicio, setHorarioInicio] = useState('');
  const [horarioFim, setHorarioFim] = useState('');
  const [tipoViagem, setTipoViagem] = useState('TO_SCHOOL');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const next = {};
    if (!isRequired(nome)) next.nome = t('formulario.erroNome');
    if (!horarioInicio) next.horarioInicio = t('formulario.erroHorarioInicio');
    if (!horarioFim) next.horarioFim = t('formulario.erroHorarioFim');
    if (horarioInicio && horarioFim && horarioFim <= horarioInicio) {
      next.horarioFim = t('formulario.erroHorarioFimMenor');
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await criarItinerario({
        name: nome.trim(),
        startTime: `${horarioInicio}:00`,
        endTime: `${horarioFim}:00`,
        routeType: tipoViagem,
      });
      Alert.alert(t('cadastro.sucessoTitulo'), t('cadastro.sucessoMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert(t('cadastro.erroCriar'), e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader title={t('cadastro.titulo')} subtitle={t('cadastro.subtitulo')} />

      <Input
        label={t('cadastro.nome')}
        placeholder={t('cadastro.nomePlaceholder')}
        value={nome}
        onChangeText={setNome}
        error={errors.nome}
      />

      <View style={styles.row}>
        <View style={styles.col}>
          <Select
            label={t('formulario.horarioInicio')}
            placeholder="--:--"
            value={horarioInicio}
            options={HORARIO_OPTIONS}
            onChange={setHorarioInicio}
            error={errors.horarioInicio}
          />
        </View>
        <View style={styles.col}>
          <Select
            label={t('formulario.horarioFim')}
            placeholder="--:--"
            value={horarioFim}
            options={HORARIO_OPTIONS}
            onChange={setHorarioFim}
            error={errors.horarioFim}
          />
        </View>
      </View>

      <Select
        label={t('formulario.tipoViagem')}
        value={tipoViagem}
        options={TIPO_VIAGEM_OPTIONS}
        onChange={setTipoViagem}
      />

      <Button title={t('cadastro.salvar')} onPress={submit} loading={loading} style={styles.submit} />
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  submit: { marginTop: 12, borderRadius: 14 },
});
