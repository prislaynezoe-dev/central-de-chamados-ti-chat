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

/** Tempo para apagar a própria mensagem. Depois disso ela fica permanente. */
export const PRAZO_APAGAR_MS = 5 * 60_000;
export const podeApagar = (m: MensagemChat, meuId: string | undefined, agora = Date.now()) =>
  !m.removida && !!meuId && m.autor_id === meuId && agora - new Date(m.criada_em).getTime() < PRAZO_APAGAR_MS;

export interface PessoaChat {
  id: string;
  nome: string;
  setor_nome: string | null;
  ramal: string | null;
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
  /** Apaga a própria mensagem (só nos primeiros 5 minutos) */
  remover(mensagemId: number): Promise<void>;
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
