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
}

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
  enviar(canalId: number, texto: string, anexo?: File | null): Promise<MensagemChat>;
  marcarLido(canalId: number): Promise<void>;
  silenciar(canalId: number, silenciar: boolean): Promise<void>;
  abrirDireta(usuarioId: string): Promise<number>;
  remover(mensagemId: number, motivo?: string): Promise<void>;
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

export const TIPOS_ANEXO = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'];
export const LIMITE_ANEXO = 10 * 1024 * 1024;

export function validarAnexo(f: File): string | null {
  if (!TIPOS_ANEXO.includes(f.type)) return 'Esse tipo de arquivo não é aceito. Envie uma imagem ou um PDF.';
  if (f.size > LIMITE_ANEXO) return 'O arquivo é grande demais. O limite é 10 MB.';
  return null;
}
