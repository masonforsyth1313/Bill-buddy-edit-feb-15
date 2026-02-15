import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import Navbar from './components/Navbar';
import Dashboard from './components/Dashboard';
import ClientsPage from './components/ClientsPage';
import ClientDetailsPage from './components/ClientDetailsPage';
import ProductsPage from './components/ProductsPage';
import ProductGroupsPage from './components/ProductGroupsPage';
import InvoicesPage from './components/InvoicesPage';
import CreateInvoicePage from './components/CreateInvoicePage';
import InvoiceViewPage from './components/InvoiceViewPage';
import EstimatesPage from './components/EstimatesPage';
import CreateEstimatePage from './components/CreateEstimatePage';
import EstimateViewPage from './components/EstimateViewPage';
import SettingsPage from './components/SettingsPage';
import './App.css';

function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <BrowserRouter>
        <Navbar />
        <main className="container mx-auto px-4 py-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/clients/:id" element={<ClientDetailsPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/product-groups" element={<ProductGroupsPage />} />
            <Route path="/invoices" element={<InvoicesPage />} />
            <Route path="/invoices/create" element={<CreateInvoicePage />} />
            <Route path="/invoices/edit/:id" element={<CreateInvoicePage />} />
            <Route path="/invoices/:id" element={<InvoiceViewPage />} />
            <Route path="/estimates" element={<EstimatesPage />} />
            <Route path="/estimates/create" element={<CreateEstimatePage />} />
            <Route path="/estimates/:id" element={<EstimateViewPage />} />
            <Route path="/estimates/edit/:id" element={<CreateEstimatePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
        <Toaster />
      </BrowserRouter>
    </div>
  );
}

export default App;