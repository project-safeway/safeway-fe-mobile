import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BackHeader } from '../components/BackHeader';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Input } from '../components/Input';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { colors } from '../constants/colors';
import { aceitarConvitePublico, consultarConvitePublico } from '../services/responsavel';
import { maskPhone } from '../utils/formatters';
import { extrairTokenConvite } from '../utils/responsavel';
import { isRequired, isValidEmail, isValidPhone } from '../utils/validators';

export default function ConviteResponsavelScreen() {
  const { token: tokenParam } = useLocalSearchParams();
  const tokenDoLink = extrairTokenConvite(tokenParam);

  const [token, setToken] = useState(tokenDoLink);
  const [convite, setConvite] = useState(null);
  const [consultando, setConsultando] = useState(false);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!tokenDoLink) return undefined;

    let ativo = true;
    setToken(tokenDoLink);
    setConvite(null);
    setErros({});
    setConsultando(true);

    consultarConvitePublico(tokenDoLink)
      .then((dados) => {
        if (ativo) setConvite(dados);
      })
      .catch((e) => {
        if (!ativo) return;
        setErros({ token: e.message });
        Alert.alert('Convite inválido', e.message);
      })
      .finally(() => {
        if (ativo) setConsultando(false);
      });

    return () => {
      ativo = false;
    };
  }, [tokenDoLink]);

  const voltar = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  const buscarConvite = async () => {
    const limpo = extrairTokenConvite(token);
    if (!limpo) {
      setErros({ token: 'Informe o código do convite recebido do motorista' });
      return;
    }
    if (limpo !== token) setToken(limpo);
    setErros({});
    setConsultando(true);
    try {
      const dados = await consultarConvitePublico(limpo);
      setConvite(dados);
    } catch (e) {
      Alert.alert('Convite inválido', e.message);
    } finally {
      setConsultando(false);
    }
  };

  const concluirCadastro = async () => {
    const next = {};
    if (!isRequired(nome)) next.nome = 'Nome obrigatório';
    if (!isValidEmail(email)) next.email = 'E-mail inválido';
    if (!isValidPhone(telefone)) next.telefone = 'Telefone inválido';
    if (!senha || senha.length < 8) next.senha = 'A senha deve ter no mínimo 8 caracteres';
    setErros(next);
    if (Object.keys(next).length) return;

    setEnviando(true);
    try {
      const resposta = await aceitarConvitePublico(extrairTokenConvite(token), {
        name: nome.trim(),
        email: email.trim(),
        password: senha,
        primaryPhoneNumber: telefone.replace(/\D/g, ''),
      });
      const aguardando = resposta?.status === 'AWAITING_APPROVAL';
      Alert.alert(
        aguardando ? 'Cadastro enviado!' : 'Conta ativada!',
        aguardando
          ? 'Seu cadastro foi enviado para aprovação do motorista. Assim que aprovado, seus filhos aparecerão no app.'
          : 'Seu acesso de responsável já está pronto. Faça login com seu e-mail e senha.',
        [{ text: 'Ir para o login', onPress: () => router.replace('/login') }]
      );
    } catch (e) {
      Alert.alert('Não foi possível aceitar o convite', e.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <KeyboardScreen edges={['top', 'bottom']}>
      <BackHeader
        title="Acesso do Responsável"
        subtitle="Use o código de convite enviado pelo motorista da van"
        onBack={voltar}
      />

      {!convite ? (
        <Card>
          <Input
            label="Código do convite *"
            placeholder="Cole aqui o código ou link recebido"
            value={token}
            onChangeText={setToken}
            leftIcon="ticket-outline"
            autoCapitalize="none"
            autoCorrect={false}
            error={erros.token}
          />
          <Button title="Validar convite" onPress={buscarConvite} loading={consultando} />
        </Card>
      ) : (
        <>
          <Card style={styles.infoCard}>
            <Text style={styles.infoLabel}>Convite validado</Text>
            <Text style={styles.infoTitle}>{convite.driverName || 'Transporte Escolar SafeWay'}</Text>
            {convite.studentName ? (
              <Text style={styles.infoMeta}>Aluno vinculado: {convite.studentName}</Text>
            ) : null}
          </Card>

          <Input
            label="Seu nome completo *"
            value={nome}
            onChangeText={setNome}
            leftIcon="person-outline"
            error={erros.nome}
          />
          <Input
            label="E-mail *"
            value={email}
            onChangeText={setEmail}
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={erros.email}
          />
          <Input
            label="Telefone (WhatsApp) *"
            placeholder="(11) 99999-9999"
            value={telefone}
            onChangeText={(v) => setTelefone(maskPhone(v))}
            leftIcon="call-outline"
            keyboardType="phone-pad"
            error={erros.telefone}
          />
          <Input
            label="Crie uma senha (mín. 8 caracteres) *"
            value={senha}
            onChangeText={setSenha}
            leftIcon="lock-closed-outline"
            isPassword
            error={erros.senha}
          />

          <View style={styles.actions}>
            <Button
              title="Trocar código"
              variant="outline"
              onPress={() => setConvite(null)}
              disabled={enviando}
              style={styles.btn}
            />
            <Button
              title="Concluir cadastro"
              onPress={concluirCadastro}
              loading={enviando}
              style={styles.btn}
            />
          </View>
        </>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  infoCard: { backgroundColor: colors.successSoft, borderColor: colors.successBg, marginBottom: 16 },
  infoLabel: { fontSize: 11, fontWeight: '700', color: colors.successAlt, textTransform: 'uppercase' },
  infoTitle: { marginTop: 2, fontSize: 16, fontWeight: '700', color: colors.text },
  infoMeta: { marginTop: 2, fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, borderRadius: 14 },
});
