import { Share } from 'react-native';
import { File, Paths } from 'expo-file-system';

/**
 * Salva um relatório CSV na pasta de documentos do app e abre o menu nativo de compartilhamento.
 * @param {{ nomeArquivo: string, titulo: string, conteudo: string }} opcoes
 */
export async function exportarArquivoTexto({ nomeArquivo, titulo, conteudo }) {
  let caminhoSalvo = null;
  try {
    const arquivo = new File(Paths.document, nomeArquivo);
    if (!arquivo.exists) arquivo.create();
    arquivo.write(conteudo);
    caminhoSalvo = arquivo.uri;
  } catch (erro) {
    console.warn('[exportacao] não foi possível salvar arquivo local:', erro.message);
  }

  await Share.share({
    title: titulo,
    message: conteudo,
  });

  return caminhoSalvo;
}
