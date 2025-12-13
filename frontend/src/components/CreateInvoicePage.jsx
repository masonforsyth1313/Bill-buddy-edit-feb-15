import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Plus, Trash2, Settings, Search, Package, Wrench, Users, Calendar, DollarSign, Minus, Check } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import ProductAutocomplete from '@/components/ui/ProductAutocomplete';
import ClientAutocomplete from '@/components/ui/ClientAutocomplete';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CreateInvoicePage = () => {
  const navigate = useNavigate();
  const { id } = useParams(); // For editing existing invoices
  const isEditing = Boolean(id);
  
  // Helper function to calculate due date (Net 30 days)
  const calculateDueDate = (issueDate) => {
    if (!issueDate) return '';
    const issue = new Date(issueDate);
    const due = new Date(issue);
    due.setDate(due.getDate() + 30);
    return due.toISOString().split('T')[0];
  };
  
  const [clients, setClients] = useState([]);
  const [taxSettings, setTaxSettings] = useState([]);
  const [invoiceSettings, setInvoiceSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const [formData, setFormData] = useState({
    client_id: '',
    issue_date: new Date().toISOString().split('T')[0],
    due_date: calculateDueDate(new Date().toISOString().split('T')[0]),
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
  
  const [invoiceItems, setInvoiceItems] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [clientsRes, taxRes, settingsRes] = await Promise.all([
        fetch(`${API}/clients`),
        fetch(`${API}/tax-settings`),
        fetch(`${API}/invoice-settings`)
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
        setTaxSettings(taxData);
        // Tax rates are now fixed at GST 5% and PST 6%
      }

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setInvoiceSettings(settingsData);
      }

      // If editing, load existing invoice
      if (isEditing && id) {
        const invoiceRes = await fetch(`${API}/invoices/${id}`);
        if (invoiceRes.ok) {
          const invoiceData = await invoiceRes.json();
          setFormData({
            client_id: invoiceData.client_id,
            issue_date: invoiceData.issue_date,
            due_date: invoiceData.due_date,
            notes: invoiceData.notes || '',
            tax_breakdown: invoiceData.tax_breakdown || {
              gst_rate: 5.0,
              pst_rate: 6.0,
              gst_exempt: false,
              pst_exempt: false,
              gst_amount: 0.0,
              pst_amount: 0.0,
              total_tax_amount: 0.0
            }
          });
          setInvoiceItems(invoiceData.items);
        }
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Error loading data');
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  const addProductToInvoice = (product) => {
    // Handle product groups - add all items in the group
    if (product.group_name && product.items && Array.isArray(product.items)) {
      const newItems = [];
      let addedCount = 0;
      
      product.items.forEach(groupItem => {
        // Check if this group item already exists in invoice
        const existingItemIndex = invoiceItems.findIndex(item => item.product_id === groupItem.product_id);
        
        if (existingItemIndex >= 0) {
          // Item exists, increment quantity
          const updatedItems = [...invoiceItems];
          updatedItems[existingItemIndex].quantity += groupItem.quantity;
          updatedItems[existingItemIndex].total = updatedItems[existingItemIndex].quantity * updatedItems[existingItemIndex].unit_price;
          setInvoiceItems(updatedItems);
          addedCount++;
        } else {
          // Add as new item
          const newItem = {
            product_id: groupItem.product_id,
            product_name: groupItem.product_name || groupItem.name,
            description: groupItem.description || `From group: ${product.group_name}`,
            quantity: groupItem.quantity || 1,
            unit_price: groupItem.unit_price,
            total: (groupItem.quantity || 1) * groupItem.unit_price,
            gst_exempt: groupItem.gst_exempt || false,
            pst_exempt: groupItem.pst_exempt || false
          };
          newItems.push(newItem);
          addedCount++;
        }
      });
      
      if (newItems.length > 0) {
        setInvoiceItems(prevItems => [...prevItems, ...newItems]);
      }
      
      toast.success(`Added ${addedCount} items from group "${product.group_name}" to invoice`);
      return;
    }
    
    // Handle individual products
    const existingItemIndex = invoiceItems.findIndex(item => item.product_id === product.id);
    
    if (existingItemIndex >= 0) {
      // Product exists, increment quantity
      const updatedItems = [...invoiceItems];
      updatedItems[existingItemIndex].quantity += 1;
      updatedItems[existingItemIndex].total = updatedItems[existingItemIndex].quantity * updatedItems[existingItemIndex].unit_price;
      setInvoiceItems(updatedItems);
      toast.success(`Added 1 more ${product.name || product.group_name} (Total: ${updatedItems[existingItemIndex].quantity})`);
    } else {
      // Add as new item
      const newItem = {
        product_id: product.id,
        product_name: product.name || product.group_name,
        description: product.description || '',
        quantity: 1,
        unit_price: product.price || product.total_price || 0,
        total: product.price || product.total_price || 0,
        gst_exempt: product.gst_exempt || false,
        pst_exempt: product.pst_exempt || false
      };
      setInvoiceItems([...invoiceItems, newItem]);
      toast.success(`Added ${product.name || product.group_name} to invoice`);
    }
  };

  const adjustQuantity = (index, adjustment) => {
    const updatedItems = [...invoiceItems];
    const newQuantity = Math.max(0, updatedItems[index].quantity + adjustment);
    
    if (newQuantity === 0) {
      // Remove item if quantity becomes 0
      setInvoiceItems(invoiceItems.filter((_, i) => i !== index));
      toast.info(`Removed ${updatedItems[index].product_name} from invoice`);
    } else {
      updatedItems[index].quantity = newQuantity;
      updatedItems[index].total = newQuantity * updatedItems[index].unit_price;
      setInvoiceItems(updatedItems);
    }
  };

  const updateItemPrice = (index, price) => {
    const updatedItems = [...invoiceItems];
    updatedItems[index].unit_price = price;
    updatedItems[index].total = updatedItems[index].quantity * price;
    setInvoiceItems(updatedItems);
  };

  const removeItem = (index) => {
    setInvoiceItems(invoiceItems.filter((_, i) => i !== index));
  };

  const toggleTaxExemption = (index, taxType) => {
    const updatedItems = [...invoiceItems];
    if (taxType === 'gst') {
      updatedItems[index].gst_exempt = !updatedItems[index].gst_exempt;
    } else if (taxType === 'pst') {
      updatedItems[index].pst_exempt = !updatedItems[index].pst_exempt;
    }
    setInvoiceItems(updatedItems);
  };

  const calculateSubtotal = () => {
    return invoiceItems.reduce((sum, item) => sum + item.total, 0);
  };

  const calculateGST = () => {
    if (formData.tax_breakdown.gst_exempt) return 0;
    // Calculate GST per item, respecting item-level exemptions
    return invoiceItems.reduce((sum, item) => {
      if (item.gst_exempt) return sum;
      return sum + (item.total * (formData.tax_breakdown.gst_rate / 100));
    }, 0);
  };

  const calculatePST = () => {
    if (formData.tax_breakdown.pst_exempt) return 0;
    // Calculate PST per item, respecting item-level exemptions
    return invoiceItems.reduce((sum, item) => {
      if (item.pst_exempt) return sum;
      return sum + (item.total * (formData.tax_breakdown.pst_rate / 100));
    }, 0);
  };

  const calculateTotalTax = () => {
    return calculateGST() + calculatePST();
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateTotalTax();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.client_id) {
      toast.error('Please select a client');
      return;
    }
    
    if (invoiceItems.length === 0) {
      toast.error('Please add at least one item to the invoice');
      return;
    }
    
    const validItems = invoiceItems.filter(item => item.product_id && item.quantity > 0);
    if (validItems.length === 0) {
      toast.error('Please ensure all items have valid products and quantities');
      return;
    }
    
    try {
      const invoiceData = {
        ...formData,
        items: validItems
      };
      
      const url = isEditing ? `${API}/invoices/${id}` : `${API}/invoices`;
      const method = isEditing ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(invoiceData),
      });

      if (response.ok) {
        toast.success(`Invoice ${isEditing ? 'updated' : 'created'} successfully!`);
        navigate('/invoices');
      } else {
        const error = await response.json();
        toast.error(error.detail || `Failed to ${isEditing ? 'update' : 'create'} invoice`);
      }
    } catch (error) {
      console.error(`Error ${isEditing ? 'updating' : 'creating'} invoice:`, error);
      toast.error(`Error ${isEditing ? 'updating' : 'creating'} invoice`);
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
        <h1 className="text-3xl font-bold text-gray-900">{isEditing ? 'Edit Invoice' : 'Create Invoice'}</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="create-invoice-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{isEditing ? 'Edit Invoice' : 'Create Invoice'}</h1>
          {invoiceSettings && (
            <p className="text-sm text-gray-500 mt-1">
              Next Invoice Number: {invoiceSettings.invoice_prefix}-{invoiceSettings.next_invoice_number.toString().padStart(5, '0')}
            </p>
          )}
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" asChild>
            <Link to="/invoices">Cancel</Link>
          </Button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Client & Date Information */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Users className="h-5 w-5" />
              <span>Invoice Details</span>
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
                  💡 Tip: Type client name, business name, or email for instant search
                </p>
              </div>
              
              <div className="space-y-3">
                <Label>Tax Configuration</Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">GST ({formData.tax_breakdown.gst_rate}%)</Label>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="gst_exempt"
                          checked={formData.tax_breakdown.gst_exempt}
                          onCheckedChange={(checked) => setFormData({ 
                            ...formData, 
                            tax_breakdown: { ...formData.tax_breakdown, gst_exempt: checked }
                          })}
                        />
                        <Label htmlFor="gst_exempt" className="text-xs">Exempt</Label>
                      </div>
                    </div>
                    <div className="text-right text-sm font-medium text-green-600">
                      {formatCurrency(calculateGST())}
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">PST ({formData.tax_breakdown.pst_rate}%)</Label>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="pst_exempt"
                          checked={formData.tax_breakdown.pst_exempt}
                          onCheckedChange={(checked) => setFormData({ 
                            ...formData, 
                            tax_breakdown: { ...formData.tax_breakdown, pst_exempt: checked }
                          })}
                        />
                        <Label htmlFor="pst_exempt" className="text-xs">Exempt</Label>
                      </div>
                    </div>
                    <div className="text-right text-sm font-medium text-green-600">
                      {formatCurrency(calculatePST())}
                    </div>
                  </div>
                </div>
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
                      due_date: calculateDueDate(newIssueDate)
                    });
                  }}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="due_date" className="flex items-center space-x-1">
                  <Calendar className="h-4 w-4" />
                  <span>Due Date (Net 30) *</span>
                </Label>
                <Input
                  id="due_date"
                  data-testid="due-date-input"
                  type="date"
                  value={formData.due_date}
                  readOnly
                  className="bg-gray-50 text-gray-700 cursor-not-allowed"
                  title="Automatically calculated as 30 days from issue date"
                />
                <p className="text-xs text-muted-foreground">
                  ⚡ Automatically set to 30 days from issue date (Net 30 terms)
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoice Items */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Package className="h-5 w-5" />
              <span>Items ({invoiceItems.length})</span>
            </CardTitle>
            
            {/* Inline Product Selection */}
            <div className="mt-4 space-y-2">
              <Label>Add Product/Service</Label>
              <ProductAutocomplete
                mode="input"
                value=""
                onChange={() => {}} // We don't need to track the input value
                onSelect={(product) => {
                  addProductToInvoice(product);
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
            {invoiceItems.length === 0 ? (
              <div className="text-center py-8">
                <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No items added yet</h3>
                <p className="text-gray-500 mb-4">Use the search box above to add products or services to your invoice.</p>
              </div>
            ) : (
              <Table data-testid="invoice-items-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Product/Service</TableHead>
                    <TableHead className="w-[120px]">Quantity</TableHead>
                    <TableHead className="w-[120px]">Unit Price</TableHead>
                    <TableHead className="w-[150px]">Tax Exemptions</TableHead>
                    <TableHead className="w-[120px]">Total</TableHead>
                    <TableHead className="w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoiceItems.map((item, index) => (
                    <TableRow key={index} data-testid={`invoice-item-${index}`}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{item.product_name}</div>
                          <Input
                            type="text"
                            placeholder="Add note (e.g., screws and nails for cabinet)"
                            value={item.description || ''}
                            onChange={(e) => {
                              const updatedItems = [...invoiceItems];
                              updatedItems[index].description = e.target.value;
                              setInvoiceItems(updatedItems);
                            }}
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
                            onClick={() => adjustQuantity(index, -1)}
                            data-testid={`decrease-quantity-${index}`}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input
                            type="number"
                            min="0.1"
                            step="0.1"
                            value={item.quantity}
                            onChange={(e) => {
                              const newQuantity = parseFloat(e.target.value) || 1;
                              const updatedItems = [...invoiceItems];
                              updatedItems[index].quantity = newQuantity;
                              updatedItems[index].total = newQuantity * updatedItems[index].unit_price;
                              setInvoiceItems(updatedItems);
                            }}
                            className="w-16 text-center"
                            data-testid={`quantity-input-${index}`}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => adjustQuantity(index, 1)}
                            data-testid={`increase-quantity-${index}`}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => updateItemPrice(index, parseFloat(e.target.value) || 0)}
                          data-testid={`item-price-${index}`}
                          className="w-20"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col space-y-1">
                          <div className="flex items-center space-x-1">
                            <Checkbox
                              checked={item.gst_exempt || false}
                              onCheckedChange={() => toggleTaxExemption(index, 'gst')}
                            />
                            <span className="text-xs">GST</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Checkbox
                              checked={item.pst_exempt || false}
                              onCheckedChange={() => toggleTaxExemption(index, 'pst')}
                            />
                            <span className="text-xs">PST</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium" data-testid={`item-total-${index}`}>
                          {formatCurrency(item.total)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => removeItem(index)}
                          data-testid={`remove-item-${index}`}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Totals */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex justify-end">
              <div className="w-80 space-y-2">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span data-testid="subtotal">{formatCurrency(calculateSubtotal())}</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="flex items-center">
                    GST ({formData.tax_breakdown.gst_rate}%):
                    {formData.tax_breakdown.gst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span data-testid="gst-amount" className={formData.tax_breakdown.gst_exempt ? 'text-orange-600' : ''}>
                    {formatCurrency(calculateGST())}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="flex items-center">
                    PST ({formData.tax_breakdown.pst_rate}%):
                    {formData.tax_breakdown.pst_exempt && (
                      <Badge variant="outline" className="ml-2 text-xs text-orange-600">
                        EXEMPT
                      </Badge>
                    )}
                  </span>
                  <span data-testid="pst-amount" className={formData.tax_breakdown.pst_exempt ? 'text-orange-600' : ''}>
                    {formatCurrency(calculatePST())}
                  </span>
                </div>
                
                <div className="flex justify-between font-medium">
                  <span>Total Tax:</span>
                  <span data-testid="total-tax-amount">{formatCurrency(calculateTotalTax())}</span>
                </div>
                
                <div className="flex justify-between text-lg font-bold border-t pt-2">
                  <span>Total:</span>
                  <span data-testid="total-amount">{formatCurrency(calculateTotal())}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              data-testid="invoice-notes"
              placeholder="Describe the work done, terms, or any additional information..."
              rows={4}
            />
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" asChild>
            <Link to="/invoices">Cancel</Link>
          </Button>
          <Button type="submit" data-testid="create-invoice-submit">
            {isEditing ? 'Update Invoice' : 'Create Invoice'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CreateInvoicePage;