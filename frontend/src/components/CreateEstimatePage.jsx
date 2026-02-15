import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Plus, Trash2, Settings, Package, Users, Calendar, DollarSign, Minus, FileText } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import ProductAutocomplete from '@/components/ui/ProductAutocomplete';
import ClientAutocomplete from '@/components/ui/ClientAutocomplete';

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

const CreateEstimatePage = () => {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEditing = Boolean(editId);
  
  // Helper function to calculate expiry date (30 days from issue date)
  const calculateExpiryDate = (issueDate) => {
    if (!issueDate) return '';
    const issue = new Date(issueDate);
    const expiry = new Date(issue);
    expiry.setDate(expiry.getDate() + 30);
    return expiry.toISOString().split('T')[0];
  };

  const [clients, setClients] = useState([]);
  const [taxSettings, setTaxSettings] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formData, setFormData] = useState({
    client_id: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiry_date: calculateExpiryDate(new Date().toISOString().split('T')[0]),
    notes: '',
    tax_breakdown: {
      gst_rate: 5.0,
      pst_rate: 6.0,
      gst_exempt: false,
      pst_exempt: false,
      gst_amount: 0.0,
      pst_amount: 0.0,
      total_tax_amount: 0.0
    }
  });

  const [estimateItems, setEstimateItems] = useState([]);

  useEffect(() => {
    fetchData();
    if (isEditing) {
      fetchEstimateData();
    }
  }, [isEditing, editId]);

  const fetchEstimateData = async () => {
    if (!editId) return;
    
    try {
      const response = await fetch(`${API}/estimates/${editId}`);
      if (response.ok) {
        const estimateData = await response.json();
        setFormData({
          client_id: estimateData.client_id,
          issue_date: estimateData.issue_date,
          expiry_date: estimateData.expiry_date,
          notes: estimateData.notes || '',
          tax_breakdown: estimateData.tax_breakdown || {
            gst_rate: 5.0,
            pst_rate: 6.0,
            gst_exempt: false,
            pst_exempt: false,
            gst_amount: 0.0,
            pst_amount: 0.0,
            total_tax_amount: 0.0
          }
        });
        // Add unique IDs to items and map product_name to name for frontend consistency
        const itemsWithIds = (estimateData.items || []).map((item, index) => ({
          ...item,
          id: item.id || `item-${index}-${Date.now()}`,
          name: item.product_name || item.name  // Map product_name to name for frontend
        }));
        setEstimateItems(itemsWithIds);
      } else {
        toast.error('Failed to load estimate data');
        navigate('/estimates');
      }
    } catch (error) {
      console.error('Error fetching estimate:', error);
      toast.error('Error loading estimate');
      navigate('/estimates');
    }
  };

  const fetchData = async () => {
    try {
      const [clientsRes, taxRes] = await Promise.all([
        fetch(`${API}/clients`),
        fetch(`${API}/tax-settings`)
      ]);
      
      if (clientsRes.ok) {
        const clientsData = await clientsRes.json();
        setClients(Array.isArray(clientsData) ? clientsData : []);
      } else {
        console.warn('Failed to fetch clients');
        setClients([]);
      }
      
      if (taxRes.ok) {
        const taxData = await taxRes.json();
        setTaxSettings(Array.isArray(taxData) ? taxData : []);
      } else {
        console.warn('Failed to fetch tax settings');
        setTaxSettings([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Error loading data');
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  const addProductToEstimate = (product) => {
    // Handle product groups - add all items in the group
    if (product.group_name && product.items && Array.isArray(product.items)) {
      const newItems = [];
      let addedCount = 0;
      
      product.items.forEach(groupItem => {
        const newItem = {
          id: `${Date.now()}-${Math.random()}`,
          product_id: groupItem.product_id,
          name: groupItem.product_name || groupItem.name,
          description: groupItem.description || `From group: ${product.group_name}`,
          quantity: groupItem.quantity || 1,
          unit_price: groupItem.unit_price,
          total: (groupItem.quantity || 1) * groupItem.unit_price,
          gst_exempt: groupItem.gst_exempt || false,
          pst_exempt: groupItem.pst_exempt || false
        };
        newItems.push(newItem);
        addedCount++;
      });
      
      setEstimateItems([...estimateItems, ...newItems]);
      toast.success(`Added ${addedCount} items from group "${product.group_name}" to estimate`);
      return;
    }
    
    // Handle individual products
    const newItem = {
      id: Date.now().toString(),
      product_id: product.id,
      name: product.name,
      description: product.description || '',
      quantity: 1,
      unit_price: product.price,
      total: product.price,
      gst_exempt: product.gst_exempt || false,
      pst_exempt: product.pst_exempt || false
    };

    setEstimateItems([...estimateItems, newItem]);
    toast.success(`Added ${product.name} to estimate`);
  };

  const updateEstimateItem = (itemId, field, value) => {
    setEstimateItems(estimateItems.map(item => {
      if (item.id === itemId) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unit_price') {
          updatedItem.total = updatedItem.quantity * updatedItem.unit_price;
        }
        return updatedItem;
      }
      return item;
    }));
  };

  const adjustQuantity = (itemId, adjustment) => {
    setEstimateItems(prevItems => {
      const item = prevItems.find(i => i.id === itemId);
      if (!item) return prevItems;
      
      const newQuantity = Math.max(0, item.quantity + adjustment);
      
      if (newQuantity === 0) {
        // Remove item if quantity becomes 0
        toast.info(`Removed ${item.name} from estimate`);
        return prevItems.filter(i => i.id !== itemId);
      } else {
        // Update only the specific item
        return prevItems.map(i => {
          if (i.id === itemId) {
            return {
              ...i,
              quantity: newQuantity,
              total: newQuantity * i.unit_price
            };
          }
          return i;
        });
      }
    });
  };

  const removeEstimateItem = (itemId) => {
    setEstimateItems(estimateItems.filter(item => item.id !== itemId));
  };

  const toggleTaxExemption = (itemId, taxType) => {
    setEstimateItems(estimateItems.map(item => {
      if (item.id === itemId) {
        if (taxType === 'gst') {
          return { ...item, gst_exempt: !item.gst_exempt };
        } else if (taxType === 'pst') {
          return { ...item, pst_exempt: !item.pst_exempt };
        }
      }
      return item;
    }));
  };

  const calculateSubtotal = () => {
    return estimateItems.reduce((sum, item) => sum + item.total, 0);
  };

  const calculateGST = () => {
    if (formData.tax_breakdown.gst_exempt) return 0;
    // Calculate GST per item, respecting item-level exemptions
    return estimateItems.reduce((sum, item) => {
      if (item.gst_exempt) return sum;
      return sum + (item.total * (formData.tax_breakdown.gst_rate / 100));
    }, 0);
  };

  const calculatePST = () => {
    if (formData.tax_breakdown.pst_exempt) return 0;
    // Calculate PST per item, respecting item-level exemptions
    return estimateItems.reduce((sum, item) => {
      if (item.pst_exempt) return sum;
      return sum + (item.total * (formData.tax_breakdown.pst_rate / 100));
    }, 0);
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateGST() + calculatePST();
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency: 'CAD'
    }).format(amount);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.client_id) {
      toast.error('Please select a client');
      return;
    }

    if (estimateItems.length === 0) {
      toast.error('Please add at least one item to the estimate');
      return;
    }

    const estimateData = {
      client_id: formData.client_id,
      items: estimateItems.map(item => ({
        product_id: item.product_id,
        product_name: item.name || item.product_name,  // Handle both field names
        description: item.description || '',
        quantity: item.quantity,
        unit_price: item.unit_price,
        total: item.total,
        gst_exempt: item.gst_exempt || false,
        pst_exempt: item.pst_exempt || false
      })),
      tax_breakdown: {
        ...formData.tax_breakdown,
        gst_amount: calculateGST(),
        pst_amount: calculatePST(),
        total_tax_amount: calculateGST() + calculatePST()
      },
      issue_date: formData.issue_date,
      expiry_date: formData.expiry_date,
      notes: formData.notes
    };

    try {
      const url = isEditing ? `${API}/estimates/${editId}` : `${API}/estimates`;
      const method = isEditing ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(estimateData),
      });

      if (response.ok) {
        const estimate = await response.json();
        toast.success(isEditing ? 'Estimate updated successfully!' : 'Estimate created successfully!');
        navigate('/estimates');
      } else {
        const errorData = await response.json();
        toast.error(getErrorMessage(errorData, 'Failed to save estimate'));
      }
    } catch (error) {
      console.error('Error saving estimate:', error);
      toast.error('Error saving estimate');
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="space-y-4">
          <div className="h-8 bg-gray-200 rounded animate-pulse" />
          <div className="h-64 bg-gray-200 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {isEditing ? 'Edit Estimate' : 'Create New Estimate'}
          </h1>
          <p className="text-gray-600">
            {isEditing ? 'Update estimate details' : 'Create a project estimate or quote for your client'}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/estimates">
            <FileText className="h-4 w-4 mr-2" />
            Back to Estimates
          </Link>
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Client and Date Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Users className="h-5 w-5" />
              <span>Estimate Details</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="client">Client *</Label>
                <ClientAutocomplete
                  mode="select"
                  value={formData.client_id}
                  onChange={(clientId) => setFormData({ ...formData, client_id: clientId })}
                  onSelect={(client) => {
                    // Client is already set by onChange, no additional action needed
                  }}
                  placeholder="Search by name, company, or email..."
                  className="w-full"
                  data-testid="client-select"
                />
                <p className="text-xs text-muted-foreground">
                  Type client name, business name, or email for instant search
                </p>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="issue_date" className="flex items-center space-x-1">
                  <Calendar className="h-4 w-4" />
                  <span>Issue Date *</span>
                </Label>
                <Input
                  id="issue_date"
                  data-testid="issue-date-input"
                  type="date"
                  value={formData.issue_date}
                  onChange={(e) => {
                    const newIssueDate = e.target.value;
                    setFormData({ 
                      ...formData, 
                      issue_date: newIssueDate,
                      expiry_date: calculateExpiryDate(newIssueDate)
                    });
                  }}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="expiry_date" className="flex items-center space-x-1">
                  <Calendar className="h-4 w-4" />
                  <span>Expiry Date *</span>
                </Label>
                <Input
                  id="expiry_date"
                  data-testid="expiry-date-input"
                  type="date"
                  value={formData.expiry_date}
                  onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  ⚡ Auto-set to 30 days from issue date
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Estimate Items */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Package className="h-5 w-5" />
              <span>Items ({estimateItems.length})</span>
            </CardTitle>
            
            {/* Inline Product Selection */}
            <div className="mt-4 space-y-2">
              <Label>Add Product/Service</Label>
              <ProductAutocomplete
                mode="input"
                value=""
                onChange={() => {}} // We don't need to track the input value
                onSelect={(product) => {
                  addProductToEstimate(product);
                }}
                placeholder="Type product name (e.g., '1 1/4 ta' finds TA products)..."
                className="w-full"
                data-testid="add-item-input"
              />
              <p className="text-xs text-muted-foreground">
                💡 Tip: Type any part of the product name for flexible matching. Selected items appear below.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {estimateItems.length === 0 ? (
              <div className="text-center py-8">
                <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No items added yet</h3>
                <p className="text-gray-500 mb-4">Use the search box above to add products or services to your estimate.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product/Service</TableHead>
                    <TableHead className="w-24">Qty</TableHead>
                    <TableHead className="w-32">Unit Price</TableHead>
                    <TableHead className="w-40">Tax Exemptions</TableHead>
                    <TableHead className="w-32">Total</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {estimateItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{item.name}</div>
                          <Input
                            type="text"
                            placeholder="Add note (e.g., screws and nails for cabinet)"
                            value={item.description || ''}
                            onChange={(e) => updateEstimateItem(item.id, 'description', e.target.value)}
                            className="mt-1 text-sm"
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => adjustQuantity(item.id, -1)}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input
                            type="number"
                            min="0.1"
                            step="0.1"
                            value={item.quantity}
                            onChange={(e) => updateEstimateItem(item.id, 'quantity', parseFloat(e.target.value) || 1)}
                            className="w-16 text-center"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => adjustQuantity(item.id, 1)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center">
                          <span className="mr-1">$</span>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unit_price}
                            onChange={(e) => updateEstimateItem(item.id, 'unit_price', parseFloat(e.target.value) || 0)}
                            className="w-24"
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col space-y-1">
                          <div className="flex items-center space-x-1">
                            <Checkbox
                              checked={item.gst_exempt || false}
                              onCheckedChange={() => toggleTaxExemption(item.id, 'gst')}
                            />
                            <span className="text-xs">GST</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Checkbox
                              checked={item.pst_exempt || false}
                              onCheckedChange={() => toggleTaxExemption(item.id, 'pst')}
                            />
                            <span className="text-xs">PST</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">
                        {formatCurrency(item.total)}
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeEstimateItem(item.id)}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {/* Summary */}
            {estimateItems.length > 0 && (
              <div className="mt-6 space-y-4">
                <Separator />
                <div className="flex justify-end">
                  <div className="w-80 space-y-2">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span>{formatCurrency(calculateSubtotal())}</span>
                    </div>
                    
                    {/* Tax Settings */}
                    <div className="space-y-2 p-4 bg-gray-50 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="gst_exempt"
                            checked={formData.tax_breakdown.gst_exempt}
                            onCheckedChange={(checked) => 
                              setFormData({
                                ...formData,
                                tax_breakdown: { ...formData.tax_breakdown, gst_exempt: checked }
                              })
                            }
                          />
                          <Label htmlFor="gst_exempt">GST Exempt</Label>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-500">
                            GST ({formData.tax_breakdown.gst_rate}%):
                          </div>
                          <div className="font-medium text-green-600">
                            {formatCurrency(calculateGST())}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="pst_exempt"
                            checked={formData.tax_breakdown.pst_exempt}
                            onCheckedChange={(checked) => 
                              setFormData({
                                ...formData,
                                tax_breakdown: { ...formData.tax_breakdown, pst_exempt: checked }
                              })
                            }
                          />
                          <Label htmlFor="pst_exempt">PST Exempt</Label>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-500">
                            PST ({formData.tax_breakdown.pst_rate}%):
                          </div>
                          <div className="font-medium text-green-600">
                            {formatCurrency(calculatePST())}
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <Separator />
                    <div className="flex justify-between text-lg font-bold">
                      <span>Total:</span>
                      <span>{formatCurrency(calculateTotal())}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Notes / Work Provided */}
        <Card>
          <CardHeader>
            <CardTitle>Notes / Work Provided</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              data-testid="estimate-notes"
              placeholder="Describe the work to be provided, terms, or any additional information..."
              rows={4}
            />
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" asChild>
            <Link to="/estimates">Cancel</Link>
          </Button>
          <Button type="submit" disabled={estimateItems.length === 0}>
            <FileText className="h-4 w-4 mr-2" />
            {isEditing ? 'Update Estimate' : 'Create Estimate'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CreateEstimatePage;