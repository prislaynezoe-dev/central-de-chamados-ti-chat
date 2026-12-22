import { LIMITE_ANEXO as LIMITE_ANEXO_CHAT, tipoDoArquivo as tipoDoArquivoBase, validarArquivo as validarArquivoBase } from '../anexos';
export type TipoCanal = 'setor' | 'geral' | 'grupo' | 'direto';

export interface ConversaChat {
  id: number;
  nome: string;
  descricao: string;
  tipo: TipoCanal;
  somente_leitura: boolean;
  pode_postar: boolean;
  outro_usuario_id: string | null;
  silenciado: boolean;
  nao_lidas: number;
  ultima_leitura: string;
  ultima_texto: string | null;
  ultima_autor_id: string | null;
  ultima_anexo: boolean;
  ultima_em: string | null;
  ordem: number;
}

export interface MensagemChat {
  id: number;
  canal_id: number;
  autor_id: string | null;
  texto: string;
  anexo_path: string | null;
  anexo_nome: string | null;
  anexo_tipo: string | null;
  anexo_tamanho: number | null;
  removida: boolean;
  criada_em: string;
  /** id da mensagem respondida (citação) */
  resposta_a?: number | null;
  /** true = o texto foi editado depois de enviado */
  editada?: boolean;
  /** true = "chamar a atenção": a tela de quem recebe treme */
  chamada?: boolean;
}

/** Nota com alarme de uma conversa individual. Só quem escreveu vê. */
export interface NotaChat {
  id: number;
  canal_id: number;
  texto: string;
  /** prazo: quando o alarme toca (null = sem alarme) */
  alarme_em: string | null;
  concluida: boolean;
  alarme_visto_em: string | null;
  criada_em: string;
}

/** Tempo para editar a própria mensagem. Depois disso ela fica permanente. */
export const PRAZO_EDITAR_MS = 5 * 60_000;
export const podeEditar = (m: MensagemChat, meuId: string | undefined, agora = Date.now()) =>
  !m.removida && !m.chamada && !ehAudio(m.anexo_tipo) && !!meuId && m.autor_id === meuId && agora - new Date(m.criada_em).getTime() < PRAZO_EDITAR_MS;

/** "Chamar a atenção" (conversa direta): intervalo mínimo entre uma chamada e outra */
export const INTERVALO_CHAMADA_MS = 30_000;
export const TEXTO_CHAMADA = '🔔 Chamou a atenção';

export interface PessoaChat {
  id: string;
  nome: string;
  setor_nome: string | null;
  ramal: string | null;
  /** 'avatar:<nome>' (banco de avatares), endereço da foto enviada, ou null = iniciais */
  foto: string | null;
}

export interface GrupoChat {
  id: number;
  /** 'geral' = canal da empresa toda; 'grupo' = pessoas escolhidas */
  tipo: TipoCanal;
  nome: string;
  descricao: string;
  somente_leitura: boolean;
}

export interface DadosGrupo {
  id: number | null;
  nome: string;
  descricao: string;
  /** true = só os gestores escrevem (os demais só leem) */
  soGestores: boolean;
  membros: string[];
  gestores: string[];
  /** só na criação: true = canal para toda a empresa */
  todaEmpresa?: boolean;
}

