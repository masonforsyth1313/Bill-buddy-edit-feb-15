import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { 
  FileText, 
  Edit, 
  DollarSign, 
  Calendar, 
  User, 
  Package, 
  CheckCircle, 
  Clock, 
  AlertTriangle,
  ArrowLeft,
  CreditCard
} from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const InvoiceViewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);

  useEffect(() => {
    fetchInvoice();
  }, [id]);

  const fetchInvoice = async () => {
    try {
      const response = await fetch(`${API}/invoices/${id}`);
      if (response.ok) {
        const data = await response.json();
        setInvoice(data);
      } else {
        toast.error('Failed to fetch invoice');
        navigate('/invoices');
      }
    } catch (error) {
      console.error('Error fetching invoice:', error);
      toast.error('Error loading invoice');
      navigate('/invoices');
    } finally {
      setLoading(false);
    }
  };

  const markAsPaid = async () => {
    try {
      const response = await fetch(`${API}/invoices/${id}/mark-paid`, {
        method: 'PUT',
      });

      if (response.ok) {
        toast.success('Invoice marked as paid!');
        setIsPaymentDialogOpen(false);
        fetchInvoice(); // Refresh invoice data
      } else {
        toast.error('Failed to mark invoice as paid');
      }
    } catch (error) {
      console.error('Error marking invoice as paid:', error);
      toast.error('Error updating invoice');
    }
  };

  const updateStatus = async (status) => {
    try {
      const response = await fetch(`${API}/invoices/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(status),
      });

      if (response.ok) {
        toast.success('Invoice status updated successfully');
        fetchInvoice(); // Refresh invoice data
      } else {
        toast.error('Failed to update invoice status');
      }
    } catch (error) {
      console.error('Error updating invoice status:', error);
      toast.error('Error updating invoice status');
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
        <IconComponent className=\"h-3 w-3\" />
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
      month: 'long',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className=\"space-y-6\">
        <div className=\"flex items-center justify-between\">
          <h1 className=\"text-3xl font-bold text-gray-900\">Loading Invoice...</h1>
        </div>
        <div className=\"animate-pulse space-y-4\">
          {[...Array(4)].map((_, i) => (
            <div key={i} className=\"h-32 bg-gray-200 rounded\"></div>
          ))}
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className=\"text-center py-12\">
        <FileText className=\"h-12 w-12 text-gray-400 mx-auto mb-4\" />
        <h3 className=\"text-lg font-medium text-gray-900 mb-2\">Invoice not found</h3>
        <p className=\"text-gray-500 mb-4\">The invoice you're looking for doesn't exist.</p>
        <Button asChild>
          <Link to=\"/invoices\">Back to Invoices</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className=\"space-y-6\" data-testid=\"invoice-view-page\">
      {/* Header */}\n      <div className=\"flex items-center justify-between\">
        <div className=\"flex items-center space-x-4\">
          <Button variant=\"outline\" size=\"sm\" asChild>
            <Link to=\"/invoices\">
              <ArrowLeft className=\"h-4 w-4 mr-2\" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className=\"text-3xl font-bold text-gray-900\">{invoice.invoice_number}</h1>
            <p className=\"text-gray-500\">Created on {formatDate(invoice.created_at)}</p>
          </div>
        </div>
        
        <div className=\"flex items-center space-x-2\">
          {getStatusBadge(invoice.status)}
          
          {invoice.status !== 'paid' && (
            <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid=\"mark-paid-btn\">
                  <CreditCard className=\"h-4 w-4 mr-2\" />
                  Mark as Paid
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Mark Invoice as Paid</DialogTitle>
                </DialogHeader>
                <div className=\"space-y-4\">
                  <p>Are you sure you want to mark this invoice as paid?</p>
                  <div className=\"bg-green-50 p-4 rounded-lg\">
                    <div className=\"flex items-center space-x-2\">
                      <DollarSign className=\"h-5 w-5 text-green-600\" />
                      <span className=\"font-medium text-green-900\">
                        Total Amount: {formatCurrency(invoice.total_amount)}
                      </span>
                    </div>\n                  </div>\n                  <div className=\"flex justify-end space-x-2\">\n                    <Button variant=\"outline\" onClick={() => setIsPaymentDialogOpen(false)}>\n                      Cancel\n                    </Button>\n                    <Button onClick={markAsPaid} data-testid=\"confirm-payment-btn\">\n                      <CheckCircle className=\"h-4 w-4 mr-2\" />\n                      Confirm Payment\n                    </Button>\n                  </div>\n                </div>\n              </DialogContent>\n            </Dialog>\n          )}\n          \n          <Button variant=\"outline\" asChild>\n            <Link to={`/invoices/${invoice.id}/edit`}>\n              <Edit className=\"h-4 w-4 mr-2\" />\n              Edit\n            </Link>\n          </Button>\n        </div>\n      </div>\n\n      {/* Invoice Details */}\n      <div className=\"grid grid-cols-1 lg:grid-cols-3 gap-6\">\n        {/* Client Information */}\n        <Card>\n          <CardHeader>\n            <CardTitle className=\"flex items-center space-x-2\">\n              <User className=\"h-5 w-5\" />\n              <span>Client Information</span>\n            </CardTitle>\n          </CardHeader>\n          <CardContent className=\"space-y-3\">\n            <div>\n              <div className=\"font-medium\">{invoice.client_name}</div>\n              <div className=\"text-sm text-gray-500\">{invoice.client_email}</div>\n            </div>\n            {invoice.client_address && (\n              <div>\n                <div className=\"text-sm font-medium text-gray-700\">Address:</div>\n                <div className=\"text-sm text-gray-600\">{invoice.client_address}</div>\n              </div>\n            )}\n          </CardContent>\n        </Card>\n\n        {/* Invoice Dates */}\n        <Card>\n          <CardHeader>\n            <CardTitle className=\"flex items-center space-x-2\">\n              <Calendar className=\"h-5 w-5\" />\n              <span>Important Dates</span>\n            </CardTitle>\n          </CardHeader>\n          <CardContent className=\"space-y-3\">\n            <div>\n              <div className=\"text-sm font-medium text-gray-700\">Issue Date:</div>\n              <div className=\"text-sm text-gray-900\">{formatDate(invoice.issue_date)}</div>\n            </div>\n            <div>\n              <div className=\"text-sm font-medium text-gray-700\">Due Date:</div>\n              <div className=\"text-sm text-gray-900\">{formatDate(invoice.due_date)}</div>\n            </div>\n            <div>\n              <div className=\"text-sm font-medium text-gray-700\">Last Updated:</div>\n              <div className=\"text-sm text-gray-900\">{formatDate(invoice.updated_at)}</div>\n            </div>\n          </CardContent>\n        </Card>\n\n        {/* Payment Summary */}\n        <Card>\n          <CardHeader>\n            <CardTitle className=\"flex items-center space-x-2\">\n              <DollarSign className=\"h-5 w-5\" />\n              <span>Payment Summary</span>\n            </CardTitle>\n          </CardHeader>\n          <CardContent className=\"space-y-3\">\n            <div className=\"flex justify-between\">\n              <span className=\"text-sm text-gray-700\">Subtotal:</span>\n              <span className=\"text-sm font-medium\">{formatCurrency(invoice.subtotal)}</span>\n            </div>\n            {invoice.tax_exempt ? (\n              <div className=\"flex justify-between text-orange-600\">\n                <span className=\"text-sm\">Tax (Exempt):</span>\n                <span className=\"text-sm font-medium\">{formatCurrency(0)}</span>\n              </div>\n            ) : (\n              <div className=\"flex justify-between\">\n                <span className=\"text-sm text-gray-700\">Tax ({invoice.tax_rate}%):</span>\n                <span className=\"text-sm font-medium\">{formatCurrency(invoice.tax_amount)}</span>\n              </div>\n            )}\n            <Separator />\n            <div className=\"flex justify-between\">\n              <span className=\"font-medium\">Total:</span>\n              <span className=\"font-bold text-lg\">{formatCurrency(invoice.total_amount)}</span>\n            </div>\n          </CardContent>\n        </Card>\n      </div>\n\n      {/* Invoice Items */}\n      <Card>\n        <CardHeader>\n          <CardTitle className=\"flex items-center space-x-2\">\n            <Package className=\"h-5 w-5\" />\n            <span>Items ({invoice.items.length})</span>\n          </CardTitle>\n        </CardHeader>\n        <CardContent>\n          <Table>\n            <TableHeader>\n              <TableRow>\n                <TableHead>Product/Service</TableHead>\n                <TableHead className=\"text-center\">Quantity</TableHead>\n                <TableHead className=\"text-right\">Unit Price</TableHead>\n                <TableHead className=\"text-right\">Total</TableHead>\n              </TableRow>\n            </TableHeader>\n            <TableBody>\n              {invoice.items.map((item, index) => (\n                <TableRow key={index}>\n                  <TableCell>\n                    <div>\n                      <div className=\"font-medium\">{item.product_name}</div>\n                      {item.description && (\n                        <div className=\"text-sm text-gray-500\">{item.description}</div>\n                      )}\n                    </div>\n                  </TableCell>\n                  <TableCell className=\"text-center\">{item.quantity}</TableCell>\n                  <TableCell className=\"text-right\">{formatCurrency(item.unit_price)}</TableCell>\n                  <TableCell className=\"text-right font-medium\">{formatCurrency(item.total)}</TableCell>\n                </TableRow>\n              ))}\n            </TableBody>\n          </Table>\n        </CardContent>\n      </Card>\n\n      {/* Notes */}\n      {invoice.notes && (\n        <Card>\n          <CardHeader>\n            <CardTitle>Notes</CardTitle>\n          </CardHeader>\n          <CardContent>\n            <div className=\"bg-gray-50 p-4 rounded-lg\">\n              <p className=\"text-gray-700 whitespace-pre-wrap\">{invoice.notes}</p>\n            </div>\n          </CardContent>\n        </Card>\n      )}\n\n      {/* Status Actions */}\n      <Card>\n        <CardHeader>\n          <CardTitle>Status Actions</CardTitle>\n        </CardHeader>\n        <CardContent>\n          <div className=\"flex flex-wrap gap-2\">\n            {invoice.status === 'draft' && (\n              <Button onClick={() => updateStatus('sent')} variant=\"outline\">\n                <FileText className=\"h-4 w-4 mr-2\" />\n                Mark as Sent\n              </Button>\n            )}\n            {(invoice.status === 'sent' || invoice.status === 'draft') && (\n              <Button onClick={() => updateStatus('overdue')} variant=\"outline\">\n                <AlertTriangle className=\"h-4 w-4 mr-2\" />\n                Mark as Overdue\n              </Button>\n            )}\n            {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (\n              <Button onClick={() => updateStatus('cancelled')} variant=\"outline\">\n                <AlertTriangle className=\"h-4 w-4 mr-2\" />\n                Cancel Invoice\n              </Button>\n            )}\n          </div>\n        </CardContent>\n      </Card>\n    </div>\n  );\n};\n\nexport default InvoiceViewPage;