import { Alert, Platform, Share } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { t } from '../i18n/traduzir';

function ehCancelamentoUsuario(erro) {
  const msg = String(erro?.message || erro || '').toLowerCase();
  return msg.includes('cancel') || msg.includes('abort') || msg.includes('dismiss');
}

function gravarArquivoLocal(nomeArquivo, conteudo) {
  const arquivo = new File(Paths.cache, nomeArquivo);
  arquivo.create({ intermediates: true, overwrite: true });
  arquivo.write(conteudo);
  return arquivo;
}

function baixarNoNavegador(nomeArquivo, conteudo, mimeType) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([conteudo], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Exporta um relatório real:
 * - Arquivos `.csv`: gera e salva/compartilha o arquivo `.csv` real (Android: escolhe a pasta via
 *   Storage Access Framework e oferece abrir em planilha; iOS: anexa o `.csv` na folha de
 *   compartilhamento; Web: download direto).
 * - Arquivos `.txt`: compartilha o resumo formatado como texto.
 *
 * @param {{ nomeArquivo: string, titulo: string, conteudo: string }} opcoes
 */
export async function exportarArquivoTexto({ nomeArquivo, titulo, conteudo }) {
  const ehCsv = String(nomeArquivo || '').toLowerCase().endsWith('.csv');
  const mimeType = ehCsv ? 'text/csv' : 'text/plain';

  if (Platform.OS === 'web') {
    if (baixarNoNavegador(nomeArquivo, conteudo, mimeType)) {
      return nomeArquivo;
    }
    await Share.share({ title: titulo, message: conteudo });
    return null;
  }

  if (!ehCsv) {
    let caminhoSalvo = null;
    try {
      caminhoSalvo = gravarArquivoLocal(nomeArquivo, conteudo).uri;
    } catch (erro) {
      console.warn('[exportacao] não foi possível salvar cópia local do resumo:', erro.message);
    }
    await Share.share({ title: titulo, message: conteudo });
    return caminhoSalvo;
  }

  const arquivoCache = gravarArquivoLocal(nomeArquivo, conteudo);

  if (Platform.OS === 'ios') {
    await Share.share({
      title: titulo,
      url: arquivoCache.uri,
    });
    return arquivoCache.uri;
  }

  try {
    const diretorio = await Directory.pickDirectoryAsync();
    const arquivoDestino = diretorio.createFile(nomeArquivo, mimeType);
    arquivoDestino.write(conteudo);

    const podeAbrir = await arquivoCache.canPreview({ mimeType }).catch(() => false);
    const botoes = podeAbrir
      ? [
          { text: t('comum:acoes.fechar'), style: 'cancel' },
          {
            text: t('financeiro:exportacao.abrirArquivo'),
            onPress: () => {
              arquivoCache
                .preview({ title: titulo, mimeType })
                .catch((e) => Alert.alert(t('financeiro:exportacao.erroAbrirCsv'), e.message));
            },
          },
        ]
      : [{ text: t('comum:acoes.ok') }];

    Alert.alert(
      t('financeiro:exportacao.csvSalvoTitulo'),
      t('financeiro:exportacao.csvSalvoMensagem', { nome: nomeArquivo }),
      botoes
    );
    return arquivoDestino.uri;
  } catch (erro) {
    if (ehCancelamentoUsuario(erro)) {
      return null;
    }

    const podeAbrir = await arquivoCache.canPreview({ mimeType }).catch(() => false);
    if (podeAbrir) {
      await arquivoCache.preview({ title: titulo, mimeType });
      return arquivoCache.uri;
    }

    throw new Error(
      t('financeiro:exportacao.erroSalvar', {
        detalhe: erro?.message || t('financeiro:exportacao.erroDesconhecido'),
      })
    );
  }
}
