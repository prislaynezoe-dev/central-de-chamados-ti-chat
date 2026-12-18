import { Smile } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/* Seletor de emojis do campo de mensagem (conversas privadas, grupos e canais).
   Os emojis são texto comum (Unicode): não precisa de nada no banco. */

const CATEGORIAS: { id: string; nome: string; icone: string; emojis: string[] }[] = [
  {
    id: 'carinhas', nome: 'Carinhas', icone: '😀',
    emojis: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤕 🤢 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬'.split(' '),
  },
  {
    id: 'gestos', nome: 'Gestos e pessoas', icone: '👍',
    emojis: '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🫡 🫶 👀 🧠 🙋 🙋‍♀️ 🙋‍♂️ 🤷 🤷‍♀️ 🤷‍♂️ 🤦 🤦‍♀️ 🤦‍♂️ 🙆 🙅 💁 🧑‍💻 👩‍💻 👨‍💻 🧑‍💼 👩‍💼 👨‍💼 🏃 🎉 🥂'.split(' '),
  },
  {
    id: 'coracoes', nome: 'Corações e símbolos', icone: '❤️',
    emojis: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✅ ☑️ ✔️ ❌ ❎ ⚠️ ❗ ❓ ‼️ ⁉️ 💯 🔥 ✨ ⭐ 🌟 💫 ⚡ 💥 💡 🔔 🔕 📌 📍 🚩 🆗 🆕 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ ➡️ ⬅️ ⬆️ ⬇️ 🔁 ♻️'.split(' '),
  },
  {
    id: 'trabalho', nome: 'Trabalho', icone: '💼',
    emojis: '💼 📁 📂 🗂️ 📄 📃 📑 🧾 📊 📈 📉 🗒️ 📋 📅 📆 🗓️ ⏰ ⏳ ⌛ 🕐 💻 🖥️ 🖨️ ⌨️ 🖱️ 📱 ☎️ 📞 📧 ✉️ 📨 📩 📤 📥 📎 🖇️ ✏️ 🖊️ 🖋️ 📝 🔍 🔎 🔒 🔓 🔑 🗝️ 💰 💵 💳 🧮 🏦 🏢 🚀 🎯 🏆 🥇 📢 📣'.split(' '),
  },
  {
    id: 'diversos', nome: 'Comida e diversos', icone: '☕',
    emojis: '☕ 🍵 🧃 🥤 🍺 🍻 🍷 🍕 🍔 🍟 🌭 🥪 🌮 🍿 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍎 🍌 🍉 🍇 🍓 🥑 🌞 🌤️ ⛅ 🌧️ ⛈️ ❄️ 🌈 🌙 🌻 🌹 🌷 🌱 🍀 🎄 🎁 🎈 🎊 🎶 ⚽ 🏖️ ✈️ 🚗 🏠 🐶 🐱 🐦 🦉 🐢'.split(' '),
  },
];

const CHAVE_RECENTES = 'elo-emojis-recentes';

function lerRecentes(): string[] {
  try { return (JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? '[]') as string[]).slice(0, 24); } catch { return []; }
}

export function SeletorEmoji({ aoEscolher, aoFechar }: { aoEscolher: (e: string) => void; aoFechar: () => void }) {
  const [recentes, setRecentes] = useState<string[]>(lerRecentes);
  const [aba, setAba] = useState(recentes.length ? 'recentes' : 'carinhas');
  const caixa = useRef<HTMLDivElement>(null);

  // fecha ao clicar fora ou apertar Esc
  useEffect(() => {
    const fora = (e: MouseEvent) => {
      const alvo = e.target as HTMLElement;
      if (caixa.current && !caixa.current.contains(alvo) && !alvo.closest('[data-botao-emoji]')) aoFechar();
    };
    const tecla = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); aoFechar(); } };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla, true);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla, true); };
  }, [aoFechar]);

  function escolher(e: string) {
    const novos = [e, ...recentes.filter((x) => x !== e)].slice(0, 24);
    setRecentes(novos);
    try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify(novos)); } catch { /* sem espaço: tudo bem */ }
    aoEscolher(e);
  }

  const abas = [
    ...(recentes.length ? [{ id: 'recentes', nome: 'Usados recentemente', icone: '🕘', emojis: recentes }] : []),
    ...CATEGORIAS,
  ];
  const atual = abas.find((a) => a.id === aba) ?? abas[0];

  return (
    <div
      ref={caixa}
      className="absolute bottom-full left-0 z-30 mb-2 w-[min(22rem,calc(100vw-1.5rem))] animate-surgir overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
      role="dialog"
      aria-label="Escolher emoji"
    >
      <div className="flex border-b border-slate-200 px-1 dark:border-slate-700" role="tablist">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={a.id === atual.id}
            onClick={() => setAba(a.id)}
            className={`flex h-10 flex-1 items-center justify-center border-b-2 text-[20px] ${a.id === atual.id ? 'border-brand-600 dark:border-brand-300' : 'border-transparent opacity-60 hover:opacity-100'}`}
            title={a.nome}
            aria-label={a.nome}
          >
            {a.icone}
          </button>
        ))}
      </div>
      <p className="px-3 pt-2 text-[12px] font-semibold uppercase tracking-wide texto-suave">{atual.nome}</p>
      <div className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-2" role="tabpanel">
        {atual.emojis.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => escolher(e)}
            className="flex h-9 w-full items-center justify-center rounded-lg text-[22px] leading-none hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={e}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BotaoEmoji({ aberto, aoClicar }: { aberto: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      data-botao-emoji
      onClick={aoClicar}
      className={`flex h-12 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 ${aberto ? 'text-brand-700 dark:text-brand-300' : 'texto-suave'}`}
      aria-label="Inserir emoji"
      aria-expanded={aberto}
      title="Emojis"
    >
      <Smile className="h-5 w-5" aria-hidden />
    </button>
  );
}
