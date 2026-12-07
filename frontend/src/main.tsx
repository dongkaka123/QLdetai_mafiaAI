import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ThongBaoProvider, XacNhanProvider } from './thanhPhan';
import './styles.css';

createRoot(document.getElementById('goc')!).render(
  <StrictMode>
    <ThongBaoProvider>
      <XacNhanProvider>
        <App />
      </XacNhanProvider>
    </ThongBaoProvider>
  </StrictMode>
);
