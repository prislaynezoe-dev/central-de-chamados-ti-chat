/** Notificação do sistema (Windows/macOS/Android) quando o ELO está minimizado
 *  ou em outra aba. Precisa da permissão do navegador, pedida pelo sino. */

export const suportaAvisoTela = () => typeof window !== 'undefined' && 'Notification' in window;

export function permissaoAvisoTela(): NotificationPermission | 'indisponivel' {
  return suportaAvisoTela() ? Notification.permission : 'indisponivel';
}

export async function pedirAvisoTela(): Promise<NotificationPermission | 'indisponivel'> {
  if (!suportaAvisoTela()) return 'indisponivel';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** true quando a pessoa não está olhando para o ELO (minimizado, outra aba ou outro programa) */
export const foraDaTela = () => document.visibilityState !== 'visible' || !document.hasFocus();

/** Vai para uma tela do ELO sem recarregar a página */
export function irPara(link: string) {
  if (location.pathname === link) return;
  history.pushState({}, '', link);
  dispatchEvent(new PopStateEvent('popstate'));
}

export function mostrarAvisoTela(titulo: string, corpo: string, link: string | null, tag: string) {
  if (!suportaAvisoTela() || Notification.permission !== 'granted' || !foraDaTela()) return;
  try {
    const n = new Notification(titulo, { body: corpo, icon: '/icone-512.png', badge: '/favicon.png', tag });
    n.onclick = () => {
      window.focus();
      if (link) irPara(link);
      n.close();
    };
  } catch {
    /* alguns celulares só mostram avisos com o site instalado: tudo bem */
  }
}
