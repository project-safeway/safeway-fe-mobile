import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../../components/BackHeader';
import { EscolaForm } from '../../../../components/EscolaForm';
import { KeyboardScreen } from '../../../../components/KeyboardScreen';
import { EstadoCarregamento } from '../../../../components/EstadoCarregamento';
import { useCarregar } from '../../../../hooks/useCarregar';
import { atualizarEscola, buscarEscola } from '../../../../services/escolas';

export default function EdicaoEscolaScreen() {
  const { t } = useTranslation('alunos');
  const { id } = useLocalSearchParams();
  const { dados: escola, erro, recarregar } = useCarregar(() => buscarEscola(id), [id]);

  const salvar = async (payload) => {
    try {
      await atualizarEscola(id, payload);
      Alert.alert(t('editarEscola.sucessoTitulo'), t('editarEscola.sucessoMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert(t('editarEscola.erroTitulo'), e.message);
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader title={t('editarEscola.titulo')} subtitle={t('editarEscola.subtitulo')} />
      {escola ? (
        <EscolaForm
          initialValues={escola}
          submitLabel={t('editarEscola.salvar')}
          onSubmit={salvar}
          onCancel={() => router.back()}
        />
      ) : (
        <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
      )}
    </KeyboardScreen>
  );
}
