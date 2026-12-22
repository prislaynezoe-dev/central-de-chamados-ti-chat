import type { ReactNode } from 'react';

/* Banco de avatares do ELO: desenhos próprios em SVG (nada é baixado da internet).
   O banco guarda só o nome, ex.: 'avatar:raposa'. Para incluir um novo, acrescente
   uma linha em PESSOAS ou BICHOS; nunca renomeie um que já existe (quem usa ficaria sem). */

const Olhos = ({ y = 38, cor = '#1E293B', d = 7 }: { y?: number; cor?: string; d?: number }) => (
  <g fill={cor}><circle cx={40 - d} cy={y} r="2" /><circle cx={40 + d} cy={y} r="2" /></g>
);
const Sorriso = ({ y = 45, cor = '#7C2D12' }: { y?: number; cor?: string }) => (
  <path d={`M35 ${y} q5 4.5 10 0`} fill="none" stroke={cor} strokeWidth="1.8" strokeLinecap="round" />
);

type Cabelo = 'curto' | 'topete' | 'longo' | 'chanel' | 'coque' | 'black' | 'cacheado' | 'careca' | 'lenco';
interface Pessoa { fundo: string; pele: string; cabelo: string; estilo: Cabelo; roupa: string; oculos?: boolean; barba?: boolean }

