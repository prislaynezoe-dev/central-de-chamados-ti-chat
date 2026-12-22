/* Modo demonstração: arquivos dos materiais ficam no IndexedDB deste navegador
   (o localStorage é pequeno demais para vídeo e PDF). */
function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open('elo-demo-arquivos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('arquivos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(new Error('Este navegador não deixou guardar o arquivo.'));
  });
}
async function usar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  try {
    return await new Promise<T>((ok, erro) => {
      const r = f(db.transaction('arquivos', modo).objectStore('arquivos'));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(new Error('Este navegador não deixou guardar o arquivo.'));
    });
  } finally {
    db.close();
  }
}
export const guardarArquivoDemo = (chave: string, f: Blob) => usar('readwrite', (s) => s.put(f, chave));
export const lerArquivoDemo = (chave: string) => usar<Blob | undefined>('readonly', (s) => s.get(chave));
export const apagarArquivoDemo = (chave: string) => usar('readwrite', (s) => s.delete(chave));
export const limparArquivosDemo = () => usar('readwrite', (s) => s.clear());
