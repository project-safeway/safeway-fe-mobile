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
import { maskCEP, maskPhone } from '../utils/formatters';
import {
  criarEnderecoConviteVazio,
  extrairTokenConvite,
  montarPayloadAceiteConvite,
  validarAceiteConvite,
} from '../utils/responsavel';

function mensagemStatusIndisponivel(status) {
  if (status === 'EXPIRED') return 'Este convite expirou. Peça um novo código ao motorista.';
  if (status === 'CANCELLED') return 'Este convite foi cancelado pelo motorista.';
  if (status === 'COMPLETED' || status === 'AWAITING_APPROVAL') {
    return 'Este convite já foi utilizado.';
  }
  return null;
}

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
  const [endereco, setEndereco] = useState(criarEnderecoConviteVazio);
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);

  const setCampoEndereco = (campo, valor) =>
    setEndereco((prev) => ({ ...prev, [campo]: valor }));

  useEffect(() => {
    if (!tokenDoLink) return undefined;

    let ativo = true;
    setToken(tokenDoLink);
    setConvite(null);
    setErros({});
    setConsultando(true);

    consultarConvitePublico(tokenDoLink)
      .then((dados) => {
        if (!ativo) return;
        const indisponivel = mensagemStatusIndisponivel(dados?.status);
        if (indisponivel) {
          setErros({ token: indisponivel });
          Alert.alert('Convite indisponível', indisponivel);
          return;
        }
        setConvite(dados);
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
      const indisponivel = mensagemStatusIndisponivel(dados?.status);
      if (indisponivel) {
        setErros({ token: indisponivel });
        Alert.alert('Convite indisponível', indisponivel);
        return;
      }
      setConvite(dados);
    } catch (e) {
      Alert.alert('Convite inválido', e.message);
    } finally {
      setConsultando(false);
    }
  };

  const ehGenerico = convite?.type === 'GENERIC';

  const concluirCadastro = async () => {
    const next = validarAceiteConvite({
      tipoConvite: convite?.type,
      nome,
      email,
      telefone,
      senha,
      endereco,
    });
    setErros(next);
    if (Object.keys(next).length) return;

    setEnviando(true);
    try {
      const payload = montarPayloadAceiteConvite({
        tipoConvite: convite?.type,
        nome,
        email,
        telefone,
        senha,
        endereco,
      });
      const resposta = await aceitarConvitePublico(extrairTokenConvite(token), payload);
      const aguardando = resposta?.status === 'AWAITING_APPROVAL' || resposta?.awaitingApproval;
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
            ) : (
              <Text style={styles.infoMeta}>
                Convite aberto — após o cadastro, o motorista aprovará o vínculo com seu(s) filho(s).
              </Text>
            )}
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

          {ehGenerico ? (
            <Card style={styles.enderecoCard}>
              <Text style={styles.sectionTitle}>Endereço de embarque/desembarque</Text>
              <Input
                label="CEP *"
                placeholder="00000-000"
                value={endereco.cep}
                onChangeText={(v) => setCampoEndereco('cep', maskCEP(v))}
                keyboardType="number-pad"
                error={erros.cep}
              />
              <Input
                label="Logradouro *"
                placeholder="Rua, Avenida..."
                value={endereco.logradouro}
                onChangeText={(v) => setCampoEndereco('logradouro', v)}
                error={erros.logradouro}
              />
              <View style={styles.row}>
                <View style={styles.colSmall}>
                  <Input
                    label="Número *"
                    value={endereco.numero}
                    onChangeText={(v) => setCampoEndereco('numero', v)}
                    error={erros.numero}
                  />
                </View>
                <View style={styles.colLarge}>
                  <Input
                    label="Complemento"
                    placeholder="Apto, bloco..."
                    value={endereco.complemento}
                    onChangeText={(v) => setCampoEndereco('complemento', v)}
                  />
                </View>
              </View>
              <Input
                label="Bairro *"
                value={endereco.bairro}
                onChangeText={(v) => setCampoEndereco('bairro', v)}
                error={erros.bairro}
              />
              <View style={styles.row}>
                <View style={styles.colLarge}>
                  <Input
                    label="Cidade *"
                    value={endereco.cidade}
                    onChangeText={(v) => setCampoEndereco('cidade', v)}
                    error={erros.cidade}
                  />
                </View>
                <View style={styles.colSmall}>
                  <Input
                    label="UF *"
                    placeholder="SP"
                    value={endereco.uf}
                    onChangeText={(v) => setCampoEndereco('uf', v.toUpperCase().slice(0, 2))}
                    autoCapitalize="characters"
                    error={erros.uf}
                  />
                </View>
              </View>
            </Card>
          ) : null}

          <View style={styles.actions}>
            <Button
              title="Trocar código"
              variant="outline"
              onPress={() => {
                setConvite(null);
                setErros({});
              }}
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
  enderecoCard: { marginTop: 4, marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10 },
  colSmall: { flex: 1 },
  colLarge: { flex: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, borderRadius: 14 },
});
