import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { EscolaForm } from '../../../components/EscolaForm';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { criarEscola } from '../../../services/escolas';

export default function CadastroEscolaScreen() {
  const { t } = useTranslation('alunos');

  const cadastrar = async (payload) => {
    try {
      await criarEscola(payload);
      Alert.alert(t('cadastrarEscola.sucessoTitulo'), t('cadastrarEscola.sucessoMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    } catch (erro) {
      Alert.alert(t('cadastrarEscola.erroTitulo'), erro.message);
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader title={t('cadastrarEscola.titulo')} subtitle={t('cadastrarEscola.subtitulo')} />
      <EscolaForm submitLabel={t('cadastrarEscola.titulo')} onSubmit={cadastrar} />
    </KeyboardScreen>
  );
}
