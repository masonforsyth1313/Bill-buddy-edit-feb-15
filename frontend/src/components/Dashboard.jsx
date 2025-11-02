import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, FileText, Users, Package, TrendingUp, Clock, AlertTriangle, Calculator, CheckCircle, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = () => {
  const [stats, setStats] = useState({
    total_invoices: 0,
    total_clients: 0,
    total_products: 0,
    total_revenue: 0,
    pending_amount: 0,
    overdue_amount: 0,
    paid_invoices_count: 0,
    pending_invoices_count: 0,
    overdue_invoices_count: 0,
    // Estimate statistics
    total_estimates: 0,
    draft_estimates_count: 0,
    draft_estimates_amount: 0,
    sent_estimates_count: 0,
    sent_estimates_amount: 0,
    accepted_estimates_count: 0,
    accepted_estimates_amount: 0,
    converted_estimates_count: 0,
    expired_estimates_count: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const response = await fetch(`${API}/dashboard/stats`);
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      } else {
        toast.error('Failed to fetch dashboard statistics');
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      toast.error('Error loading dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(8)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </CardHeader>
              <CardContent>
                <div className="h-8 bg-gray-200 rounded w-full"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <div className="flex space-x-3">
          <Button asChild variant="outline">
            <Link to="/clients">Manage Clients</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/products">Manage Products</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/estimates/create">Create Estimate</Link>
          </Button>
          <Button asChild>
            <Link to="/invoices/create">Create Invoice</Link>
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Link to="/invoices" className="block transition-transform hover:scale-105">
          <Card className="bg-gradient-to-r from-blue-500 to-blue-600 text-white cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium opacity-90">Total Revenue</CardTitle>
              <DollarSign className="h-4 w-4 opacity-90" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(stats.total_revenue)}</div>
              <p className="text-xs opacity-90">
                From {stats.paid_invoices_count} paid invoices
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/invoices" className="block transition-transform hover:scale-105">
          <Card className="bg-gradient-to-r from-green-500 to-green-600 text-white cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium opacity-90">Total Invoices</CardTitle>
              <FileText className="h-4 w-4 opacity-90" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_invoices}</div>
              <p className="text-xs opacity-90">
                {stats.paid_invoices_count} paid, {stats.pending_invoices_count} pending
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/clients" className="block transition-transform hover:scale-105">
          <Card className="bg-gradient-to-r from-purple-500 to-purple-600 text-white cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium opacity-90">Total Clients</CardTitle>
              <Users className="h-4 w-4 opacity-90" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_clients}</div>
              <p className="text-xs opacity-90">
                Active customers
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/products" className="block transition-transform hover:scale-105">
          <Card className="bg-gradient-to-r from-orange-500 to-orange-600 text-white cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium opacity-90">Products & Services</CardTitle>
              <Package className="h-4 w-4 opacity-90" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_products}</div>
              <p className="text-xs opacity-90">
                Available for invoicing
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Financial Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link to="/invoices?status=pending" className="block transition-transform hover:scale-105">
          <Card className="cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-green-600">Pending Amount</CardTitle>
              <Clock className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(stats.pending_amount)}</div>
              <p className="text-xs text-gray-600">
                {stats.pending_invoices_count} pending invoices
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/invoices?status=overdue" className="block transition-transform hover:scale-105">
          <Card className="cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-red-600">Overdue Amount</CardTitle>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{formatCurrency(stats.overdue_amount)}</div>
              <p className="text-xs text-gray-600">
                {stats.overdue_invoices_count} overdue invoices
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link to="/invoices?status=paid" className="block transition-transform hover:scale-105">
          <Card className="cursor-pointer h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-blue-600">Payment Rate</CardTitle>
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {stats.total_invoices > 0 ? Math.round((stats.paid_invoices_count / stats.total_invoices) * 100) : 0}%
              </div>
              <p className="text-xs text-gray-600">
                Invoices paid on time
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Estimates Overview */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">Estimates</h2>
          <Button asChild variant="outline" size="sm">
            <Link to="/estimates">View All Estimates</Link>
          </Button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Link to="/estimates" className="block transition-transform hover:scale-105">
            <Card className="bg-gradient-to-r from-indigo-500 to-indigo-600 text-white cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium opacity-90">Total Estimates</CardTitle>
                <Calculator className="h-4 w-4 opacity-90" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.total_estimates}</div>
                <p className="text-xs opacity-90">
                  {stats.accepted_estimates_count} accepted, {stats.sent_estimates_count} sent
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/estimates?status=sent" className="block transition-transform hover:scale-105">
            <Card className="cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-blue-600">Pending Estimates</CardTitle>
                <Clock className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">{formatCurrency(stats.sent_estimates_amount)}</div>
                <p className="text-xs text-gray-600">
                  {stats.sent_estimates_count} sent estimates awaiting response
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/estimates?status=accepted" className="block transition-transform hover:scale-105">
            <Card className="cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-green-600">Accepted Estimates</CardTitle>
                <CheckCircle className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{formatCurrency(stats.accepted_estimates_amount)}</div>
                <p className="text-xs text-gray-600">
                  {stats.accepted_estimates_count} estimates ready for invoicing
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/estimates" className="block transition-transform hover:scale-105">
            <Card className="cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-orange-600">Conversion Rate</CardTitle>
                <TrendingUp className="h-4 w-4 text-orange-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-600">
                  {stats.total_estimates > 0 ? Math.round((stats.converted_estimates_count / stats.total_estimates) * 100) : 0}%
                </div>
                <p className="text-xs text-gray-600">
                  {stats.converted_estimates_count} estimates converted to invoices
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Estimates Status Cards */}
        {(stats.draft_estimates_count > 0 || stats.expired_estimates_count > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {stats.draft_estimates_count > 0 && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-gray-600">Draft Estimates</CardTitle>
                  <FileText className="h-4 w-4 text-gray-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-gray-600">{formatCurrency(stats.draft_estimates_amount)}</div>
                  <p className="text-xs text-gray-600">
                    {stats.draft_estimates_count} draft estimates worth completing
                  </p>
                </CardContent>
              </Card>
            )}

            {stats.expired_estimates_count > 0 && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-red-600">Expired Estimates</CardTitle>
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-red-600">{stats.expired_estimates_count}</div>
                  <p className="text-xs text-gray-600">
                    Estimates that need attention or renewal
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to="/estimates/create">Create New Estimate</Link>
            </Button>
            <Button asChild>
              <Link to="/invoices/create">Create New Invoice</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/clients">Add New Client</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/products">Add Product/Service</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/estimates">View All Estimates</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/invoices">View All Invoices</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;