import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Carregando } from './components/ui';
import { useSessao } from './lib/sessao';
import Pessoas from './pages/admin/Pessoas';
import Chamado from './pages/Chamado';
import Entrar from './pages/Entrar';
import Inicio from './pages/Inicio';
import NovaSenha from './pages/NovaSenha';
import NovoChamado from './pages/NovoChamado';
import Painel from './pages/ti/Painel';
import Chat from './pages/chat/Chat';
import { Layout } from './components/Layout';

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
        ) : (
          <>
            <Route path="/" element={ehTI ? <Navigate to="/ti" replace /> : <Inicio />} />
            <Route path="/meus" element={<Inicio />} />
            <Route path="/novo" element={<NovoChamado />} />
            <Route path="/chamados/:id" element={<Chamado />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/chat/:id" element={<Chat />} />
            <Route path="/ti" element={ehTI ? <Painel /> : <Navigate to="/" replace />} />
            <Route path="/admin/pessoas" element={ehAdmin ? <Pessoas /> : <Navigate to="/" replace />} />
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
