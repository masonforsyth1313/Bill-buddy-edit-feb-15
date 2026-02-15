import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Plus, Search, Filter, MoreHorizontal, Eye, Edit, Trash2, FileText, CheckCircle, XCircle, Clock, ArrowRight, Calendar } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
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

const EstimatesPage = () => {
  const navigate = useNavigate();
  const [estimates, setEstimates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null); // {id, number}

  const fetchEstimates = async () => {
    try {
      // Build query parameters
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      if (startDate) {
        params.append('start_date', startDate);
      }
      if (endDate) {
        params.append('end_date', endDate);
      }

      const url = `${API}/estimates${params.toString() ? `?${params.toString()}` : ''}`;
      const response = await fetch(url);
      
      if (response.ok) {
        const data = await response.json();
        setEstimates(data);
      } else {
        toast.error('Failed to fetch estimates');
      }
    } catch (error) {
      console.error('Error fetching estimates:', error);
      toast.error('Error loading estimates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEstimates();
  }, [statusFilter, startDate, endDate]);

  const updateEstimateStatus = async (estimateId, newStatus) => {
    try {
      const response = await fetch(`${API}/estimates/${estimateId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.ok) {
        toast.success('Estimate status updated successfully');
        fetchEstimates();
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to update estimate status'));
      }
    } catch (error) {
      console.error('Error updating estimate status:', error);
      toast.error('Error updating estimate status');
    }
  };

  const convertToInvoice = async (estimateId) => {
    try {
      const response = await fetch(`${API}/estimates/${estimateId}/convert-to-invoice`, {
        method: 'POST',
      });

      if (response.ok) {
        const invoice = await response.json();
        toast.success(`Estimate converted to invoice ${invoice.invoice_number}`);
        fetchEstimates();
        navigate(`/invoices/${invoice.id}`);
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to convert estimate to invoice'));
      }
    } catch (error) {
      console.error('Error converting estimate:', error);
      toast.error('Error converting estimate to invoice');
    }
  };

  const deleteEstimate = async (estimateId) => {
    const estimateToDelete = estimates.find(est => est.id === estimateId);
    const estimateNumber = estimateToDelete?.estimate_number || 'Unknown';
    
    // Show custom confirmation modal
    setDeleteConfirmation({ id: estimateId, number: estimateNumber });
  };
  
  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    
    const { id: estimateId, number: estimateNumber } = deleteConfirmation;
    setDeleteConfirmation(null); // Close modal
    setDeletingId(estimateId);
    toast.info(`Deleting ${estimateNumber}...`);

    try {
      const response = await fetch(`${API}/estimates/${estimateId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success(`✅ ${estimateNumber} deleted successfully`);
        fetchEstimates();
      } else {
        toast.error('Failed to delete estimate');
      }
    } catch (error) {
      console.error('Error deleting estimate:', error);
      toast.error('Error deleting estimate');
    } finally {
      setDeletingId(null);
    }
  };
  
  const cancelDelete = () => {
    setDeleteConfirmation(null);
    toast.info('Delete cancelled');
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency: 'CAD'
    }).format(amount);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-CA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getStatusConfig = (status) => {
    const configs = {
      draft: { label: 'Draft', color: 'bg-gray-500' },
      sent: { label: 'Sent', color: 'bg-blue-500' },
      accepted: { label: 'Accepted', color: 'bg-green-500' },
      declined: { label: 'Declined', color: 'bg-red-500' },
      expired: { label: 'Expired', color: 'bg-orange-500' },
      converted: { label: 'Converted', color: 'bg-purple-500' }
    };
    return configs[status] || { label: status, color: 'bg-gray-500' };
  };

  const renderStatusBadge = (status) => {
    const config = getStatusConfig(status);
    return (
      <Badge className={`${config.color} text-white`}>
        {config.label}
      </Badge>
    );
  };

  // Filter estimates based on search term
  const filteredEstimates = estimates.filter(estimate =>
    estimate.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    estimate.estimate_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
    estimate.client_email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Estimates</h1>
        </div>
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-gray-200 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Estimates</h1>
          <p className="text-gray-600">Manage your project estimates and quotes</p>
        </div>
        <Button asChild>
          <Link to="/estimates/create">
            <Plus className="h-4 w-4 mr-2" />
            Create Estimate
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search by client name or estimate number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  data-testid="search-estimates-input"
                  className="pl-10"
                />
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Date Range Filters */}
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
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="sent">Sent</SelectItem>
                    <SelectItem value="accepted">Accepted</SelectItem>
                    <SelectItem value="declined">Declined</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="converted">Converted</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {/* Clear Filters Button */}
              {(startDate || endDate || statusFilter !== 'all') && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    setStatusFilter('all');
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

      {/* Estimates Table */}
      <Card>
        <CardHeader>
          <CardTitle>
            Estimates ({filteredEstimates.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredEstimates.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No estimates found</h3>
              <p className="text-gray-500 mb-4">
                {searchTerm || statusFilter !== 'all' ? 
                  'No estimates match your search criteria.' : 
                  'Get started by creating your first estimate.'
                }
              </p>
              <Button asChild>
                <Link to="/estimates/create">
                  <Plus className="h-4 w-4 mr-2" />
                  Create Estimate
                </Link>
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Estimate #</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Issue Date</TableHead>
                  <TableHead>Expiry Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEstimates.map((estimate) => (
                  <TableRow key={estimate.id}>
                    <TableCell className="font-medium">
                      <Link 
                        to={`/estimates/${estimate.id}`}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        {estimate.estimate_number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{estimate.client_name}</div>
                        <div className="text-sm text-gray-500">{estimate.client_email}</div>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(estimate.issue_date)}</TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <span>{formatDate(estimate.expiry_date)}</span>
                        {new Date(estimate.expiry_date) < new Date() && estimate.status !== 'converted' && (
                          <Clock className="h-4 w-4 text-orange-500" title="Expired" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {formatCurrency(estimate.total_amount)}
                    </TableCell>
                    <TableCell>
                      {renderStatusBadge(estimate.status)}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild>
                            <Link to={`/estimates/${estimate.id}`}>
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link to={`/estimates/edit/${estimate.id}`}>
                              <Edit className="h-4 w-4 mr-2" />
                              Edit
                            </Link>
                          </DropdownMenuItem>
                          
                          {/* Status change options */}
                          {estimate.status === 'draft' && (
                            <DropdownMenuItem onClick={() => updateEstimateStatus(estimate.id, 'sent')}>
                              <ArrowRight className="h-4 w-4 mr-2" />
                              Mark as Sent
                            </DropdownMenuItem>
                          )}
                          {estimate.status === 'sent' && (
                            <>
                              <DropdownMenuItem onClick={() => updateEstimateStatus(estimate.id, 'accepted')}>
                                <CheckCircle className="h-4 w-4 mr-2" />
                                Mark as Accepted
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => updateEstimateStatus(estimate.id, 'declined')}>
                                <XCircle className="h-4 w-4 mr-2" />
                                Mark as Declined
                              </DropdownMenuItem>
                            </>
                          )}
                          
                          {/* Convert to Invoice */}
                          {(estimate.status === 'accepted' || estimate.status === 'sent') && !estimate.converted_invoice_id && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem 
                                onClick={() => convertToInvoice(estimate.id)}
                                className="text-green-600"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Convert to Invoice
                              </DropdownMenuItem>
                            </>
                          )}
                          
                          <DropdownMenuSeparator />
                          <DropdownMenuItem 
                            onClick={() => deleteEstimate(estimate.id)}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteConfirmation} onOpenChange={(open) => !open && cancelDelete()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Estimate</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete estimate <strong>{deleteConfirmation?.number}</strong>? This action cannot be undone.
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
    </div>
  );
};

export default EstimatesPage;