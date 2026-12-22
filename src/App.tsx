import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Carregando } from './components/ui';
import { useSessao } from './lib/sessao';
import Pessoas from './pages/admin/Pessoas';
import Prazos from './pages/admin/Prazos';
import Chamado from './pages/Chamado';
import Entrar from './pages/Entrar';
import Inicio from './pages/Inicio';
import NovaSenha from './pages/NovaSenha';
import NovoChamado from './pages/NovoChamado';
import Materiais from './pages/Materiais';
import Perfil from './pages/Perfil';
import Conhecimento from './pages/ti/Conhecimento';
import Painel from './pages/ti/Painel';
import Chat from './pages/chat/Chat';
import { Layout } from './components/Layout';
import { api } from './lib/api';

export default function App() {
  const { usuario, carregando, ehTI, ehAdmin } = useSessao();

  if (carregando) return <Carregando />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/nova-senha" element={<NovaSenha />} />
        {usuario?.trocar_senha ? (
          // senha provisória: antes de qualquer coisa, a pessoa cria a senha dela
          <Route path="*" element={<NovaSenha obrigatoria />} />
        ) : !usuario ? (
          <Route path="*" element={<Entrar />} />
        ) : !usuario.ativo ? (
          // cadastro inativo ou conta nova que a T.I. ainda não liberou
          <Route path="*" element={<AcessoBloqueado />} />
        ) : (
          <>
            <Route path="/" element={ehTI ? <Navigate to="/ti" replace /> : <Inicio />} />
            <Route path="/meus" element={<Inicio />} />
            <Route path="/novo" element={<NovoChamado />} />
            <Route path="/chamados/:id" element={<Chamado />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/chat/:id" element={<Chat />} />
            <Route path="/perfil" element={<Perfil />} />
            <Route path="/conhecimento" element={ehTI ? <Navigate to="/ti/conhecimento" replace /> : <Materiais />} />
            <Route path="/ti" element={ehTI ? <Painel /> : <Navigate to="/" replace />} />
            <Route path="/ti/conhecimento" element={ehTI ? <Conhecimento /> : <Navigate to="/" replace />} />
            <Route path="/admin/pessoas" element={ehAdmin ? <Pessoas /> : <Navigate to="/" replace />} />
            <Route path="/admin/prazos" element={ehAdmin ? <Prazos /> : <Navigate to="/" replace />} />
            <Route path="*" element={
              <Layout>
                <div className="cartao p-8 text-center">
                  <p className="text-xl font-semibold">Esta página não existe.</p>
                  <Link to="/" className="btn-primario mt-4">Ir para o início</Link>
                </div>
              </Layout>
            } />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}

function AcessoBloqueado() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <div className="cartao p-8 text-center">
        <p className="text-xl font-semibold">Seu acesso ao ELO está desativado ou aguardando liberação.</p>
        <p className="mt-2 texto-suave">Fale com a T.I. para liberar o seu cadastro.</p>
        <button className="btn-primario mt-6" onClick={async () => { await api.sair(); location.assign('/'); }}>Sair</button>
      </div>
    </main>
  );
}
