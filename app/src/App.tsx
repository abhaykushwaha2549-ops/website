import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Firmware from './pages/Firmware';
import { useDevToolsBlocker } from './hooks/useDevToolsBlocker';

const Admin = lazy(() => import('./pages/Admin'));
const ADMIN_ROUTE_PATH = import.meta.env.VITE_ADMIN_PATH || '/lim-control-8f3a';

export default function App() {
  useDevToolsBlocker();

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path={ADMIN_ROUTE_PATH} element={<Admin />} />
        <Route path="/firmware" element={<Firmware />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  );
}
