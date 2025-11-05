import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
  ArrowLeft, 
  Mail, 
  Phone, 
  MapPin, 
  Building2,
  DollarSign,
  FileText,
  Trash2,
  Edit,
  Eye
} from 'lucide-react';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ClientDetailsPage = () => {
  const { id: clientId } = useParams();
  const navigate = useNavigate();
  
  const [client, setClient] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [creditBalance, setCreditBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState(null);

  useEffect(() => {
    fetchClientDetails();
  }, [clientId]);

  const fetchClientDetails = async () => {
    setLoading(true);
    try {
      // Fetch client info
      const clientResponse = await fetch(`${API}/clients/${clientId}`);
      if (clientResponse.ok) {
        const clientData = await clientResponse.json();
        setClient(clientData);
      }

      // Fetch client's invoices using the dedicated endpoint
      const invoicesResponse = await fetch(`${API}/clients/${clientId}/invoices`);
      if (invoicesResponse.ok) {
        const invoicesData = await invoicesResponse.json();
        // The endpoint returns {client, invoices, total_invoices, total_amount, paid_amount, pending_amount, overdue_amount}
        if (invoicesData.invoices) {
          setInvoices(invoicesData.invoices);
        }
      }

      // Fetch payment history for this client's invoices
      const allTransactionsResponse = await fetch(`${API}/clients/${clientId}/transactions`);
      if (allTransactionsResponse.ok) {
        const transactions = await allTransactionsResponse.json();
        setPaymentHistory(transactions);
      }

      // Fetch credit balance
      const creditResponse = await fetch(`${API}/clients/${clientId}/credits`);
      if (creditResponse.ok) {
        const creditData = await creditResponse.json();
        setCreditBalance(creditData);
      }
    } catch (error) {
      console.error('Error fetching client details:', error);
      toast.error('Failed to load client details');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteInvoice = async (invoiceId) => {
    try {
      const response = await fetch(`${API}/invoices/${invoiceId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('Invoice deleted successfully');
        setDeleteDialogOpen(false);
        setInvoiceToDelete(null);
        fetchClientDetails(); // Refresh data
      } else {
        toast.error('Failed to delete invoice');
      }
    } catch (error) {
      console.error('Error deleting invoice:', error);
      toast.error('Error deleting invoice');
    }
  };

  const getStatusColor = (status) => {
    const statusMap = {
      'paid': 'bg-green-500',
      'partially_paid': 'bg-yellow-500',
      'sent': 'bg-blue-500',
      'draft': 'bg-gray-500',
      'overdue': 'bg-red-500',
      'overpaid': 'bg-purple-500'
    };
    return statusMap[status] || 'bg-gray-500';
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="container mx-auto p-6">
        <Button onClick={() => navigate('/clients')} variant="ghost">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Clients
        </Button>
        <div className="mt-8 text-center">
          <p className="text-lg">Client not found</p>
        </div>
      </div>
    );
  }

  const totalInvoiced = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + (inv.amount_paid || 0), 0);
  const totalOutstanding = invoices.reduce((sum, inv) => sum + (inv.remaining_balance || 0), 0);

  return (
    <div className="container mx-auto p-6">
      {/* Header */}
      <div className="mb-6">
        <Button onClick={() => navigate('/clients')} variant="ghost" className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Clients
        </Button>
        
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold">
              {client.first_name} {client.last_name}
            </h1>
            {client.business_name && (
              <p className="text-lg text-gray-600 flex items-center gap-2 mt-1">
                <Building2 className="h-4 w-4" />
                {client.business_name}
              </p>
            )}
          </div>
          <Button onClick={() => navigate(`/clients`)}>
            <Edit className="h-4 w-4 mr-2" />
            Edit Client
          </Button>
        </div>
      </div>

      {/* Contact Information */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Contact Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {client.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-gray-500" />
                <span>{client.email}</span>
              </div>
            )}
            {client.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-gray-500" />
                <span>{client.phone}</span>
              </div>
            )}
            {(client.address || client.city || client.province) && (
              <div className="flex items-start gap-2 md:col-span-2">
                <MapPin className="h-4 w-4 text-gray-500 mt-1" />
                <div>
                  {client.address && <div>{client.address}</div>}
                  {(client.city || client.province) && (
                    <div>
                      {client.city}{client.city && client.province && ', '}{client.province}
                    </div>
                  )}
                  {client.country && <div>{client.country}</div>}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Financial Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Total Invoiced</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalInvoiced.toFixed(2)}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Total Paid</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${totalPaid.toFixed(2)}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Outstanding</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">${totalOutstanding.toFixed(2)}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Available Credit</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              ${creditBalance?.available_credit?.toFixed(2) || '0.00'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Invoices */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Invoices ({invoices.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No invoices for this client yet</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-2">Invoice #</th>
                    <th className="text-left py-3 px-2">Date</th>
                    <th className="text-left py-3 px-2">Due Date</th>
                    <th className="text-right py-3 px-2">Total</th>
                    <th className="text-right py-3 px-2">Paid</th>
                    <th className="text-right py-3 px-2">Balance</th>
                    <th className="text-center py-3 px-2">Status</th>
                    <th className="text-center py-3 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b hover:bg-gray-50">
                      <td className="py-3 px-2 font-medium">{invoice.invoice_number}</td>
                      <td className="py-3 px-2">{new Date(invoice.issue_date).toLocaleDateString()}</td>
                      <td className="py-3 px-2">{new Date(invoice.due_date).toLocaleDateString()}</td>
                      <td className="py-3 px-2 text-right">${invoice.total_amount.toFixed(2)}</td>
                      <td className="py-3 px-2 text-right">${(invoice.amount_paid || 0).toFixed(2)}</td>
                      <td className="py-3 px-2 text-right">${(invoice.remaining_balance || 0).toFixed(2)}</td>
                      <td className="py-3 px-2 text-center">
                        <Badge className={getStatusColor(invoice.status)}>
                          {invoice.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex justify-center gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/invoices/${invoice.id}`)}
                            title="View Invoice"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
                            title="Edit Invoice"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setInvoiceToDelete(invoice);
                              setDeleteDialogOpen(true);
                            }}
                            title="Delete Invoice"
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment History */}
      <Card>
        <CardHeader>
          <CardTitle>Payment History ({paymentHistory.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {paymentHistory.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No payment history</p>
          ) : (
            <div className="space-y-3">
              {paymentHistory.map((transaction) => (
                <div key={transaction.id} className="flex justify-between items-center p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <DollarSign className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="font-medium">
                        {transaction.transaction_type === 'payment' ? 'Payment' : 
                         transaction.transaction_type === 'credit' ? 'Credit Created' : 
                         'Credit Applied'}
                      </p>
                      {transaction.notes && (
                        <p className="text-sm text-gray-600">{transaction.notes}</p>
                      )}
                      <p className="text-xs text-gray-500">
                        {new Date(transaction.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${
                      transaction.transaction_type === 'payment' ? 'text-green-600' : 'text-purple-600'
                    }`}>
                      ${transaction.amount.toFixed(2)}
                    </p>
                    {transaction.payment_method && (
                      <p className="text-xs text-gray-500">{transaction.payment_method}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Invoice</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="mb-4">
              Are you sure you want to delete invoice{' '}
              <strong>{invoiceToDelete?.invoice_number}</strong>?
            </p>
            <p className="text-sm text-red-600">
              This action cannot be undone. All payment history for this invoice will be deleted.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={() => handleDeleteInvoice(invoiceToDelete.id)}
            >
              Delete Invoice
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientDetailsPage;
