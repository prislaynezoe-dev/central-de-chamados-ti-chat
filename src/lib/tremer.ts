/** "Chamar a atenção": treme a tela do ELO por cerca de 1 segundo, como no MSN.
 *  Se o ELO estiver em outra aba ou minimizado, treme assim que a pessoa voltar. */

const reduzMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let pendente = false;

export function tremerTela() {
  if (document.visibilityState !== 'visible') {
    if (pendente) return;
    pendente = true;
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', aoVoltar);
      pendente = false;
      setTimeout(tremerTela, 250);
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return;
  }

  // Quem desligou as animações do sistema vê uma borda piscando devagar, sem tremor
  if (reduzMovimento()) {
    const borda = document.createElement('div');
    borda.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;box-shadow:inset 0 0 0 6px #22D3EE';
    document.body.appendChild(borda);
    borda.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 1 }, { opacity: 0 }], { duration: 2000 }).onfinish = () => borda.remove();
    return;
  }

  const passos: Keyframe[] = [];
  for (let i = 0; i <= 20; i++) {
    const forca = i === 20 ? 0 : 11 * (1 - (i / 20) * 0.6);
    const x = i % 2 ? forca : -forca;
    const y = [0, forca * 0.6, 0, -forca * 0.6][i % 4];
    passos.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
  }
  // cada bloco treme sozinho: assim as barras fixas não saem do lugar em telas roladas
  document.querySelectorAll<HTMLElement>('#root > div > *, [data-tremer]').forEach((el) => el.animate(passos, { duration: 900, easing: 'linear' }));
}
