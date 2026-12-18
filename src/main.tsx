import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { ProvedorAvisos } from './lib/aviso';
import { ProvedorSessao } from './lib/sessao';
import { ProvedorChat } from './lib/chat/contexto';
import { ProvedorNotificacoes } from './lib/notificacoes';
import { AlarmeNotas } from './components/AlarmeNotas';
import { aplicarTemaSalvo } from './lib/tema';

aplicarTemaSalvo();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProvedorAvisos>
      <ProvedorSessao>
        <ProvedorChat>
          <ProvedorNotificacoes>
            <App />
            <AlarmeNotas />
          </ProvedorNotificacoes>
        </ProvedorChat>
      </ProvedorSessao>
    </ProvedorAvisos>
  </StrictMode>,
);
