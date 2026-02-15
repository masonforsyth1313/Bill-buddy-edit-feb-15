import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Eye, Edit, Trash2, FileText, Search, Filter, Download, CreditCard, DollarSign, CheckCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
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

const InvoicesPage = () => {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('action_required'); // Default to invoices needing attention
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null); // {id, number}
  const [paymentDialog, setPaymentDialog] = useState(null); // {id, invoice}
  const [paymentAmount, setPaymentAmount] = useState('');

  useEffect(() => {
    fetchInvoices();
  }, [statusFilter, startDate, endDate]);

  const handleDownloadIncomeTemplate = () => {
    // Direct navigation approach
    window.location.href = `${API}/templates/income`;
  };

  const handleDownloadActiveInvoices = async () => {
    try {
      const url = `${API}/invoices/export-active`;
      
      // Fetch the file as a blob
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('Download failed');
      }
      
      const blob = await response.blob();
      
      // Create download link
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `active_invoices_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      
      toast.success('Active invoices exported - ready to import into new app!');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download active invoices');
    }
  };

  const handleDownloadIncome = async () => {
    try {
      // Build URL with filters
      const params = new URLSearchParams();
      
      // Add date filters if set
      if (startDate) {
        params.append('start_date', startDate);
      }
      if (endDate) {
        params.append('end_date', endDate);
      }
      
      // Income report should ALWAYS download only 'paid' invoices (revenue report)
      params.append('status', 'paid');
      
      const url = `${API}/invoices/export-income?${params.toString()}`;
      
      // Fetch the file as a blob
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('Download failed');
      }
      
      const blob = await response.blob();
      
      // Create download link
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `income_report_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      
      // Show success message
      const dateInfo = startDate && endDate 
        ? ` from ${startDate} to ${endDate}`
        : startDate 
          ? ` from ${startDate}`
          : endDate 
            ? ` until ${endDate}`
            : '';
      toast.success(`Income report${dateInfo} downloaded successfully`);
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download income report');
    }
  };

  const fetchInvoices = async () => {
    try {
      // Build query parameters
      const params = new URLSearchParams();
      
      // Handle special "action_required" filter - get all and filter client-side
      if (statusFilter === 'action_required') {
        // Don't add status filter - we'll fetch all and filter out paid/sent
      } else if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      
      if (startDate) {
        params.append('start_date', startDate);
      }
      if (endDate) {
        params.append('end_date', endDate);
      }
      // Always use paid_date when filtering by date
      if (startDate || endDate) {
        params.append('date_type', 'paid_date');
      }

      const url = `${API}/invoices${params.toString() ? `?${params.toString()}` : ''}`;
      const response = await fetch(url, {
        cache: 'no-cache',
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        
        // Filter out paid and sent invoices when "action_required" is selected
        if (statusFilter === 'action_required') {
          const filteredData = data.filter(invoice => 
            invoice.status !== 'paid' && invoice.status !== 'sent'
          );
          setInvoices(filteredData);
        } else {
          setInvoices(data);
        }
      } else {
        toast.error('Failed to fetch invoices');
      }
    } catch (error) {
      console.error('Error fetching invoices:', error);
      toast.error('Error loading invoices');
    } finally {
      setLoading(false);
    }
  };

  const updateInvoiceStatus = async (invoiceId, newStatus) => {
    try {
      const response = await fetch(`${API}/invoices/${invoiceId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.ok) {
        toast.success('Invoice status updated successfully');
        fetchInvoices();
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to update invoice status'));
      }
    } catch (error) {
      console.error('Error updating invoice status:', error);
      toast.error('Error updating invoice status');
    }
  };

  const handleDelete = async (invoiceId) => {
    const invoiceToDelete = invoices.find(inv => inv.id === invoiceId);
    const invoiceNumber = invoiceToDelete?.invoice_number || 'Unknown';
    
    // Show custom confirmation modal
    setDeleteConfirmation({ id: invoiceId, number: invoiceNumber });
  };
  
  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    
    const { id: invoiceId, number: invoiceNumber } = deleteConfirmation;
    setDeleteConfirmation(null); // Close modal
    setDeletingId(invoiceId);
    toast.info(`Deleting ${invoiceNumber}...`);

    try {
      const response = await fetch(`${API}/invoices/${invoiceId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success(`✅ ${invoiceNumber} deleted successfully`);
        fetchInvoices();
      } else {
        toast.error('Failed to delete invoice');
      }
    } catch (error) {
      console.error('Error deleting invoice:', error);
      toast.error('Error deleting invoice');
    } finally {
      setDeletingId(null);
    }
  };
  
  const cancelDelete = () => {
    setDeleteConfirmation(null);
    toast.info('Delete cancelled');
  };

  const openPaymentDialog = (invoice) => {
    setPaymentDialog(invoice);
    setPaymentAmount((invoice.remaining_balance || invoice.total_amount).toString());
  };

  const recordPayment = async () => {
    if (!paymentDialog) return;
    
    const amount = parseFloat(paymentAmount);
    
    if (isNaN(amount) || amount < 0) {
      toast.error('Please enter a valid payment amount');
      return;
    }

    try {
      const response = await fetch(`${API}/invoices/${paymentDialog.id}/payment`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(result.message || 'Payment recorded successfully!');
        setPaymentDialog(null);
        fetchInvoices(); // Refresh invoice list
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to record payment'));
      }
    } catch (error) {
      console.error('Error recording payment:', error);
      toast.error('Error recording payment');
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      draft: { color: 'bg-gray-500', label: 'Draft' },
      sent: { color: 'bg-blue-500', label: 'Sent' },
      partially_paid: { color: 'bg-yellow-500', label: 'Partially Paid' },
      paid: { color: 'bg-green-500', label: 'Paid' },
      overdue: { color: 'bg-red-500', label: 'Overdue' },
      cancelled: { color: 'bg-orange-500', label: 'Cancelled' },
    };

    const config = statusConfig[status] || statusConfig.draft;
    return (
      <Badge className={`${config.color} text-white`}>
        {config.label}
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
    return new Date(dateString).toLocaleDateString();
  };

  const filteredInvoices = invoices.filter((invoice) => {
    const matchesSearch = invoice.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         invoice.invoice_number.toLowerCase().includes(searchTerm.toLowerCase());
    // Status filtering is already handled in fetchInvoices, so just filter by search
    return matchesSearch;
  });

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Invoices</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="invoices-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Invoices</h1>
        <div className="flex space-x-2">
          <Button 
            variant="outline" 
            onClick={handleDownloadActiveInvoices}
            className="bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100"
          >
            <Download className="h-4 w-4 mr-2" />
            Export Active Invoices
          </Button>
          <Button 
            variant="outline" 
            onClick={handleDownloadIncome}
          >
            <Download className="h-4 w-4 mr-2" />
            Download Income Report
          </Button>
          <Button 
            variant="outline" 
            onClick={handleDownloadIncomeTemplate}
            size="sm"
          >
            <FileText className="h-4 w-4 mr-2" />
            Blank Template
          </Button>
          <Button asChild data-testid="create-invoice-btn">
            <Link to="/invoices/create">
              <Plus className="h-4 w-4 mr-2" />
              Create Invoice
            </Link>
          </Button>
        </div>
      </div>
      
      <p className="text-sm text-gray-600">
        💡 Not downloading? Use this <a 
          href={`${API}/invoices/export-income?status=paid${startDate ? `&start_date=${startDate}` : ''}${endDate ? `&end_date=${endDate}` : ''}`}
          download="income_report.xlsx"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 hover:underline font-medium"
        >direct link</a> or press Ctrl+J to check downloads
      </p>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search by client name or invoice number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  data-testid="search-invoices-input"
                  className="pl-10"
                />
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Date Range Filters - Always filters by Paid Date */}
              <div className="flex items-center space-x-2">
                <label className="text-sm font-medium text-gray-700 whitespace-nowrap">From:</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  data-testid="start-date-filter"
                  className="w-[150px]"
                />
              </div>
              
              <div className="flex items-center space-x-2">
                <label className="text-sm font-medium text-gray-700 whitespace-nowrap">To:</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  data-testid="end-date-filter"
                  className="w-[150px]"
                />
              </div>
              
              {/* Status Filter */}
              <div className="flex items-center space-x-2">
                <Filter className="h-4 w-4 text-gray-400" />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[180px]" data-testid="status-filter-select">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="action_required">Action Required (Default)</SelectItem>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="sent">Sent</SelectItem>
                    <SelectItem value="partially_paid">Partially Paid</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {/* Clear Filters Button */}
              {(startDate || endDate || statusFilter !== 'action_required') && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    setStatusFilter('action_required');
                  }}
                  className="whitespace-nowrap"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All Invoices ({filteredInvoices.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredInvoices.length === 0 ? (
            <div className="text-center py-8" data-testid="no-invoices-message">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                {invoices.length === 0 ? 'No invoices yet' : 'No invoices match your filters'}
              </h3>
              <p className="text-gray-500 mb-4">
                {invoices.length === 0 
                  ? 'Get started by creating your first invoice.' 
                  : 'Try adjusting your search or filter criteria.'}
              </p>
              {invoices.length === 0 && (
                <Button asChild>
                  <Link to="/invoices/create">
                    <Plus className="h-4 w-4 mr-2" />
                    Create Invoice
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <Table data-testid="invoices-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[150px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.map((invoice) => (
                  <TableRow key={invoice.id} data-testid={`invoice-row-${invoice.id}`}>
                    <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                    <TableCell>{invoice.client_name}</TableCell>
                    <TableCell>{formatDate(invoice.issue_date)}</TableCell>
                    <TableCell>{formatDate(invoice.due_date)}</TableCell>
                    <TableCell>{formatCurrency(invoice.total_amount)}</TableCell>
                    <TableCell>
                      <Select 
                        value={invoice.status} 
                        onValueChange={(value) => updateInvoiceStatus(invoice.id, value)}
                      >
                        <SelectTrigger className="w-[120px]">
                          <SelectValue>
                            {getStatusBadge(invoice.status)}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="sent">Sent</SelectItem>
                          <SelectItem value="partially_paid">Partially Paid</SelectItem>
                          <SelectItem value="paid">Paid</SelectItem>
                          <SelectItem value="overdue">Overdue</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-1">
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid={`view-invoice-${invoice.id}`}
                          asChild
                        >
                          <Link to={`/invoices/${invoice.id}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openPaymentDialog(invoice)}
                          data-testid={`payment-invoice-${invoice.id}`}
                          className="text-green-600 hover:text-green-700"
                          title="Record Payment"
                        >
                          <CreditCard className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDelete(invoice.id)}
                          data-testid={`delete-invoice-${invoice.id}`}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Modal */}
      {deleteConfirmation && (
        <Dialog open={true} onOpenChange={() => setDeleteConfirmation(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Invoice</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete <strong>"{deleteConfirmation.number}"</strong>?
                This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={cancelDelete}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={confirmDelete}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Payment Dialog */}
      {paymentDialog && (
        <Dialog open={true} onOpenChange={() => setPaymentDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Record Payment - {paymentDialog.invoice_number}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="bg-blue-50 p-4 rounded-lg space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-blue-900">Total Amount:</span>
                  <span className="font-medium text-blue-900">
                    {formatCurrency(paymentDialog.total_amount)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-blue-900">Amount Paid:</span>
                  <span className="font-medium text-blue-900">
                    {formatCurrency(paymentDialog.amount_paid || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-sm pt-2 border-t border-blue-200">
                  <span className="text-blue-900 font-semibold">Remaining Balance:</span>
                  <span className="font-semibold text-blue-900">
                    {formatCurrency(paymentDialog.remaining_balance || paymentDialog.total_amount)}
                  </span>
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-medium">Payment Amount</label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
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
                  You can enter any amount (partial or full payment)
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPaymentDialog(null)}>
                Cancel
              </Button>
              <Button onClick={recordPayment}>
                <CheckCircle className="h-4 w-4 mr-2" />
                Record Payment
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default InvoicesPage;