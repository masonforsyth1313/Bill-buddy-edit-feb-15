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

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CreateInvoicePage = () => {
  const navigate = useNavigate();
  const { id } = useParams(); // For editing existing invoices
  const isEditing = Boolean(id);
  
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [taxSettings, setTaxSettings] = useState([]);
  const [invoiceSettings, setInvoiceSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('name');
  
  const [formData, setFormData] = useState({
    client_id: '',
    issue_date: new Date().toISOString().split('T')[0],
    due_date: '',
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

  useEffect(() => {
    if (searchQuery || sortBy !== 'name') {
      searchProducts();
    }
  }, [searchQuery, sortBy]);

  const fetchData = async () => {
    try {
      const [clientsRes, productsRes, taxRes, settingsRes] = await Promise.all([
        fetch(`${API}/clients`),
        fetch(`${API}/products/search?sort_by=${sortBy}`),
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
      
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(Array.isArray(productsData) ? productsData : []);
        setSearchResults(Array.isArray(productsData) ? productsData : []);
      } else {
        console.warn('Failed to fetch products');
        setProducts([]);
        setSearchResults([]);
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
      setProducts([]);
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  const searchProducts = async (query = searchQuery, sort = sortBy) => {
    try {
      const response = await fetch(`${API}/products/search?q=${encodeURIComponent(query)}&sort_by=${sort}`);
      if (response.ok) {
        const data = await response.json();
        setSearchResults(data);
      }
    } catch (error) {
      console.error('Error searching products:', error);
    }
  };

  const addProductToInvoice = (product) => {
    // Check if product already exists in invoice
    const existingItemIndex = invoiceItems.findIndex(item => item.product_id === product.id);
    
    if (existingItemIndex >= 0) {
      // Product exists, increment quantity
      const updatedItems = [...invoiceItems];
      updatedItems[existingItemIndex].quantity += 1;
      updatedItems[existingItemIndex].total = updatedItems[existingItemIndex].quantity * updatedItems[existingItemIndex].unit_price;
      setInvoiceItems(updatedItems);
      toast.success(`Added 1 more ${product.name} (Total: ${updatedItems[existingItemIndex].quantity})`);
    } else {
      // Add as new item
      const newItem = {
        product_id: product.id,
        product_name: product.name,
        description: product.description || '',
        quantity: 1,
        unit_price: product.price,
        total: product.price
      };
      setInvoiceItems([...invoiceItems, newItem]);
      toast.success(`Added ${product.name} to invoice`);
    }
    
    setIsProductDialogOpen(false);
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

  const calculateSubtotal = () => {
    return invoiceItems.reduce((sum, item) => sum + item.total, 0);
  };

  const calculateGST = () => {
    if (formData.tax_breakdown.gst_exempt) return 0;
    return calculateSubtotal() * (formData.tax_breakdown.gst_rate / 100);
  };

  const calculatePST = () => {
    if (formData.tax_breakdown.pst_exempt) return 0;
    return calculateSubtotal() * (formData.tax_breakdown.pst_rate / 100);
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
                <Select value={formData.client_id} onValueChange={(value) => setFormData({ ...formData, client_id: value })}>
                  <SelectTrigger data-testid="client-select">
                    <SelectValue placeholder="Select a client" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map(client => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.name} ({client.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                  onChange={(e) => setFormData({ ...formData, issue_date: e.target.value })}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="due_date" className="flex items-center space-x-1">
                  <Calendar className="h-4 w-4" />
                  <span>Due Date *</span>
                </Label>
                <Input
                  id="due_date"
                  data-testid="due-date-input"
                  type="date"
                  value={formData.due_date}
                  onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                  required
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoice Items */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center space-x-2">
                <Package className="h-5 w-5" />
                <span>Items ({invoiceItems.length})</span>
              </CardTitle>
              <Dialog open={isProductDialogOpen} onOpenChange={setIsProductDialogOpen}>
                <DialogTrigger asChild>
                  <Button type="button" data-testid="add-item-btn">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Item
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[600px]">
                  <DialogHeader>
                    <DialogTitle>Add Product/Service</DialogTitle>
                  </DialogHeader>
                  
                  <div className="space-y-4">
                    {/* Search and Sort */}
                    <div className="flex space-x-2">
                      <div className="flex-1">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                          <Input
                            placeholder="Search products..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10"
                          />
                        </div>
                      </div>
                      <Select value={sortBy} onValueChange={setSortBy}>
                        <SelectTrigger className="w-[140px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="name">Alphabetical</SelectItem>
                          <SelectItem value="price">By Price</SelectItem>
                          <SelectItem value="recent">Most Recent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {/* Product List */}
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {searchResults.map(product => (
                        <div
                          key={product.id}
                          className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50 cursor-pointer"
                          onClick={() => addProductToInvoice(product)}
                        >
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <Badge variant={product.type === 'product' ? 'default' : 'secondary'}>
                                {product.type === 'product' ? <Package className="h-3 w-3 mr-1" /> : <Wrench className="h-3 w-3 mr-1" />}
                                {product.type}
                              </Badge>
                              <span className="font-medium">{product.name}</span>
                            </div>
                            {product.description && (
                              <p className="text-sm text-gray-500 mt-1">{product.description}</p>
                            )}
                            {product.group_name && (
                              <Badge variant="outline" className="mt-1">
                                <Users className="h-3 w-3 mr-1" />
                                {product.group_name}
                              </Badge>
                            )}
                          </div>
                          <div className="text-right">
                            <div className="font-medium">{formatCurrency(product.price)}</div>
                            <div className="text-sm text-gray-500">per {product.unit}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {invoiceItems.length === 0 ? (
              <div className="text-center py-8">
                <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No items added yet</h3>
                <p className="text-gray-500 mb-4">Add products or services to your invoice.</p>
                <Button onClick={() => setIsProductDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Item
                </Button>
              </div>
            ) : (
              <Table data-testid="invoice-items-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Product/Service</TableHead>
                    <TableHead className="w-[120px]">Quantity</TableHead>
                    <TableHead className="w-[120px]">Unit Price</TableHead>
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
                          {item.description && (
                            <div className="text-sm text-gray-500">{item.description}</div>
                          )}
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
                          <span className="px-2 font-medium">{item.quantity}</span>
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