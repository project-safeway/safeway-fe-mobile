import { File, Paths } from 'expo-file-system';

const NOME_ARQUIVO = 'safeway-fila-presencas.json';

function obterArquivo() {
  try {
    return new File(Paths.document, NOME_ARQUIVO);
  } catch {
    return null;
  }
}

/** Lê a fila de presenças pendentes salva localmente (retorna [] se inexistente ou corrompida). */
export async function carregarFilaOffline() {
  const arquivo = obterArquivo();
  if (!arquivo || !arquivo.exists) return [];
  try {
    const conteudo = await arquivo.text();
    const dados = JSON.parse(conteudo);
    return Array.isArray(dados) ? dados : [];
  } catch {
    return [];
  }
}

/** Persiste a fila de presenças pendentes no armazenamento local do app. */
export function salvarFilaOffline(fila) {
  const arquivo = obterArquivo();
  if (!arquivo) return;
  try {
    if (!Array.isArray(fila) || fila.length === 0) {
      if (arquivo.exists) arquivo.delete();
      return;
    }
    if (!arquivo.exists) arquivo.create();
    arquivo.write(JSON.stringify(fila));
  } catch (erro) {
    console.warn('[chamada] não foi possível salvar fila offline:', erro.message);
  }
}