export interface ChatApi {
  conversas(): Promise<ConversaChat[]>;
  /** Mensagens em ordem cronológica. `antesDe` = id da mensagem mais antiga já carregada */
  mensagens(canalId: number, antesDe?: number, limite?: number): Promise<MensagemChat[]>;
  enviar(canalId: number, texto: string, anexo?: File | null, respostaA?: number | null): Promise<MensagemChat>;
  /** Uma mensagem (para mostrar a citação de uma resposta antiga) */
  mensagem(id: number): Promise<MensagemChat | null>;
  marcarLido(canalId: number): Promise<void>;
  silenciar(canalId: number, silenciar: boolean): Promise<void>;
  abrirDireta(usuarioId: string): Promise<number>;
  /** Edita o texto da própria mensagem (só nos primeiros 5 minutos) */
  editar(mensagemId: number, texto: string): Promise<void>;
  /** Treme a tela da outra pessoa (só em conversa direta, uma vez a cada 30 segundos) */
  chamarAtencao(canalId: number): Promise<MensagemChat>;
  /** Notas com alarme. Sem canalId = todas as minhas notas pendentes com alarme */
  notas(canalId?: number): Promise<NotaChat[]>;
  salvarNota(nota: { id?: number; canal_id: number; texto: string; alarme_em: string | null }): Promise<NotaChat>;
  atualizarNota(id: number, dados: Partial<Pick<NotaChat, 'concluida' | 'alarme_em' | 'alarme_visto_em'>>): Promise<void>;
  apagarNota(id: number): Promise<void>;
  pessoas(): Promise<PessoaChat[]>;
  urlAnexo(path: string): Promise<string | null>;
  /** Grupos (só administradores) */
  grupos(): Promise<GrupoChat[]>;
  membrosGrupo(id: number): Promise<{ usuario_id: string; gestor: boolean }[]>;
  salvarGrupo(dados: DadosGrupo): Promise<number>;
  arquivarGrupo(id: number): Promise<void>;
  /** Tempo real: recebe mensagens novas (INSERT) e alteradas (UPDATE, ex.: removida) */
  aoReceber(cb: (m: MensagemChat, tipo: 'INSERT' | 'UPDATE') => void): () => void;
  /** Quem está online agora */
  presenca(meuId: string, cb: (online: Set<string>) => void): () => void;
}

export { TIPOS_ANEXO, LIMITE_ANEXO } from '../anexos';
export { validarArquivo as validarAnexo } from '../anexos';

/* ---------------------------------------------------------------------
   Áudio (mensagem de voz) — só nas conversas privadas (diretas).
   O navegador grava em WebM/Opus (Chrome, Edge, Firefox) ou MP4/AAC (Safari/iPhone).
   --------------------------------------------------------------------- */
export const TIPOS_AUDIO = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac'];
/** Tempo máximo de uma gravação */
export const LIMITE_AUDIO_SEG = 5 * 60;
const EXT_AUDIO: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac' };

/** Tipo "puro" do áudio (sem ";codecs=…"), ou null se não for áudio aceito */
export function tipoAudio(f: Blob): string | null {
  const t = f.type.split(';')[0].trim().toLowerCase();
  return TIPOS_AUDIO.includes(t) ? t : null;
}
export const ehAudio = (tipo: string | null | undefined) => !!tipo && tipo.startsWith('audio/');
export const extensaoAudio = (tipo: string) => EXT_AUDIO[tipo] ?? 'webm';

export function duracaoTexto(seg: number) {
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** Nome mostrado (e usado no aviso do celular): "Mensagem de voz (0:12)" */
export const nomeAudio = (seg: number) => `Mensagem de voz (${duracaoTexto(seg)})`;
/** Duração guardada no nome do áudio (o WebM gravado pelo Chrome não informa a duração ao tocar) */
export function duracaoDoNome(nome: string | null | undefined): number | null {
  const r = /\((\d+):(\d{2})\)/.exec(nome ?? '');
  return r ? Number(r[1]) * 60 + Number(r[2]) : null;
}

/** Validação dos anexos do chat: os de sempre (imagem, PDF, Excel) + áudio gravado */
export function validarAnexoChat(f: File): string | null {
  if (tipoAudio(f)) return f.size > LIMITE_ANEXO_CHAT ? 'O áudio ficou grande demais. Grave um áudio mais curto.' : null;
  return validarArquivoBase(f);
}
/** Tipo a gravar no banco/Storage */
export function tipoAnexoChat(f: File): string | null {
  return tipoAudio(f) ?? tipoDoArquivoBase(f);
}
/** Nome guardado: áudio sem a extensão ("Mensagem de voz (0:12)") */
export function nomeAnexoChat(f: File): string {
  return (tipoAudio(f) ? f.name.replace(/\.[a-z0-9]+$/i, '') : f.name).slice(0, 200);
}
