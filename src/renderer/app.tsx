import React from 'react';
import { createRoot } from 'react-dom/client';
import { Sidebar } from '@shared/ui/Sidebar';
import { useRouterStore } from '@shared/router/router.store';
import { AgendaView } from '@modules/agenda';
import { ComandasView } from '@modules/comandas';
import { CaixaView } from '@modules/caixa';
import { ClientesView } from '@modules/clientes';
import { ServicosView } from '@modules/servicos';
import { ProfissionaisView } from '@modules/profissionais';
import { TitleBar } from '@shared/ui/TitleBar';
import { UpdateBanner } from '@shared/ui/UpdateBanner';
import { iniciarMonitoramentoAtualizacao } from '@shared/lib/update.store';
import { iniciarSincronizacaoRealtime } from '@shared/lib/realtime.store';

// Assina eventos globais do app uma única vez no bootstrap (no-op fora do ambiente alvo).
iniciarMonitoramentoAtualizacao();
iniciarSincronizacaoRealtime();

function App() {
  const currentRoute = useRouterStore((s) => s.currentRoute);

  return (
    <div id="app" className="flex flex-col w-screen h-screen overflow-hidden bg-[#0d0b06]">
      {/* Barra de Título Customizada para Windows (arrastar, minimizar, maximizar, fechar) */}
      <TitleBar />

      <div className="flex flex-1 w-full min-h-0 overflow-hidden">
        <Sidebar />

        <div className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden bg-[#16130b]">
          {currentRoute === '/agenda' && <AgendaView />}
          {currentRoute === '/comandas' && <ComandasView />}
          {currentRoute === '/caixa' && <CaixaView />}
          {currentRoute === '/clientes' && <ClientesView />}
          {currentRoute === '/servicos' && <ServicosView />}
          {currentRoute === '/profissionais' && <ProfissionaisView />}
        </div>
      </div>

      <UpdateBanner />
    </div>
  );
}

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