/** Parte do cabelo que fica atrás do rosto */
function CabeloAtras({ estilo, cor }: { estilo: Cabelo; cor: string }) {
  switch (estilo) {
    case 'longo': return <path d="M22 38 C20 15 60 15 58 38 L60 62 Q40 68 20 62 Z" fill={cor} />;
    case 'chanel': return <path d="M22 38 C20 16 60 16 58 38 L58 50 Q55 54 50 53 L30 53 Q25 54 22 50 Z" fill={cor} />;
    case 'coque': return <g fill={cor}><circle cx="40" cy="18" r="7.5" /><path d="M23 40 C21 17 59 17 57 40 Z" /></g>;
    case 'black': return <circle cx="40" cy="31" r="22" fill={cor} />;
    case 'cacheado': return (
      <g fill={cor}>{[[24, 34], [23, 44], [26, 25], [33, 19], [40, 17], [47, 19], [54, 25], [56, 34], [57, 44], [25, 52], [55, 52]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="7" />)}</g>
    );
    case 'lenco': return <path d="M20 44 C16 13 64 13 60 44 L62 64 Q40 74 18 64 Z" fill={cor} />;
    default: return null;
  }
}
/** Parte do cabelo que cai sobre a testa */
function CabeloFrente({ estilo, cor }: { estilo: Cabelo; cor: string }) {
  switch (estilo) {
    case 'curto': return <path d="M25 37 C22 17 58 17 55 37 C53 29 49 27 40 27 C31 27 27 29 25 37 Z" fill={cor} />;
    case 'topete': return <path d="M25 37 C22 24 28 17 36 18 C44 12 58 17 55 37 C54 30 51 28 46 27 C38 29 30 27 28 29 C26 31 25 34 25 37 Z" fill={cor} />;
    case 'longo': return <path d="M25 40 C23 19 57 19 55 40 C54 32 49 28 43 25 C39 30 29 31 25 40 Z" fill={cor} />;
    case 'chanel': return <path d="M25 37 C23 18 57 18 55 37 L54 32 Q40 28 26 32 Z" fill={cor} />;
    case 'coque': return <path d="M25 37 C23 19 57 19 55 37 C52 28 46 26 40 26 C34 26 28 28 25 37 Z" fill={cor} />;
    case 'black': return <path d="M26 34 C28 23 52 23 54 34 C49 28 31 28 26 34 Z" fill={cor} />;
    case 'cacheado': return <g fill={cor}>{[[30, 27], [36, 24], [43, 24], [50, 27]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" />)}</g>;
    case 'lenco': return <path d="M24 42 C22 18 58 18 56 42 C54 31 49 28 40 28 C31 28 26 31 24 42 Z" fill={cor} />;
    default: return null;
  }
}

function DesenhoPessoa({ p }: { p: Pessoa }) {
  return (
    <>
      <rect width="80" height="80" fill={p.fundo} />
      <CabeloAtras estilo={p.estilo} cor={p.cabelo} />
      <path d="M12 82 C12 65 25 60 40 60 C55 60 68 65 68 82 Z" fill={p.roupa} />
      {p.estilo === 'lenco' ? <path d="M26 50 Q40 76 54 50 L54 62 Q40 74 26 62 Z" fill={p.cabelo} /> : <path d="M34 50 h12 v10 q-6 6 -12 0 Z" fill={p.pele} />}
      {p.estilo !== 'lenco' && <path d="M34 53 q6 4 12 0 v2 q-6 4 -12 0 Z" fill="#000" opacity="0.12" />}
      <ellipse cx="40" cy="39" rx="15" ry="16.5" fill={p.pele} />
      {p.barba && <path d="M25.5 41 C27 48 32 46 40 46 C48 46 53 48 54.5 41 C55 52 48 57 40 57 C32 57 25 52 25.5 41 Z" fill={p.cabelo} />}
      <CabeloFrente estilo={p.estilo} cor={p.cabelo} />
      <Olhos />
      <Sorriso y={p.barba ? 49 : 46} cor={p.barba ? '#FDE8D8' : '#7C2D12'} />
      {p.oculos && (
        <g fill="none" stroke="#0B1736" strokeWidth="1.6"><circle cx="33" cy="38" r="5.2" /><circle cx="47" cy="38" r="5.2" /><path d="M38.2 37.5 q1.8 -1.2 3.6 0" /></g>
      )}
    </>
  );
}

const PESSOAS: Record<string, [string, Pessoa]> = {
  'pessoa-1': ['Cabelo longo castanho', { fundo: '#DCE6FE', pele: '#F5CDB0', cabelo: '#5B3A29', estilo: 'longo', roupa: '#1D4ED8' }],
  'pessoa-2': ['Cabelo curto preto', { fundo: '#CFFAFE', pele: '#E3AC82', cabelo: '#1F1A17', estilo: 'curto', roupa: '#0A2A66' }],
  'pessoa-3': ['Cabelo black', { fundo: '#FEF3C7', pele: '#8D5636', cabelo: '#1F1512', estilo: 'black', roupa: '#0891B2' }],
  'pessoa-4': ['Topete com barba', { fundo: '#DCFCE7', pele: '#F0C3A0', cabelo: '#4A2F20', estilo: 'topete', roupa: '#166534', barba: true }],
  'pessoa-5': ['Chanel com óculos', { fundo: '#FCE7F3', pele: '#F8D9C4', cabelo: '#2B1D16', estilo: 'chanel', roupa: '#9D174D', oculos: true }],
  'pessoa-6': ['Careca com barba', { fundo: '#E2E8F0', pele: '#A96F48', cabelo: '#231815', estilo: 'careca', roupa: '#334155', barba: true }],
  'pessoa-7': ['Cacheado escuro', { fundo: '#EDE9FE', pele: '#C68A5E', cabelo: '#33201A', estilo: 'cacheado', roupa: '#6D28D9' }],
  'pessoa-8': ['Coque loiro', { fundo: '#CFFAFE', pele: '#F9DCC8', cabelo: '#D9A441', estilo: 'coque', roupa: '#0E7490' }],
  'pessoa-9': ['Curto grisalho com óculos', { fundo: '#DCE6FE', pele: '#F2CBAE', cabelo: '#A3AAB5', estilo: 'curto', roupa: '#0A2A66', oculos: true }],
  'pessoa-10': ['Cabelo longo preto', { fundo: '#FFE4E6', pele: '#B97C52', cabelo: '#17120F', estilo: 'longo', roupa: '#BE123C' }],
  'pessoa-11': ['Topete ruivo', { fundo: '#D1FAE5', pele: '#FADFCB', cabelo: '#B4501E', estilo: 'topete', roupa: '#047857' }],
  'pessoa-12': ['Lenço azul', { fundo: '#FEF3C7', pele: '#E3AC82', cabelo: '#1D4ED8', estilo: 'lenco', roupa: '#0A2A66' }],
  'pessoa-13': ['Cacheado ruivo com óculos', { fundo: '#DCFCE7', pele: '#F9DCC8', cabelo: '#A6461B', estilo: 'cacheado', roupa: '#1D4ED8', oculos: true }],
  'pessoa-14': ['Chanel grisalho', { fundo: '#EDE9FE', pele: '#E9BD98', cabelo: '#B6BCC7', estilo: 'chanel', roupa: '#5B21B6' }],
  'pessoa-15': ['Coque preto', { fundo: '#FFEDD5', pele: '#7A4A2E', cabelo: '#17110E', estilo: 'coque', roupa: '#C2410C' }],
  'pessoa-16': ['Curto preto com barba e óculos', { fundo: '#CFFAFE', pele: '#D59B70', cabelo: '#211814', estilo: 'curto', roupa: '#0369A1', barba: true, oculos: true }],
};

const BICHOS: Record<string, [string, ReactNode]> = {
  raposa: ['Raposa', <>
    <rect width="80" height="80" fill="#FFEDD5" />
    <path d="M17 14 L35 26 L20 42 Z M63 14 L45 26 L60 42 Z" fill="#EA7A2B" /><path d="M21 21 L30 27 L22 35 Z M59 21 L50 27 L58 35 Z" fill="#4A2513" />
    <path d="M16 38 Q40 14 64 38 Q58 58 40 66 Q22 58 16 38 Z" fill="#EA7A2B" /><path d="M16 39 Q33 40 40 66 Q22 58 16 39 Z M64 39 Q47 40 40 66 Q58 58 64 39 Z" fill="#FFF7ED" />
    <Olhos y={42} d={10} /><ellipse cx="40" cy="62" rx="4.5" ry="3.6" fill="#1E293B" /></>],
  gato: ['Gato', <>
    <rect width="80" height="80" fill="#DCE6FE" />
    <path d="M19 15 L36 27 L20 42 Z M61 15 L44 27 L60 42 Z" fill="#64748B" /><path d="M23 22 L31 28 L23 35 Z M57 22 L49 28 L57 35 Z" fill="#F9B8C4" />
    <ellipse cx="40" cy="44" rx="24" ry="21" fill="#64748B" /><path d="M36 24 h2 v8 h-2 Z M42 24 h2 v8 h-2 Z" fill="#475569" />
    <ellipse cx="40" cy="53" rx="11" ry="8" fill="#F1F5F9" /><g fill="#FDE68A"><ellipse cx="30" cy="42" rx="4.5" ry="5" /><ellipse cx="50" cy="42" rx="4.5" ry="5" /></g>
    <g fill="#0B1736"><ellipse cx="30" cy="42" rx="1.6" ry="4" /><ellipse cx="50" cy="42" rx="1.6" ry="4" /></g>
    <path d="M37.5 49 h5 l-2.5 3 Z" fill="#F08CA0" /><path d="M40 52 q-3 4 -6 2 M40 52 q3 4 6 2" fill="none" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" /></>],
  cachorro: ['Cachorro', <>
    <rect width="80" height="80" fill="#CFFAFE" />
    <ellipse cx="40" cy="42" rx="22" ry="23" fill="#D9A066" /><path d="M22 22 Q8 28 13 52 Q22 56 25 40 Z M58 22 Q72 28 67 52 Q58 56 55 40 Z" fill="#8A5A33" />
    <ellipse cx="40" cy="52" rx="12" ry="10" fill="#FBEBD9" /><Olhos y={38} d={9} /><ellipse cx="40" cy="47" rx="4.5" ry="3.2" fill="#1E293B" />
    <path d="M36 54 q4 3 8 0 v3 q-4 7 -8 0 Z" fill="#F0808E" /></>],
  panda: ['Panda', <>
    <rect width="80" height="80" fill="#DCFCE7" />
    <circle cx="21" cy="23" r="9" fill="#1E293B" /><circle cx="59" cy="23" r="9" fill="#1E293B" /><ellipse cx="40" cy="43" rx="25" ry="22" fill="#fff" />
    <ellipse cx="30" cy="41" rx="6.5" ry="8" fill="#1E293B" transform="rotate(25 30 41)" /><ellipse cx="50" cy="41" rx="6.5" ry="8" fill="#1E293B" transform="rotate(-25 50 41)" />
    <circle cx="31" cy="40" r="2.2" fill="#fff" /><circle cx="49" cy="40" r="2.2" fill="#fff" /><ellipse cx="40" cy="50" rx="3.6" ry="2.6" fill="#1E293B" /><Sorriso y={55} cor="#1E293B" /></>],
  coruja: ['Coruja', <>
    <rect width="80" height="80" fill="#EDE9FE" />
    <path d="M19 18 Q30 20 40 24 Q50 20 61 18 Q66 40 60 56 Q52 68 40 68 Q28 68 20 56 Q14 40 19 18 Z" fill="#7C5A3C" /><ellipse cx="40" cy="57" rx="13" ry="11" fill="#E7CFAE" />
    <circle cx="30" cy="38" r="10" fill="#fff" /><circle cx="50" cy="38" r="10" fill="#fff" /><circle cx="31" cy="38" r="4.5" fill="#0B1736" /><circle cx="49" cy="38" r="4.5" fill="#0B1736" />
    <path d="M36 44 h8 l-4 7 Z" fill="#F59E0B" /></>],
  pinguim: ['Pinguim', <>
    <rect width="80" height="80" fill="#BAE6FD" />
    <path d="M16 80 V42 Q16 14 40 14 Q64 14 64 42 V80 Z" fill="#0A2A66" /><path d="M23 80 V46 Q22 28 33 28 Q38 28 40 33 Q42 28 47 28 Q58 28 57 46 V80 Z" fill="#fff" />
    <Olhos y={40} d={8} /><path d="M34 46 h12 l-6 7 Z" fill="#F59E0B" /></>],
  coala: ['Coala', <>
    <rect width="80" height="80" fill="#FCE7F3" />
    <circle cx="18" cy="32" r="13" fill="#94A3B8" /><circle cx="62" cy="32" r="13" fill="#94A3B8" /><circle cx="18" cy="33" r="7" fill="#F5C6D3" /><circle cx="62" cy="33" r="7" fill="#F5C6D3" />
    <ellipse cx="40" cy="44" rx="22" ry="21" fill="#94A3B8" /><Olhos y={41} d={11} /><ellipse cx="40" cy="46" rx="5" ry="7.5" fill="#334155" /><Sorriso y={56} cor="#334155" /></>],
  leao: ['Leão', <>
    <rect width="80" height="80" fill="#FEF3C7" />
    <g fill="#B45309">{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={40 + 21 * Math.cos((i * Math.PI) / 6)} cy={42 + 21 * Math.sin((i * Math.PI) / 6)} r="9" />)}</g>
    <circle cx="40" cy="42" r="20" fill="#F6C453" /><Olhos y={39} d={8} /><ellipse cx="40" cy="49" rx="9" ry="6.5" fill="#FEF3C7" /><path d="M36.5 45 h7 l-3.5 4 Z" fill="#7C2D12" /><Sorriso y={50.5} /></>],
  cafe: ['Café', <>
    <rect width="80" height="80" fill="#FFE4D1" />
    <path d="M30 27 q-4 -5 0 -9 M40 27 q-4 -5 0 -9 M50 27 q-4 -5 0 -9" fill="none" stroke="#B08968" strokeWidth="3" strokeLinecap="round" />
    <path d="M57 38 h5 a8 8 0 0 1 0 16 h-6" fill="none" stroke="#1D4ED8" strokeWidth="4" /><path d="M21 33 h38 v14 a16 16 0 0 1 -16 16 h-6 a16 16 0 0 1 -16 -16 Z" fill="#1D4ED8" /><ellipse cx="40" cy="33" rx="19" ry="4" fill="#5B3A29" /></>],
  planta: ['Planta', <>
    <rect width="80" height="80" fill="#D1FAE5" />
    <path d="M40 50 V26" stroke="#15803D" strokeWidth="3" /><path d="M40 40 Q20 40 18 22 Q38 20 40 40 Z M40 34 Q42 14 62 16 Q62 34 40 34 Z" fill="#22A35A" />
    <path d="M25 48 h30 v6 h-30 Z" fill="#C2622D" /><path d="M28 54 h24 l-4 14 h-16 Z" fill="#DB7A43" /></>],
  foguete: ['Foguete', <>
    <rect width="80" height="80" fill="#0A2A66" />
    <g fill="#22D3EE"><circle cx="16" cy="20" r="1.6" /><circle cx="64" cy="27" r="1.6" /><circle cx="20" cy="56" r="1.6" /><circle cx="62" cy="60" r="1.6" /></g>
    <path d="M40 12 Q54 26 50 50 H30 Q26 26 40 12 Z" fill="#F1F5F9" /><path d="M30 38 L20 54 L31 50 Z M50 38 L60 54 L49 50 Z" fill="#DC2626" /><circle cx="40" cy="32" r="5.5" fill="#1D4ED8" stroke="#94A3B8" strokeWidth="2" />
    <path d="M34 52 h12 l-6 16 Z" fill="#F59E0B" /></>],
  estrela: ['Estrela', <>
    <rect width="80" height="80" fill="#1D4ED8" />
    <path d="M40 14 L47.6 30.5 L65.7 32.7 L52.4 45 L55.9 62.8 L40 54 L24.1 62.8 L27.6 45 L14.3 32.7 L32.4 30.5 Z" fill="#FCD34D" stroke="#FCD34D" strokeWidth="4" strokeLinejoin="round" /><Olhos y={39} d={6} /><Sorriso y={44} /></>],
};

export const AVATARES: { id: string; nome: string; grupo: 'pessoas' | 'bichos' }[] = [
  ...Object.entries(PESSOAS).map(([id, [nome]]) => ({ id, nome, grupo: 'pessoas' as const })),
  ...Object.entries(BICHOS).map(([id, [nome]]) => ({ id, nome, grupo: 'bichos' as const })),
];

/** Desenho do avatar. Nome desconhecido = nada (quem chama mostra as iniciais). */
export function DesenhoAvatar({ id, className = '' }: { id: string; className?: string }) {
  const pessoa = PESSOAS[id]?.[1];
  const bicho = BICHOS[id]?.[1];
  if (!pessoa && !bicho) return null;
  return <svg viewBox="0 0 80 80" className={className} aria-hidden>{pessoa ? <DesenhoPessoa p={pessoa} /> : bicho}</svg>;
}
export const existeAvatar = (id: string) => id in PESSOAS || id in BICHOS;
