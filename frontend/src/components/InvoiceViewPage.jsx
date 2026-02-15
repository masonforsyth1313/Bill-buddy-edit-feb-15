import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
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
  CreditCard,
  Download,
  File,
  Trash2
} from 'lucide-react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Helper function to extract error message from API response
const getErrorMessage = (error, fallback = 'An error occurred') => {
  if (typeof error === 'string') return error;
  if (typeof error?.detail === 'string') return error.detail;
  if (Array.isArray(error?.detail)) {
    return error.detail.map(e => e.msg || e.message || JSON.stringify(e)).join(', ');
  }
  if (error?.message) return error.message;
  return fallback;
};

const InvoiceViewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEstimate = location.pathname.includes('/estimates/');
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isCreditDialogOpen, setIsCreditDialogOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditNotes, setCreditNotes] = useState('');
  const [clientCredits, setClientCredits] = useState(null);
  const [paymentTransactions, setPaymentTransactions] = useState([]);
  const [generatedDocs, setGeneratedDocs] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(null);

  useEffect(() => {
    fetchInvoice();
    fetchDocuments();
  }, [id]);

  // Set payment amount to remaining balance when invoice loads or dialog opens
  useEffect(() => {
    if (invoice && isPaymentDialogOpen) {
      setPaymentAmount((invoice.remaining_balance || invoice.total_amount).toString());
    }
  }, [invoice, isPaymentDialogOpen]);

  const fetchDocuments = async () => {
    try {
      const response = await fetch(`${API}/invoices/${id}/documents`);
      if (response.ok) {
        const docs = await response.json();
        setGeneratedDocs(docs);
      }
    } catch (error) {
      console.error('Error fetching documents:', error);
    }
  };

  const generateDocument = async () => {
    setGenerating(true);
    
    try {
      console.log('Generating document for invoice:', id);
      const endpoint = isEstimate ? 'estimates' : 'invoices';
      const response = await fetch(`${API}/${endpoint}/${id}/generate`, {
        method: 'POST',
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Document generation response:', result);
        
        // Auto-download the file immediately
        const downloadUrl = `${API}${result.download_url}`;
        console.log('Starting download from:', downloadUrl);
        toast.info('Downloading document...');
        
        try {
          const downloadResponse = await fetch(downloadUrl);
          console.log('Download response status:', downloadResponse.status);
          
          if (downloadResponse.ok) {
            const blob = await downloadResponse.blob();
            console.log('Blob size:', blob.size);
            
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = result.filename;
            document.body.appendChild(a);
            console.log('Triggering download click for:', result.filename);
            a.click();
            
            // Small delay before cleanup
            setTimeout(() => {
              window.URL.revokeObjectURL(url);
              document.body.removeChild(a);
            }, 100);
            
            toast.success(`Downloaded: ${result.filename}`);
          } else {
            console.error('Download response not ok:', downloadResponse.status);
            toast.error('Download failed - server error');
          }
        } catch (downloadError) {
          console.error('Download error:', downloadError);
          toast.error('Download failed - network error');
        }
        
        // Also set the download URL for manual retry
        setDownloadUrl({
          url: downloadUrl,
          filename: result.filename
        });
        
        // Refresh generated documents list
        fetchDocuments();
        
      } else {
        const error = await response.text();
        console.error('Generation error:', error);
        toast.error('Failed to generate document');
      }
    } catch (error) {
      console.error('Error generating document:', error);
      toast.error('Error generating document');
    } finally {
      setGenerating(false);
    }
  };

  const downloadDocument = async (docId, filename) => {
    try {
      const response = await fetch(`${API}/documents/${docId}/download`);
      if (response.ok) {
        const blob = await response.blob();
        
        // Create download link
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        
        // Append to body, click, and cleanup
        document.body.appendChild(a);
        a.click();
        
        // Cleanup after a brief delay
        setTimeout(() => {
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        }, 100);
        
        toast.success('Document downloaded');
      } else {
        toast.error('Failed to download document');
      }
    } catch (error) {
      console.error('Error downloading document:', error);
      toast.error('Error downloading document');
    }
  };

  const fetchInvoice = async () => {
    try {
      // Add timestamp to URL to prevent caching
      const timestamp = new Date().getTime();
      const endpoint = isEstimate ? 'estimates' : 'invoices';
      const response = await fetch(`${API}/${endpoint}/${id}?t=${timestamp}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      if (response.ok) {
        const data = await response.json();
        setInvoice(data);
        
        // Fetch payment transactions (only for invoices)
        if (!isEstimate) {
          await fetchPaymentTransactions();
        }
        
        // Fetch client credits if invoice has client
        if (data.client_id) {
          await fetchClientCredits(data.client_id);
        }
      } else {
        toast.error(`Failed to fetch ${isEstimate ? 'estimate' : 'invoice'}`);
        navigate(isEstimate ? '/estimates' : '/invoices');
      }
    } catch (error) {
      console.error(`Error fetching ${isEstimate ? 'estimate' : 'invoice'}:`, error);
      toast.error(`Error loading ${isEstimate ? 'estimate' : 'invoice'}`);
      navigate(isEstimate ? '/estimates' : '/invoices');
    } finally {
      setLoading(false);
    }
  };

  const fetchPaymentTransactions = async () => {
    try {
      const response = await fetch(`${API}/invoices/${id}/transactions`);
      if (response.ok) {
        const transactions = await response.json();
        setPaymentTransactions(transactions);
      }
    } catch (error) {
      console.error('Error fetching payment transactions:', error);
    }
  };

  const fetchClientCredits = async (clientId) => {
    try {
      const response = await fetch(`${API}/clients/${clientId}/credits`);
      if (response.ok) {
        const credits = await response.json();
        setClientCredits(credits);
      }
    } catch (error) {
      console.error('Error fetching client credits:', error);
    }
  };

  const recordPayment = async () => {
    if (!paymentAmount || parseFloat(paymentAmount) <= 0) {
      toast.error('Please enter a valid payment amount');
      return;
    }

    try {
      const response = await fetch(`${API}/invoices/${id}/payment`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: parseFloat(paymentAmount),
          payment_method: paymentMethod,
          reference_number: referenceNumber || null,
          notes: paymentNotes || null
        }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(result.message || 'Payment recorded successfully!');
        
        // Show overpayment credit info if applicable
        if (result.credit_created) {
          toast.info(`Overpayment of $${result.credit_created.toFixed(2)} added as credit`);
        }
        
        setIsPaymentDialogOpen(false);
        setPaymentAmount('');
        setPaymentMethod('cash');
        setReferenceNumber('');
        setPaymentNotes('');
        
        // Wait before reload to allow requests to complete
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to record payment'));
      }
    } catch (error) {
      console.error('Error recording payment:', error);
      toast.error('Error recording payment');
    }
  };

  const applyCredit = async () => {
    if (!creditAmount || parseFloat(creditAmount) <= 0) {
      toast.error('Please enter a valid credit amount');
      return;
    }

    try {
      const response = await fetch(`${API}/invoices/${id}/apply-credit`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          credit_amount: parseFloat(creditAmount),
          notes: creditNotes || null
        }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(result.message);
        setIsCreditDialogOpen(false);
        setCreditAmount('');
        setCreditNotes('');
        
        // Force complete page reload to ensure fresh data
        window.location.reload();
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to apply credit'));
      }
    } catch (error) {
      console.error('Error applying credit:', error);
      toast.error('Error applying credit');
    }
  };

  const clearPayment = async () => {
    try {
      console.log('Clearing payment for invoice:', id);
      const response = await fetch(`${API}/invoices/${id}/clear-payment`, {
        method: 'PUT',
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Clear payment response:', result);
        toast.success(result.message || 'Payment cleared successfully!');
        
        // Update invoice state directly instead of page reload
        setInvoice(prevInvoice => ({
          ...prevInvoice,
          amount_paid: 0.0,
          remaining_balance: prevInvoice.total_amount,
          status: 'sent'
        }));
        
        console.log('Invoice state updated directly');
      } else {
        const error = await response.json();
        console.error('Clear payment error:', error);
        toast.error(getErrorMessage(error, 'Failed to clear payment'));
      }
    } catch (error) {
      console.error('Error clearing payment:', error);
      toast.error('Error clearing payment');
    }
  };

  const deleteInvoice = async () => {
    try {
      console.log('Deleting invoice:', id);
      const endpoint = isEstimate ? 'estimates' : 'invoices';
      const response = await fetch(`${API}/${endpoint}/${id}`, {
        method: 'DELETE',
      });

      console.log('Delete response status:', response.status);

      if (response.ok) {
        const result = await response.json();
        console.log('Delete response:', result);
        toast.success(result.message || `${isEstimate ? 'Estimate' : 'Invoice'} deleted successfully!`);
        
        // Wait for toast to show, then navigate
        setTimeout(() => {
          navigate('/invoices');
        }, 2000);
      } else {
        const error = await response.json();
        console.error('Delete error:', error);
        toast.error(getErrorMessage(error, `Failed to delete ${isEstimate ? 'estimate' : 'invoice'}`));
      }
    } catch (error) {
      console.error('Error deleting invoice:', error);
      toast.error(`Error deleting ${isEstimate ? 'estimate' : 'invoice'}`);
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
        await fetchInvoice(); // Refresh invoice data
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
      partially_paid: { icon: DollarSign, color: 'bg-yellow-500', label: 'Partially Paid' },
      paid: { icon: CheckCircle, color: 'bg-green-500', label: 'Paid' },
      overpaid: { icon: DollarSign, color: 'bg-purple-500', label: 'Overpaid' },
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
      month: 'long',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Loading Invoice...</h1>
        </div>
        <div className="animate-pulse space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="text-center py-12">
        <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Invoice not found</h3>
        <p className="text-gray-500 mb-4">The invoice you're looking for doesn't exist.</p>
        <Button asChild>
          <Link to="/invoices">Back to Invoices</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="invoice-view-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="outline" size="sm" asChild>
            <Link to={isEstimate ? "/estimates" : "/invoices"}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{invoice.invoice_number}</h1>
            <p className="text-gray-500">Created on {formatDate(invoice.created_at)}</p>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          {getStatusBadge(invoice.status)}
          
          <Button variant="outline" asChild>
            <Link to={isEstimate ? `/estimates/edit/${invoice.id}` : `/invoices/edit/${invoice.id}`}>
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Link>
          </Button>
          
          {invoice.status !== 'paid' && (
            <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="record-payment-btn">
                  <CreditCard className="h-4 w-4 mr-2" />
                  Record Payment
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Record Payment</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-blue-900">Total Amount:</span>
                      <span className="font-medium text-blue-900">
                        {formatCurrency(invoice.total_amount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-blue-900">Amount Paid:</span>
                      <span className="font-medium text-blue-900">
                        {formatCurrency(invoice.amount_paid || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm pt-2 border-t border-blue-200">
                      <span className="text-blue-900 font-semibold">Remaining Balance:</span>
                      <span className="font-semibold text-blue-900">
                        {formatCurrency(invoice.remaining_balance || invoice.total_amount)}
                      </span>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="paymentAmount">Payment Amount</Label>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <Input
                        id="paymentAmount"
                        type="number"
                        step="0.01"
                        min="0"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="Enter payment amount"
                        className="pl-10"
                      />
                    </div>
                    <p className="text-xs text-gray-500">
                      You can enter any amount (partial or full payment). Overpayments will create credit.
                    </p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="paymentMethod">Payment Method</Label>
                    <select
                      id="paymentMethod"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md"
                    >
                      <option value="cash">Cash</option>
                      <option value="check">Check</option>
                      <option value="card">Credit/Debit Card</option>
                      <option value="transfer">Bank Transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="referenceNumber">Reference Number (Optional)</Label>
                    <Input
                      id="referenceNumber"
                      type="text"
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                      placeholder="Check number, transaction ID, etc."
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="paymentNotes">Notes (Optional)</Label>
                    <textarea
                      id="paymentNotes"
                      placeholder="Add any notes about this payment..."
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md min-h-[60px]"
                    />
                  </div>
                  
                  <div className="flex justify-end space-x-2">
                    <Button variant="outline" onClick={() => setIsPaymentDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={recordPayment} disabled={!paymentAmount || parseFloat(paymentAmount) <= 0}>
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Record Payment
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
          
          {/* Apply Credit Button - only show if client has available credit and invoice is not fully paid */}
          {clientCredits && clientCredits.available_credit > 0 && invoice.status !== 'paid' && (
            <Dialog open={isCreditDialogOpen} onOpenChange={setIsCreditDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="text-blue-600 hover:text-blue-700 border-blue-600">
                  <DollarSign className="h-4 w-4 mr-2" />
                  Apply Credit ({formatCurrency(clientCredits.available_credit)})
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Apply Client Credit</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-blue-900">Available Credit:</span>
                      <span className="font-medium text-blue-900">
                        {formatCurrency(clientCredits.available_credit)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-blue-900">Remaining Balance:</span>
                      <span className="font-medium text-blue-900">
                        {formatCurrency(invoice.remaining_balance || invoice.total_amount)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="creditAmount">Credit Amount to Apply</Label>
                    <Input
                      id="creditAmount"
                      type="number"
                      step="0.01"
                      min="0"
                      max={Math.min(clientCredits.available_credit, invoice.remaining_balance || invoice.total_amount)}
                      placeholder="0.00"
                      value={creditAmount}
                      onChange={(e) => setCreditAmount(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="creditNotes">Notes (Optional)</Label>
                    <textarea
                      id="creditNotes"
                      placeholder="Add notes for this credit application..."
                      value={creditNotes}
                      onChange={(e) => setCreditNotes(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-md mt-1 min-h-[60px]"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreditDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    onClick={applyCredit}
                    disabled={!creditAmount || parseFloat(creditAmount) <= 0}
                  >
                    Apply Credit
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
          
          {/* Clear Payment Button - only show if there's a payment */}
          {(invoice.amount_paid > 0) && (
            <Button 
              variant="outline" 
              onClick={clearPayment}
              className="text-orange-600 hover:text-orange-700 border-orange-600"
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Clear Payment
            </Button>
          )}
          
          {/* Generate Document Button */}
          <Button 
            variant="default" 
            onClick={generateDocument}
            disabled={generating}
          >
            <FileText className="h-4 w-4 mr-2" />
            {generating ? 'Generating...' : `Generate & Download ${isEstimate ? 'Estimate' : 'Invoice'}`}
          </Button>
          
          {/* Delete Button */}
          <Button 
            variant="destructive" 
            onClick={deleteInvoice}
          >
            <AlertTriangle className="h-4 w-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Invoice Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Client Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <User className="h-5 w-5" />
              <span>Client Information</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="font-medium">{invoice.client_name}</div>
              <div className="text-sm text-gray-500">{invoice.client_email}</div>
            </div>
            {invoice.client_address && (
              <div>
                <div className="text-sm font-medium text-gray-700">Address:</div>
                <div className="text-sm text-gray-600">{invoice.client_address}</div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Invoice Dates */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Calendar className="h-5 w-5" />
              <span>Important Dates</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-sm font-medium text-gray-700">Issue Date:</div>
              <div className="text-sm text-gray-900">{formatDate(invoice.issue_date)}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Due Date:</div>
              <div className="text-sm text-gray-900">{formatDate(invoice.due_date)}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Last Updated:</div>
              <div className="text-sm text-gray-900">{formatDate(invoice.updated_at)}</div>
            </div>
          </CardContent>
        </Card>

        {/* Payment Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <DollarSign className="h-5 w-5" />
              <span>Payment Summary</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-gray-700">Subtotal:</span>
              <span className="text-sm font-medium">{formatCurrency(invoice.subtotal)}</span>
            </div>
            
            {invoice.tax_breakdown ? (
              <>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-700 flex items-center">
                    GST ({invoice.tax_breakdown.gst_rate}%):
                    {invoice.tax_breakdown.gst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span className={`text-sm font-medium ${invoice.tax_breakdown.gst_exempt ? 'text-orange-600' : ''}`}>
                    {formatCurrency(invoice.tax_breakdown.gst_amount || 0)}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-sm text-gray-700 flex items-center">
                    PST ({invoice.tax_breakdown.pst_rate}%):
                    {invoice.tax_breakdown.pst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span className={`text-sm font-medium ${invoice.tax_breakdown.pst_exempt ? 'text-orange-600' : ''}`}>
                    {formatCurrency(invoice.tax_breakdown.pst_amount || 0)}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-gray-700">Total Tax:</span>
                  <span className="text-sm font-medium">{formatCurrency(invoice.tax_breakdown.total_tax_amount || 0)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span className="text-sm text-gray-700">Tax:</span>
                <span className="text-sm font-medium">{formatCurrency(invoice.tax_amount || 0)}</span>
              </div>
            )}
            
            <Separator />
            <div className="flex justify-between">
              <span className="font-medium">Total:</span>
              <span className="font-bold text-lg">{formatCurrency(invoice.total_amount)}</span>
            </div>
            
            {/* Payment Information - Enhanced with transactions and credits */}
            {(invoice.amount_paid > 0 || invoice.credit_applied > 0 || invoice.status === 'partially_paid' || invoice.status === 'paid' || invoice.status === 'overpaid') && (
              <>
                <Separator />
                <div className="bg-green-50 p-3 rounded-lg space-y-2">
                  {invoice.amount_paid > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-green-900">Amount Paid:</span>
                      <span className="font-medium text-green-900">
                        {formatCurrency(invoice.amount_paid || 0)}
                      </span>
                    </div>
                  )}
                  
                  {invoice.credit_applied > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-blue-900">Credit Applied:</span>
                      <span className="font-medium text-blue-900">
                        {formatCurrency(invoice.credit_applied || 0)}
                      </span>
                    </div>
                  )}
                  
                  <div className="flex justify-between text-sm font-semibold">
                    <span className="text-green-900">Remaining Balance:</span>
                    <span className="text-green-900">
                      {formatCurrency(invoice.remaining_balance || 0)}
                    </span>
                  </div>
                </div>
              </>
            )}
            
            {/* Client Credit Balance */}
            {clientCredits && clientCredits.available_credit > 0 && (
              <>
                <Separator />
                <div className="bg-blue-50 p-3 rounded-lg">
                  <div className="flex justify-between text-sm">
                    <span className="text-blue-900">Available Client Credit:</span>
                    <span className="font-medium text-blue-900">
                      {formatCurrency(clientCredits.available_credit)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Invoice Items */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Package className="h-5 w-5" />
            <span>Items ({invoice.items.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product/Service</TableHead>
                <TableHead className="text-center">Quantity</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.items.map((item, index) => (
                <TableRow key={index}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{item.product_name}</div>
                      {item.description && (
                        <div className="text-sm text-gray-500">{item.description}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">{item.quantity}</TableCell>
                  <TableCell className="text-right">{formatCurrency(item.unit_price)}</TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(item.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payment History */}
      {paymentTransactions && paymentTransactions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <CreditCard className="h-5 w-5" />
              <span>Payment History</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {paymentTransactions.map((transaction, index) => (
                <div key={transaction.id || index} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <div>
                    <div className="font-medium">
                      {transaction.transaction_type === 'payment' && '💳 Payment'}
                      {transaction.transaction_type === 'credit' && '💰 Credit Created'}
                      {transaction.transaction_type === 'credit_applied' && '🎯 Credit Applied'}
                      {transaction.transaction_type === 'refund' && '↩️ Refund'}
                    </div>
                    <div className="text-sm text-gray-600">
                      {new Date(transaction.transaction_date).toLocaleDateString()} • {transaction.payment_method || 'cash'}
                    </div>
                    {transaction.notes && (
                      <div className="text-sm text-gray-500">{transaction.notes}</div>
                    )}
                    {transaction.reference_number && (
                      <div className="text-xs text-gray-400">Ref: {transaction.reference_number}</div>
                    )}
                  </div>
                  <div className={`font-bold ${
                    transaction.transaction_type === 'payment' ? 'text-green-600' : 
                    transaction.transaction_type === 'credit_applied' ? 'text-blue-600' :
                    transaction.transaction_type === 'refund' ? 'text-red-600' : 'text-orange-600'
                  }`}>
                    {transaction.transaction_type === 'refund' ? '-' : '+'}
                    {formatCurrency(transaction.amount)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Notes */}
      {invoice.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-gray-700 whitespace-pre-wrap">{invoice.notes}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Status Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {invoice.status === 'draft' && (
              <Button onClick={() => updateStatus('sent')} variant="outline">
                <FileText className="h-4 w-4 mr-2" />
                Mark as Sent
              </Button>
            )}
            {(invoice.status === 'sent' || invoice.status === 'draft') && (
              <Button onClick={() => updateStatus('overdue')} variant="outline">
                <AlertTriangle className="h-4 w-4 mr-2" />
                Mark as Overdue
              </Button>
            )}
            {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
              <Button onClick={() => updateStatus('cancelled')} variant="outline">
                <AlertTriangle className="h-4 w-4 mr-2" />
                Cancel Invoice
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      
      {/* Fallback Download Button - Blue Button */}
      {downloadUrl && (
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex items-center justify-between bg-blue-50 p-4 rounded-lg border border-blue-200">
              <div className="flex items-center space-x-3">
                <Download className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="font-medium text-blue-900">Download Ready</p>
                  <p className="text-sm text-blue-700">Your document has been generated and is ready to download.</p>
                </div>
              </div>
              <Button
                onClick={async () => {
                  try {
                    toast.info('Starting download...');
                    const response = await fetch(downloadUrl.url);
                    if (response.ok) {
                      const blob = await response.blob();
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.style.display = 'none';
                      a.href = url;
                      a.download = downloadUrl.filename;
                      document.body.appendChild(a);
                      a.click();
                      window.URL.revokeObjectURL(url);
                      document.body.removeChild(a);
                      toast.success('Download complete!');
                      setTimeout(() => setDownloadUrl(null), 2000);
                    } else {
                      toast.error('Download failed');
                    }
                  } catch (error) {
                    console.error('Download error:', error);
                    toast.error('Download failed');
                  }
                }}
                className="bg-blue-600 hover:bg-blue-700"
              >
                <Download className="h-4 w-4 mr-2" />
                Download {isEstimate ? 'Estimate' : 'Invoice'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Generated Documents History */}
      {generatedDocs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <File className="h-5 w-5" />
              <span>Generated Documents</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {generatedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <FileText className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium text-sm">{doc.filename}</p>
                      <p className="text-xs text-gray-500">
                        Generated on {new Date(doc.generated_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        const response = await fetch(`${API}/documents/${doc.id}/download`);
                        if (response.ok) {
                          const blob = await response.blob();
                          const url = URL.createObjectURL(blob);
                          
                          // Use window.open for better browser compatibility  
                          window.open(url, '_blank');
                          
                          // Cleanup blob URL after delay
                          setTimeout(() => {
                            URL.revokeObjectURL(url);
                          }, 1000);
                          
                          toast.success('Document downloaded');
                        } else {
                          toast.error('Failed to download document');
                        }
                      } catch (error) {
                        toast.error('Error downloading document');
                      }
                    }}
                  >
                    <Download className="h-4 w-4 mr-1" />
                    Download
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default InvoiceViewPage;