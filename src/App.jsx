import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './Layout';
import Dashboard from './pages/Dashboard';
import TradeJournal from './pages/TradeJournal';
import TelegramSetup from './pages/TelegramSetup';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/TradeJournal" element={<TradeJournal />} />
        <Route path="/TelegramSetup" element={<TelegramSetup />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
