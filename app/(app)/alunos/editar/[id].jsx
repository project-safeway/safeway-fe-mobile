import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackHeader } from '../../../../components/BackHeader';
import { AlunoForm } from '../../../../components/AlunoForm';
import { KeyboardScreen } from '../../../../components/KeyboardScreen';
import { EstadoCarregamento } from '../../../../components/EstadoCarregamento';
import { useCarregar } from '../../../../hooks/useCarregar';
import { atualizarAlunoCompleto, buscarAluno } from '../../../../services/alunos';
import { listarEscolas } from '../../../../services/escolas';

async function carregarDadosEdicao(id) {
  const [aluno, escolas] = await Promise.all([buscarAluno(id), listarEscolas()]);
  return { aluno, escolas };
}

export default function EdicaoAlunoScreen() {
  const { t } = useTranslation('alunos');
  const { id } = useLocalSearchParams();
  const { dados, erro, recarregar } = useCarregar(() => carregarDadosEdicao(id), [id]);

  const salvar = async ({ payload, alteracoesResponsaveis }) => {
    try {
      await atualizarAlunoCompleto(id, payload, alteracoesResponsaveis);
      Alert.alert(t('editarAluno.sucessoTitulo'), t('editarAluno.sucessoMensagem'), [
        { text: t('comum:acoes.ok'), onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert(
        e.parcial ? t('editarAluno.erroParcialTitulo') : t('editarAluno.erroTitulo'),
        e.message
      );
    }
  };

  return (
    <KeyboardScreen>
      <BackHeader title={t('editarAluno.titulo')} subtitle={t('editarAluno.subtitulo')} />
      {dados ? (
        <AlunoForm
          initialValues={dados.aluno}
          escolas={dados.escolas}
          submitLabel={t('editarAluno.salvar')}
          onSubmit={salvar}
          onCancel={() => router.back()}
        />
      ) : (
        <EstadoCarregamento erro={erro} onTentarNovamente={recarregar} />
      )}
    </KeyboardScreen>
  );
}
