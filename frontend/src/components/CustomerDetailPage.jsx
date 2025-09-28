import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  User, 
  Building2, 
  Mail, 
  Phone, 
  MapPin, 
  FileText, 
  DollarSign, 
  Calendar,
  ArrowLeft,
  Edit,
  Plus,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CustomerDetailPage = () => {
  const { id } = useParams();
  const [customerData, setCustomerData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCustomerData();
  }, [id]);

  const fetchCustomerData = async () => {
    try {
      const response = await fetch(`${API}/clients/${id}/invoices`);
      if (response.ok) {
        const data = await response.json();
        setCustomerData(data);
      } else {
        toast.error('Failed to fetch customer data');
      }
    } catch (error) {
      console.error('Error fetching customer data:', error);
      toast.error('Error loading customer data');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      draft: { icon: Clock, color: 'bg-gray-500', label: 'Draft' },
      sent: { icon: FileText, color: 'bg-blue-500', label: 'Sent' },
      paid: { icon: CheckCircle, color: 'bg-green-500', label: 'Paid' },
      overdue: { icon: AlertTriangle, color: 'bg-red-500', label: 'Overdue' },
      cancelled: { icon: AlertTriangle, color: 'bg-orange-500', label: 'Cancelled' },
    };

    const config = statusConfig[status] || statusConfig.draft;
    const IconComponent = config.icon;
    
    return (
      <Badge className={`${config.color} text-white flex items-center space-x-1`}>
        <IconComponent className="h-3 w-3" />
        <span>{config.label}</span>
      </Badge>
    );
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Loading Customer...</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  if (!customerData) {
    return (
      <div className="text-center py-12">
        <User className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Customer not found</h3>
        <p className="text-gray-500 mb-4">The customer you're looking for doesn't exist.</p>
        <Button asChild>
          <Link to="/clients">Back to Customers</Link>
        </Button>
      </div>
    );
  }

  const { client, invoices, total_invoices, total_amount, paid_amount, pending_amount, overdue_amount } = customerData;

  return (
    <div className="space-y-6" data-testid="customer-detail-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="outline" size="sm" asChild>
            <Link to="/clients">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Link>
          </Button>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-3xl font-bold text-gray-900">
                {client.first_name} {client.last_name || '[Last Name]'}
              </h1>
              {(!client.email || !client.phone || !client.business_name) && (
                <Badge variant="outline" className="text-orange-600 border-orange-300">
                  Incomplete Profile
                </Badge>
              )}
            </div>
            {client.business_name ? (
              <p className="text-lg text-gray-600 flex items-center mt-1">
                <Building2 className="h-4 w-4 mr-2" />
                {client.business_name}
              </p>
            ) : (
              <p className="text-lg text-gray-400 flex items-center mt-1">
                <Building2 className="h-4 w-4 mr-2" />
                <span className="italic">No business name provided</span>
              </p>
            )}
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button asChild>
            <Link to={`/invoices/create?client=${client.id}`}>
              <Plus className="h-4 w-4 mr-2" />
              New Invoice
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/clients/${client.id}/edit`}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Customer
            </Link>
          </Button>
        </div>
      </div>

      {/* Customer Information & Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Contact Information */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <User className="h-5 w-5" />
              <span>Contact Information</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center space-x-3">
              <Mail className="h-4 w-4 text-gray-400" />
              <div>
                <div className="text-sm font-medium text-gray-700">Email</div>
                <div className="text-sm text-gray-900">{client.email}</div>
              </div>
            </div>
            
            {client.phone && (
              <div className="flex items-center space-x-3">
                <Phone className="h-4 w-4 text-gray-400" />
                <div>
                  <div className="text-sm font-medium text-gray-700">Phone</div>
                  <div className="text-sm text-gray-900">{client.phone}</div>
                </div>
              </div>
            )}
            
            {(client.address || client.city || client.country) && (
              <div className="flex items-start space-x-3">
                <MapPin className="h-4 w-4 text-gray-400 mt-1" />
                <div>
                  <div className="text-sm font-medium text-gray-700">Address</div>
                  <div className="text-sm text-gray-900">
                    {client.address && <div>{client.address}</div>}
                    {(client.city || client.country) && (
                      <div>{[client.city, client.country].filter(Boolean).join(', ')}</div>
                    )}
                  </div>
                </div>
              </div>
            )}
            
            <div className="flex items-center space-x-3">
              <Calendar className="h-4 w-4 text-gray-400" />
              <div>
                <div className="text-sm font-medium text-gray-700">Customer Since</div>
                <div className="text-sm text-gray-900">{formatDate(client.created_at)}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Financial Stats */}
        <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-gradient-to-r from-green-500 to-green-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 text-sm">Total Revenue</p>
                  <p className="text-2xl font-bold">{formatCurrency(total_amount)}</p>
                </div>
                <DollarSign className="h-8 w-8 text-green-200" />
              </div>
              <p className="text-green-100 text-xs mt-2">From {total_invoices} invoices</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-r from-blue-500 to-blue-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm">Paid Amount</p>
                  <p className="text-2xl font-bold">{formatCurrency(paid_amount)}</p>
                </div>
                <CheckCircle className="h-8 w-8 text-blue-200" />
              </div>
              <p className="text-blue-100 text-xs mt-2">
                {Math.round((paid_amount / total_amount) * 100) || 0}% of total
              </p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-r from-orange-500 to-orange-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-orange-100 text-sm">Outstanding</p>
                  <p className="text-2xl font-bold">{formatCurrency(pending_amount + overdue_amount)}</p>
                </div>
                <TrendingUp className="h-8 w-8 text-orange-200" />
              </div>
              <p className="text-orange-100 text-xs mt-2">
                Pending: {formatCurrency(pending_amount)} | Overdue: {formatCurrency(overdue_amount)}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invoice History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FileText className="h-5 w-5" />
            <span>Invoice History ({total_invoices})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No invoices yet</h3>
              <p className="text-gray-500 mb-4">Create the first invoice for this customer.</p>
              <Button asChild>
                <Link to={`/invoices/create?client=${client.id}`}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Invoice
                </Link>
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                    <TableCell>{formatDate(invoice.issue_date)}</TableCell>
                    <TableCell>{formatDate(invoice.due_date)}</TableCell>
                    <TableCell>{formatCurrency(invoice.total_amount)}</TableCell>
                    <TableCell>{getStatusBadge(invoice.status)}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/invoices/${invoice.id}`}>
                          View
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CustomerDetailPage;