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
}

export interface Chamado {
  id: number;
  protocolo: string;
  solicitante_id: string;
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
}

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
