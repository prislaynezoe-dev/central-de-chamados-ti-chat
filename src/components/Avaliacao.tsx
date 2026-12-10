import { useState } from 'react';
import { api } from '../lib/api';
import { useAviso } from '../lib/aviso';
import { Girando, MensagemErro, textoErro } from './ui';

const CARINHAS = [
  { nota: 1, emoji: '😞', rotulo: 'Ruim' },
  { nota: 2, emoji: '😐', rotulo: 'Mais ou menos' },
  { nota: 3, emoji: '🙂', rotulo: 'Bom' },
];

export function Avaliacao({ chamadoId, aoAvaliar, aoReabrir }: { chamadoId: number; aoAvaliar: () => void; aoReabrir: () => void }) {
  const [nota, setNota] = useState<number | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const aviso = useAviso();

  async function enviar() {
    if (!nota) return;
    setEnviando(true);
    try {
      await api.avaliar(chamadoId, nota, comentario);
      aviso('Obrigado pela avaliação!');
      aoAvaliar();
    } catch (e) {
      setErro(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="cartao p-5 animate-surgir" aria-labelledby="titulo-avaliacao">
      <h2 id="titulo-avaliacao" className="text-lg font-semibold">Deu certo? Como foi o atendimento?</h2>
      <div className="mt-3 flex gap-3" role="radiogroup" aria-label="Sua avaliação">
        {CARINHAS.map((c) => (
          <button
            key={c.nota}
            role="radio"
            aria-checked={nota === c.nota}
            aria-label={c.rotulo}
            onClick={() => setNota(c.nota)}
            className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl text-3xl transition hover:scale-110 ${
              nota === c.nota ? 'scale-110 bg-brand-50 ring-2 ring-brand-600 dark:bg-slate-700 dark:ring-brand-400' : 'bg-slate-50 dark:bg-slate-700/50'
            }`}
          >
            <span aria-hidden>{c.emoji}</span>
          </button>
        ))}
      </div>
      {nota && (
        <div className="mt-4 flex flex-col gap-3 animate-surgir">
          <label htmlFor="coment-aval" className="text-[15px] font-semibold">Quer contar algo? (opcional)</label>
          <textarea id="coment-aval" rows={2} className="campo" value={comentario} onChange={(e) => setComentario(e.target.value)} />
          {erro && <MensagemErro erro={erro} />}
          <button className="btn-primario self-start" onClick={enviar} disabled={enviando}>{enviando && <Girando />}Enviar avaliação</button>
        </div>
      )}
      <p className="mt-4 text-[15px] texto-suave texto-corrido">
        O problema continua?{' '}
        <button className="link" onClick={aoReabrir}>Reabrir chamado</button>
      </p>
    </section>
  );
}
