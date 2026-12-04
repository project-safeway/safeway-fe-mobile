import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../components/BackHeader';
import { AlunoForm } from '../../../components/AlunoForm';
import { KeyboardScreen } from '../../../components/KeyboardScreen';
import { useCarregar } from '../../../hooks/useCarregar';
import { listarEscolas } from '../../../services/escolas';
import { criarAluno } from '../../../services/alunos';

export default function CadastroAlunoScreen() {
  const { t } = useTranslation('alunos');
  const { dados: escolas, erro: erroEscolas, recarregar } = useCarregar(listarEscolas);

  const cadastrar = async ({ payload }) => {
    try {
      await criarAluno(payload);
      Alert.alert(t('cadastrarAluno.sucessoTitulo'), t('cadastrarAluno.sucessoMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    } catch (erro) {
      Alert.alert(t('cadastrarAluno.erroTitulo'), erro.message);
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader title={t('cadastrarAluno.titulo')} subtitle={t('cadastrarAluno.subtitulo')} />
      <AlunoForm
        escolas={escolas}
        erroEscolas={erroEscolas}
        onRecarregarEscolas={recarregar}
        submitLabel={t('cadastrarAluno.titulo')}
        onSubmit={cadastrar}
      />
    </KeyboardScreen>
  );
}
