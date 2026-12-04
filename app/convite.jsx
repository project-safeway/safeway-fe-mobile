import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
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

function mensagemStatusIndisponivel(status, t) {
  if (status === 'EXPIRED') return t('convite.statusExpirado');
  if (status === 'CANCELLED') return t('convite.statusCancelado');
  if (status === 'COMPLETED' || status === 'AWAITING_APPROVAL') {
    return t('convite.statusUtilizado');
  }
  return null;
}

export default function ConviteResponsavelScreen() {
  const { t } = useTranslation('auth');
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
        const indisponivel = mensagemStatusIndisponivel(dados?.status, t);
        if (indisponivel) {
          setErros({ token: indisponivel });
          Alert.alert(t('convite.indisponivelTitulo'), indisponivel);
          return;
        }
        setConvite(dados);
      })
      .catch((e) => {
        if (!ativo) return;
        setErros({ token: e.message });
        Alert.alert(t('convite.invalidoTitulo'), e.message);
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
      setErros({ token: t('convite.informeCodigo') });
      return;
    }
    if (limpo !== token) setToken(limpo);
    setErros({});
    setConsultando(true);
    try {
      const dados = await consultarConvitePublico(limpo);
      const indisponivel = mensagemStatusIndisponivel(dados?.status, t);
      if (indisponivel) {
        setErros({ token: indisponivel });
        Alert.alert(t('convite.indisponivelTitulo'), indisponivel);
        return;
      }
      setConvite(dados);
    } catch (e) {
      Alert.alert(t('convite.invalidoTitulo'), e.message);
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
        aguardando ? t('convite.enviadoTitulo') : t('convite.ativadaTitulo'),
        aguardando ? t('convite.enviadoMensagem') : t('convite.ativadaMensagem'),
        [{ text: t('irParaLogin'), onPress: () => router.replace('/login') }]
      );
    } catch (e) {
      Alert.alert(t('convite.erroAceitar'), e.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <KeyboardScreen edges={['top', 'bottom']}>
      <BackHeader
        title={t('convite.titulo')}
        subtitle={t('convite.subtitulo')}
        onBack={voltar}
      />

      {!convite ? (
        <Card>
          <Input
            label={t('convite.codigo')}
            placeholder={t('convite.codigoPlaceholder')}
            value={token}
            onChangeText={setToken}
            leftIcon="ticket-outline"
            autoCapitalize="none"
            autoCorrect={false}
            error={erros.token}
          />
          <Button title={t('convite.validar')} onPress={buscarConvite} loading={consultando} />
        </Card>
      ) : (
        <>
          <Card style={styles.infoCard}>
            <Text style={styles.infoLabel}>{t('convite.validado')}</Text>
            <Text style={styles.infoTitle}>{convite.driverName || t('convite.motoristaPadrao')}</Text>
            {convite.studentName ? (
              <Text style={styles.infoMeta}>
                {t('convite.alunoVinculado', { nome: convite.studentName })}
              </Text>
            ) : (
              <Text style={styles.infoMeta}>{t('convite.conviteAberto')}</Text>
            )}
          </Card>

          <Input
            label={t('convite.nome')}
            value={nome}
            onChangeText={setNome}
            leftIcon="person-outline"
            error={erros.nome}
          />
          <Input
            label={t('convite.email')}
            value={email}
            onChangeText={setEmail}
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={erros.email}
          />
          <Input
            label={t('convite.telefone')}
            placeholder={t('campos.telefonePlaceholder')}
            value={telefone}
            onChangeText={(v) => setTelefone(maskPhone(v))}
            leftIcon="call-outline"
            keyboardType="phone-pad"
            error={erros.telefone}
          />
          <Input
            label={t('convite.senha')}
            value={senha}
            onChangeText={setSenha}
            leftIcon="lock-closed-outline"
            isPassword
            error={erros.senha}
          />

          {ehGenerico ? (
            <Card style={styles.enderecoCard}>
              <Text style={styles.sectionTitle}>{t('convite.enderecoTitulo')}</Text>
              <Input
                label={t('convite.cep')}
                placeholder="00000-000"
                value={endereco.cep}
                onChangeText={(v) => setCampoEndereco('cep', maskCEP(v))}
                keyboardType="number-pad"
                error={erros.cep}
              />
              <Input
                label={t('convite.logradouro')}
                placeholder={t('convite.logradouroPlaceholder')}
                value={endereco.logradouro}
                onChangeText={(v) => setCampoEndereco('logradouro', v)}
                error={erros.logradouro}
              />
              <View style={styles.row}>
                <View style={styles.colSmall}>
                  <Input
                    label={t('convite.numero')}
                    value={endereco.numero}
                    onChangeText={(v) => setCampoEndereco('numero', v)}
                    error={erros.numero}
                  />
                </View>
                <View style={styles.colLarge}>
                  <Input
                    label={t('convite.complemento')}
                    placeholder={t('convite.complementoPlaceholder')}
                    value={endereco.complemento}
                    onChangeText={(v) => setCampoEndereco('complemento', v)}
                  />
                </View>
              </View>
              <Input
                label={t('convite.bairro')}
                value={endereco.bairro}
                onChangeText={(v) => setCampoEndereco('bairro', v)}
                error={erros.bairro}
              />
              <View style={styles.row}>
                <View style={styles.colLarge}>
                  <Input
                    label={t('convite.cidade')}
                    value={endereco.cidade}
                    onChangeText={(v) => setCampoEndereco('cidade', v)}
                    error={erros.cidade}
                  />
                </View>
                <View style={styles.colSmall}>
                  <Input
                    label={t('convite.uf')}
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
              title={t('convite.trocarCodigo')}
              variant="outline"
              onPress={() => {
                setConvite(null);
                setErros({});
              }}
              disabled={enviando}
              style={styles.btn}
            />
            <Button
              title={t('convite.concluir')}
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
