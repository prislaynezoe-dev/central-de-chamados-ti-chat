const CHAVE = 'central-chamados-som';
let ctx: AudioContext | null = null;

export const somLigado = () => localStorage.getItem(CHAVE) !== 'desligado';
export function definirSom(ligado: boolean) {
  localStorage.setItem(CHAVE, ligado ? 'ligado' : 'desligado');
}

/** "Plim" curto e discreto, gerado na hora (sem arquivo de áudio) */
export function tocarPlim() {
  if (!somLigado()) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
    ganho.gain.setValueAtTime(0.0001, t);
    ganho.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
    ganho.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(ganho).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  } catch {
    /* navegador sem áudio: tudo bem */
  }
}

/** "Chamar a atenção": dois zumbidos graves e curtos, como a campainha do MSN */
export function tocarChamada() {
  if (!somLigado()) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t0 = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.3;
      const osc = ctx.createOscillator();
      const tremor = ctx.createOscillator();
      const forca = ctx.createGain();
      const ganho = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, t);
      tremor.frequency.setValueAtTime(28, t);
      forca.gain.setValueAtTime(110, t);
      tremor.connect(forca).connect(osc.frequency);
      ganho.gain.setValueAtTime(0.0001, t);
      ganho.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      ganho.gain.setValueAtTime(0.3, t + 0.2);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(ganho).connect(ctx.destination);
      osc.start(t); tremor.start(t);
      osc.stop(t + 0.28); tremor.stop(t + 0.28);
    }
  } catch {
    /* navegador sem áudio: tudo bem */
  }
}

/** Alarme alto e repetido (notas com prazo). Toca até parar() ou por 2 minutos.
 *  Não depende da chave "Som a cada nova mensagem": alarme sempre toca. */
export function tocarAlarme(): () => void {
  let parado = false;
  let vezes = 0;
  const bip = () => {
    if (parado) return;
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const t0 = ctx.currentTime;
      // três bipes fortes, em dois tons, como um despertador
      for (let i = 0; i < 3; i++) {
        const t = t0 + i * 0.22;
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(i % 2 ? 1046 : 880, t);
        ganho.gain.setValueAtTime(0.0001, t);
        ganho.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
        ganho.gain.setValueAtTime(0.5, t + 0.15);
        ganho.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(ganho).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      }
    } catch {
      /* navegador sem áudio */
    }
    if (++vezes < 80) setTimeout(bip, 1500);
  };
  bip();
  return () => { parado = true; };
}
