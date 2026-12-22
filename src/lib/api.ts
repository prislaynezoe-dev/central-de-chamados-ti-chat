import type {
  AlteracaoChamado, Artigo, Categoria, Chamado, DetalheChamado, Expediente, Feriado, Material, NovaRespostaPronta, NovoArtigo, NovoMaterial, NovoChamado, Notificacao, RespostaPronta, Setor, Usuario,
} from './types';

/** Tudo o que as telas precisam do "back-end". Há duas implementações:
 *  - demo: dados de exemplo salvos no navegador (sem precisar de servidor)
 *  - supabase: banco real, login Microsoft 365 e e-mail */
export interface Api {
  modo: 'demo' | 'supabase';
  usuarioAtual(): Promise<Usuario | null>;
  aoMudarSessao(cb: () => void): () => void;
  entrarMicrosoft(): Promise<void>;
  entrarEmail(email: string, senha: string): Promise<void>;
  recuperarSenha(email: string): Promise<void>;
  definirNovaSenha(senha: string): Promise<void>;
  sair(): Promise<void>;

  categorias(): Promise<Categoria[]>;
  setores(): Promise<Setor[]>;
  equipeTI(): Promise<Usuario[]>;
  usuarios(): Promise<Usuario[]>;
  atualizarUsuario(id: string, dados: Partial<Pick<Usuario, 'perfil' | 'setor_id' | 'ramal' | 'equipamento' | 'ativo' | 'pode_moderar' | 'trocar_senha' | 'gestor'>>): Promise<void>;

  /** Só T.I.: apaga a conta, os chamados que a pessoa abriu e o login. */
  excluirUsuario(email: string): Promise<void>;

  meusChamados(): Promise<Chamado[]>;
  todosChamados(): Promise<Chamado[]>;
  chamado(id: number): Promise<DetalheChamado>;
  abrirChamado(dados: NovoChamado): Promise<Chamado>;
  comentar(chamadoId: number, texto: string, interno: boolean, anexo?: File | null): Promise<void>;
  alterarChamado(chamadoId: number, dados: AlteracaoChamado): Promise<void>;
  avaliar(chamadoId: number, nota: number, comentario: string): Promise<void>;
  reabrir(chamadoId: number, motivo: string): Promise<void>;

  /** Artigos publicados (usados nas sugestões ao abrir chamado) */
  artigos(): Promise<Artigo[]>;
  /** Alguém clicou "Resolveu!" num artigo sugerido: soma no contador */
  artigoResolveu(id: number): Promise<void>;

  // ---- Base de conhecimento (só T.I.) ----
  /** Todos os artigos, inclusive rascunhos */
  todosArtigos(): Promise<Artigo[]>;
  salvarArtigo(a: NovoArtigo): Promise<Artigo>;
  excluirArtigo(id: number): Promise<void>;
  respostasProntas(): Promise<RespostaPronta[]>;
  salvarRespostaPronta(r: NovaRespostaPronta): Promise<RespostaPronta>;
  excluirRespostaPronta(id: number): Promise<void>;
  respostaProntaUsada(id: number): Promise<void>;

  // ---- Materiais (manuais, apresentações e vídeos) ----
  /** Os que a pessoa pode ver. A T.I. recebe também os rascunhos */
  materiais(): Promise<Material[]>;
  /** Só T.I. Arquivo obrigatório no material novo; ao editar, só se for trocar */
  salvarMaterial(dados: NovoMaterial, arquivo?: File | null): Promise<void>;
  excluirMaterial(m: Material): Promise<void>;
  /** Conteúdo para mostrar na tela (PDF e imagem) */
  arquivoMaterial(m: Material): Promise<Blob>;
  /** Endereço temporário para tocar o vídeo sem baixar tudo antes */
  urlVideo(m: Material): Promise<string>;

  /** Minha foto: arquivo de imagem já recortado, 'avatar:<nome>' ou null (volta para as iniciais) */
  definirFoto(foto: Blob | string | null): Promise<void>;

  /** Prazos (SLA): horário comercial, feriados e horas por categoria. Só T.I. altera. */
  expediente(): Promise<Expediente>;
  salvarExpediente(dados: Expediente): Promise<void>;
  feriados(): Promise<Feriado[]>;
  adicionarFeriado(f: Feriado): Promise<void>;
  removerFeriado(data: string): Promise<void>;
  alterarSlaCategoria(categoriaId: number, horas: number): Promise<void>;

  // ---- Notificações (sino) ----
  /** Últimos 50 avisos da pessoa (etapas dos chamados) */
  notificacoes(): Promise<Notificacao[]>;
  /** Sem ids = marca todas */
  marcarNotificacoesLidas(ids?: number[]): Promise<void>;
  /** Tempo real: aviso novo para esta pessoa */
  aoNotificar(usuarioId: string, cb: (n: Notificacao) => void): () => void;
}

import { criarApiDemo } from './api-demo';
import { criarApiSupabase } from './api-supabase';
import { supabase } from './supabase';

export const api: Api = supabase ? criarApiSupabase(supabase) : criarApiDemo();
