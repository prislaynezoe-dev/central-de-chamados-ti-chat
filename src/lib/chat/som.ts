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
