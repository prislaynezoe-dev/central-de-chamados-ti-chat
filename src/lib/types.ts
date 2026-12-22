export type Perfil = 'colaborador' | 'atendente' | 'admin';
export type Urgencia = 'consigo' | 'atrapalha' | 'parado';
export type Prioridade = 'baixa' | 'media' | 'alta';
export type Status = 'aberto' | 'em_atendimento' | 'aguardando' | 'resolvido';

export interface Setor { id: number; nome: string }

export interface Categoria {
  id: number;
  nome: string;
  icone: string;
  descricao: string;
  sla_horas: number;
  ordem: number;
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  setor_id: number | null;
  setor_nome?: string | null;
  perfil: Perfil;
  ramal: string | null;
  equipamento: string | null;
  ativo: boolean;
  pode_moderar?: boolean;
  /** Gestor: publica no #avisos junto com a Diretoria */
  gestor?: boolean;
  /** true = entrou com senha provisória e precisa criar a dela */
  trocar_senha?: boolean;
  /** 'avatar:<nome>', 'foto:<caminho>' ou null = iniciais */
  foto?: string | null;
}

/** Aviso do sino (cada nova etapa de um chamado) */
export interface Notificacao {
  id: number;
  tipo: string;
  titulo: string;
  texto: string;
  link: string | null;
  chamado_id: number | null;
  lida: boolean;
  criada_em: string;
}

/** Nome mostrado no lugar de quem foi excluído do ELO */
export const PESSOA_EXCLUIDA = 'Pessoa excluída';

export interface Chamado {
  id: number;
  protocolo: string;
  /** null = a pessoa foi excluída (o chamado fica no histórico, anonimizado) */
  solicitante_id: string | null;
  solicitante_nome: string;
  solicitante_setor: string | null;
  solicitante_ramal: string | null;
  solicitante_equipamento: string | null;
  categoria_id: number;
  categoria_nome: string;
  categoria_icone: string;
  descricao: string;
  urgencia: Urgencia;
  prioridade: Prioridade;
  status: Status;
  responsavel_id: string | null;
  responsavel_nome: string | null;
  prazo_em: string | null;
  anexo_url: string | null;
  criado_em: string;
  atualizado_em: string;
  primeira_resposta_em: string | null;
  resolvido_em: string | null;
  avaliacao: number | null;
  avaliacao_comentario: string | null;
}

export interface Comentario {
  id: number;
  chamado_id: number;
  autor_id: string | null;
  autor_nome: string;
  autor_eh_ti: boolean;
  texto: string;
  interno: boolean;
  anexo_url: string | null;
  criado_em: string;
}

export interface Evento {
  id: number;
  chamado_id: number;
  tipo: 'criado' | 'status' | 'responsavel' | 'prioridade' | 'avaliado';
  de: string | null;
  para: string | null;
  autor_nome: string | null;
  criado_em: string;
}

export interface Artigo {
  id: number;
  titulo: string;
  resumo: string;
  conteudo: string;
  categoria_id: number | null;
  palavras_chave: string;
  /** false = rascunho: só a T.I. vê, não aparece nas sugestões */
  publicado?: boolean;
  atualizado_em?: string;
  /** Quantas vezes alguém clicou "Resolveu! Não preciso mais" */
  resolveu?: number;
}

export type NovoArtigo = Omit<Artigo, 'id' | 'atualizado_em' | 'resolveu'> & { id?: number };

/** Texto pronto que a T.I. insere na conversa do chamado. {nome} = primeiro nome do solicitante */
export interface RespostaPronta {
  id: number;
  titulo: string;
  texto: string;
  /** null = serve para qualquer categoria */
  categoria_id: number | null;
  ativo: boolean;
  usos: number;
  atualizado_em?: string;
}

export type NovaRespostaPronta = Omit<RespostaPronta, 'id' | 'usos' | 'atualizado_em'> & { id?: number };

/** Manual, apresentação ou vídeo da área Conhecimento. A T.I. envia; os outros só veem na tela. */
export interface Material {
  id: number;
  titulo: string;
  descricao: string;
  arquivo_path: string;
  arquivo_nome: string;
  arquivo_tipo: string;
  arquivo_tamanho: number;
  /** quem vê: todos, ou só Diretoria e gestores (a T.I. sempre vê) */
  publico: 'todos' | 'gestores';
  /** false = rascunho: só a T.I. vê */
  publicado: boolean;
  atualizado_em: string;
}

export type NovoMaterial = Pick<Material, 'titulo' | 'descricao' | 'publico' | 'publicado'> & { id?: number };

export interface DetalheChamado {
  chamado: Chamado;
  comentarios: Comentario[];
  eventos: Evento[];
}

export interface NovoChamado {
  categoria_id: number;
  descricao: string;
  urgencia: Urgencia;
  anexo?: File | null;
}

export interface AlteracaoChamado {
  status?: Status;
  responsavel_id?: string | null;
  prioridade?: Prioridade;
}

export interface Indicadores {
  abertos: number;
  em_andamento: number;
  aguardando: number;
  atrasados: number;
  resolvidos_hoje: number;
  tempo_medio_resposta_min: number | null;
  satisfacao_media: number | null;
}

/** Horário comercial usado para contar o prazo (SLA) dos chamados */
export interface Expediente {
  /** false = prazo corrido, 24h por dia (como era antes) */
  ativo: boolean;
  fuso: string;
  /** 1 = segunda … 7 = domingo */
  dias: number[];
  /** 'HH:MM' */
  inicio: string;
  fim: string;
  /** null = sem pausa de almoço */
  almoco_inicio: string | null;
  almoco_fim: string | null;
}

export interface Feriado {
  /** 'AAAA-MM-DD' */
  data: string;
  descricao: string;
}
