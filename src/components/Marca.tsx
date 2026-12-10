/** Marca ELO (arquivos oficiais do kit em /public/marca).
 *  negativo = versão para fundos escuros (azul marinho). */
export function Marca({ tamanho = 40, negativo = false, className = '' }: { tamanho?: number; negativo?: boolean; className?: string }) {
  return (
    <img src={negativo ? '/marca/icone-negativo.png' : '/marca/icone.png'} width={tamanho} height={tamanho} alt="" aria-hidden
      className={`shrink-0 object-contain ${className}`} />
  );
}

/** Logo horizontal "elo". Altura em px; a largura acompanha a proporção do logo. */
export function MarcaComNome({ negativo = false, altura = 32, className = '' }: { negativo?: boolean; altura?: number; className?: string }) {
  return (
    <img src={negativo ? '/marca/logo-horizontal-negativo.png' : '/marca/logo-horizontal.png'} alt="ELO"
      style={{ height: altura, width: 'auto' }} className={`shrink-0 ${negativo ? '' : 'dark:hidden'} ${className}`} />
  );
}
