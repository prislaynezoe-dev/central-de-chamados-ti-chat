const CHAVE = 'central-chamados-tema';

export function aplicarTemaSalvo() {
  const salvo = localStorage.getItem(CHAVE);
  const escuro = salvo ? salvo === 'escuro' : false; // padrão: claro
  document.documentElement.classList.toggle('dark', escuro);
}

export function alternarTema() {
  const escuro = !document.documentElement.classList.contains('dark');
  document.documentElement.classList.toggle('dark', escuro);
  localStorage.setItem(CHAVE, escuro ? 'escuro' : 'claro');
  return escuro;
}

export const temaEscuro = () => document.documentElement.classList.contains('dark');
