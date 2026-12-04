import { useCallback, useEffect, useRef, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { useTranslation } from 'react-i18next';

// No Expo Go o módulo nativo não existe e importar a lib direto derrubaria o app.
const Reconhecimento = requireOptionalNativeModule('ExpoSpeechRecognition')
  ? require('expo-speech-recognition').ExpoSpeechRecognitionModule
  : null;

const CHAVES_ERRO = {
  'not-allowed': 'voz.erros.semPermissao',
  'service-not-allowed': 'voz.erros.servicoIndisponivel',
  'language-not-supported': 'voz.erros.idiomaNaoSuportado',
  network: 'voz.erros.semConexao',
  'no-speech': 'voz.erros.naoOuvi',
  'speech-timeout': 'voz.erros.naoOuvi',
  busy: 'voz.erros.ocupado',
};

/**
 * Fala → texto usando o reconhecimento de voz do próprio aparelho.
 * @param {Object} opcoes
 * @param {(texto: string) => void} opcoes.onTextoFinal chamado quando a fala termina com algum texto
 * @param {string[]} [opcoes.palavrasEsperadas] nomes que o reconhecedor deve priorizar
 */
export function useTranscricao({ onTextoFinal, palavrasEsperadas = [] }) {
  const { t } = useTranslation('assistente');
  const [ouvindo, setOuvindo] = useState(false);
  const [textoParcial, setTextoParcial] = useState('');
  const [erro, setErro] = useState(null);
  const textoRef = useRef('');
  const onTextoFinalRef = useRef(onTextoFinal);
  onTextoFinalRef.current = onTextoFinal;

  useEffect(() => {
    if (!Reconhecimento) return undefined;

    const assinaturas = [
      Reconhecimento.addListener('start', () => {
        textoRef.current = '';
        setTextoParcial('');
        setErro(null);
        setOuvindo(true);
      }),
      Reconhecimento.addListener('result', (evento) => {
        const texto = evento.results?.[0]?.transcript ?? '';
        textoRef.current = texto;
        setTextoParcial(texto);
      }),
      Reconhecimento.addListener('error', (evento) => {
        if (evento.error === 'aborted') return;
        setErro(CHAVES_ERRO[evento.error] ?? 'voz.erros.naoEntendi');
        console.warn('[voz]', evento.error, evento.message);
      }),
      Reconhecimento.addListener('end', () => {
        setOuvindo(false);
        setTextoParcial('');
        const texto = textoRef.current.trim();
        textoRef.current = '';
        if (texto) onTextoFinalRef.current?.(texto);
      }),
    ];

    return () => {
      assinaturas.forEach((assinatura) => assinatura.remove());
      Reconhecimento.abort();
    };
  }, []);

  const iniciar = useCallback(async () => {
    if (!Reconhecimento) {
      setErro('voz.erros.expoGo');
      return;
    }
    setErro(null);
    const permissao = await Reconhecimento.requestPermissionsAsync();
    if (!permissao.granted) {
      setErro(CHAVES_ERRO['not-allowed']);
      return;
    }
    Reconhecimento.start({
      lang: 'pt-BR',
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: palavrasEsperadas,
    });
  }, [palavrasEsperadas]);

  const parar = useCallback(() => {
    Reconhecimento?.stop();
  }, []);

  return {
    disponivel: Boolean(Reconhecimento),
    ouvindo,
    textoParcial,
    erro: erro ? t(erro) : null,
    iniciar,
    parar,
  };
}
