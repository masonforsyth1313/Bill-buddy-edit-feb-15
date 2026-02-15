import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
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
  Download,
  File,
  Trash2
} from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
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

const EstimateViewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [generatedDocs, setGeneratedDocs] = useState([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  useEffect(() => {
    fetchEstimate();
    fetchDocuments();
  }, [id]);

  const fetchEstimate = async () => {
    try {
      const timestamp = new Date().getTime();
      const response = await fetch(`${API}/estimates/${id}?t=${timestamp}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      if (response.ok) {
        const data = await response.json();
        setEstimate(data);
      } else {
        toast.error('Failed to fetch estimate');
        navigate('/estimates');
      }
    } catch (error) {
      console.error('Error fetching estimate:', error);
      toast.error('Error loading estimate');
      navigate('/estimates');
    } finally {
      setLoading(false);
    }
  };

  const fetchDocuments = async () => {
    try {
      // Fetch documents using the estimate_id (stored in invoice_id field for compatibility)
      const response = await fetch(`${API}/estimates/${id}/documents`);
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
      console.log('Generating document for estimate:', id);
      const response = await fetch(`${API}/estimates/${id}/generate`, {
        method: 'POST',
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Document generation response:', result);
        
        // Build download URL
        const fullDownloadUrl = `${API}${result.download_url}`;
        console.log('Download URL:', fullDownloadUrl);
        
        toast.info('Preparing download...');
        
        // Fetch the file as blob and trigger download
        const downloadResponse = await fetch(fullDownloadUrl);
        const blob = await downloadResponse.blob();
        
        // Create blob URL and download link
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = result.filename;
        link.style.display = 'none';
        
        // Append to body, click, then remove
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Revoke blob URL after a delay
        setTimeout(() => {
          window.URL.revokeObjectURL(blobUrl);
        }, 1000);
        
        toast.success(`Downloaded: ${result.filename}`);
        
        // Also set the download URL for manual retry if needed
        setDownloadUrl({
          url: fullDownloadUrl,
          filename: result.filename
        });
        
        // Refresh documents list
        fetchDocuments();
        
      } else {
        const error = await response.text();
        console.error('Generation error:', error);
        toast.error('Failed to generate estimate');
      }
    } catch (error) {
      console.error('Error generating document:', error);
      toast.error('Error generating estimate');
    } finally {
      setGenerating(false);
    }
  };

  const deleteEstimate = async () => {
    try {
      console.log('Deleting estimate:', id);
      const response = await fetch(`${API}/estimates/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('Estimate deleted successfully!');
        setTimeout(() => {
          navigate('/estimates');
        }, 1500);
      } else {
        const error = await response.json();
        toast.error(getErrorMessage(error, 'Failed to delete estimate'));
      }
    } catch (error) {
      console.error('Error deleting estimate:', error);
      toast.error('Error deleting estimate');
    }
  };

  const updateStatus = async (status) => {
    try {
      const response = await fetch(`${API}/estimates/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(status),
      });

      if (response.ok) {
        toast.success('Estimate status updated successfully');
        await fetchEstimate();
      } else {
        toast.error('Failed to update estimate status');
      }
    } catch (error) {
      console.error('Error updating estimate status:', error);
      toast.error('Error updating estimate status');
    }
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      draft: { icon: Clock, color: 'bg-gray-500', label: 'Draft' },
      sent: { icon: FileText, color: 'bg-blue-500', label: 'Sent' },
      accepted: { icon: CheckCircle, color: 'bg-green-500', label: 'Accepted' },
      declined: { icon: AlertTriangle, color: 'bg-red-500', label: 'Declined' },
      expired: { icon: AlertTriangle, color: 'bg-orange-500', label: 'Expired' },
      converted: { icon: CheckCircle, color: 'bg-purple-500', label: 'Converted' },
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
    if (!dateString || dateString === 'Invalid Date') return 'Not set';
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
          <h1 className="text-3xl font-bold text-gray-900">Loading Estimate...</h1>
        </div>
        <div className="animate-pulse space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  if (!estimate) {
    return (
      <div className="text-center py-12">
        <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Estimate not found</h3>
        <p className="text-gray-500 mb-4">The estimate you're looking for doesn't exist.</p>
        <Button asChild>
          <Link to="/estimates">Back to Estimates</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="estimate-view-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button variant="outline" size="sm" asChild>
            <Link to="/estimates">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{estimate.estimate_number}</h1>
            <p className="text-gray-500">Created on {formatDate(estimate.created_at)}</p>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          {getStatusBadge(estimate.status)}
          
          <Button variant="outline" asChild>
            <Link to={`/estimates/edit/${estimate.id}`}>
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Link>
          </Button>
          
          {/* Generate Document Button */}
          <Button 
            variant="default" 
            onClick={generateDocument}
            disabled={generating}
            data-testid="generate-estimate-btn"
          >
            <FileText className="h-4 w-4 mr-2" />
            {generating ? 'Generating...' : 'Generate & Download Estimate'}
          </Button>
          
          {/* Delete Button with Confirmation */}
          <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" data-testid="delete-estimate-btn">
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            </DialogTrigger>
            <DialogContent aria-describedby="delete-estimate-description">
              <DialogHeader>
                <DialogTitle>Delete Estimate</DialogTitle>
              </DialogHeader>
              <p id="delete-estimate-description" className="text-gray-600">
                Are you sure you want to delete estimate <strong>{estimate.estimate_number}</strong>? This action cannot be undone.
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={deleteEstimate}>
                  Delete Estimate
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Download Ready Section */}
      {downloadUrl && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Download className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="font-medium text-blue-900">Download Ready</p>
                  <p className="text-sm text-blue-700">Your estimate has been generated and is ready to download.</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  data-testid="download-ready-btn"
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
                  Download Estimate
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Estimate Details */}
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
              <div className="font-medium">{estimate.client_name}</div>
              <div className="text-sm text-gray-500">{estimate.client_email}</div>
            </div>
            {estimate.client_address && (
              <div>
                <div className="text-sm font-medium text-gray-700">Address:</div>
                <div className="text-sm text-gray-600">{estimate.client_address}</div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Important Dates */}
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
              <div className="text-sm text-gray-900">{formatDate(estimate.issue_date)}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Expiry Date:</div>
              <div className="text-sm text-gray-900">{formatDate(estimate.expiry_date)}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Last Updated:</div>
              <div className="text-sm text-gray-900">{formatDate(estimate.updated_at)}</div>
            </div>
          </CardContent>
        </Card>

        {/* Estimate Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <DollarSign className="h-5 w-5" />
              <span>Estimate Summary</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-gray-700">Subtotal:</span>
              <span className="text-sm font-medium">{formatCurrency(estimate.subtotal)}</span>
            </div>
            
            {estimate.tax_breakdown ? (
              <>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-700 flex items-center">
                    GST ({estimate.tax_breakdown.gst_rate}%):
                    {estimate.tax_breakdown.gst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span className={`text-sm font-medium ${estimate.tax_breakdown.gst_exempt ? 'text-orange-600' : ''}`}>
                    {formatCurrency(estimate.tax_breakdown.gst_amount || 0)}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-sm text-gray-700 flex items-center">
                    PST ({estimate.tax_breakdown.pst_rate}%):
                    {estimate.tax_breakdown.pst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span className={`text-sm font-medium ${estimate.tax_breakdown.pst_exempt ? 'text-orange-600' : ''}`}>
                    {formatCurrency(estimate.tax_breakdown.pst_amount || 0)}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-gray-700">Total Tax:</span>
                  <span className="text-sm font-medium">{formatCurrency(estimate.tax_breakdown.total_tax_amount || 0)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span className="text-sm text-gray-700">Tax:</span>
                <span className="text-sm font-medium">{formatCurrency(estimate.tax_amount || 0)}</span>
              </div>
            )}
            
            <Separator />
            <div className="flex justify-between">
              <span className="font-medium">Total:</span>
              <span className="font-bold text-lg">{formatCurrency(estimate.total_amount)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Estimate Items */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Package className="h-5 w-5" />
            <span>Items ({estimate.items?.length || 0})</span>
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
              {estimate.items?.map((item, index) => (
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

      {/* Notes / Work Provided */}
      {estimate.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes / Work Provided</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-gray-700 whitespace-pre-wrap">{estimate.notes}</p>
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
            {estimate.status === 'draft' && (
              <Button onClick={() => updateStatus('sent')} variant="outline">
                <FileText className="h-4 w-4 mr-2" />
                Mark as Sent
              </Button>
            )}
            {estimate.status === 'sent' && (
              <>
                <Button onClick={() => updateStatus('accepted')} variant="outline" className="text-green-600 border-green-600">
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Mark as Accepted
                </Button>
                <Button onClick={() => updateStatus('declined')} variant="outline" className="text-red-600 border-red-600">
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Mark as Declined
                </Button>
              </>
            )}
            {(estimate.status === 'sent' || estimate.status === 'draft') && (
              <Button onClick={() => updateStatus('expired')} variant="outline" className="text-orange-600 border-orange-600">
                <AlertTriangle className="h-4 w-4 mr-2" />
                Mark as Expired
              </Button>
            )}
            {estimate.status !== 'converted' && estimate.status !== 'declined' && (
              <Button onClick={() => updateStatus('cancelled')} variant="outline">
                <AlertTriangle className="h-4 w-4 mr-2" />
                Cancel Estimate
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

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
                          window.open(url, '_blank');
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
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

export default EstimateViewPage;
