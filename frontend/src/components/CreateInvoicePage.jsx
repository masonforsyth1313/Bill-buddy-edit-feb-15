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
import { Plus, Trash2, Settings, Search, Package, Wrench, Users, Calendar, DollarSign } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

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
    tax_rate: 0,
    tax_exempt: false
  });
  
  const [invoiceItems, setInvoiceItems] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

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
        setClients(clientsData);
      }
      
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(productsData);
        setSearchResults(productsData);
      }
      
      if (taxRes.ok) {
        const taxData = await taxRes.json();
        setTaxSettings(taxData);
        if (taxData.length > 0) {
          setFormData(prev => ({ ...prev, tax_rate: taxData[0].rate }));
        }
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
            tax_rate: invoiceData.tax_rate,
            tax_exempt: invoiceData.tax_exempt || false
          });
          setInvoiceItems(invoiceData.items);
        }
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Error loading data');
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

  const handleProductSelect = (index, productId) => {
    const selectedProduct = products.find(p => p.id === productId);
    if (selectedProduct) {
      const updatedItems = [...invoiceItems];
      updatedItems[index] = {
        ...updatedItems[index],
        product_id: productId,
        product_name: selectedProduct.name,
        description: selectedProduct.description || '',
        unit_price: selectedProduct.price,
        total: updatedItems[index].quantity * selectedProduct.price
      };
      setInvoiceItems(updatedItems);
    }
  };

  const updateItemQuantity = (index, quantity) => {
    const updatedItems = [...invoiceItems];
    updatedItems[index].quantity = quantity;
    updatedItems[index].total = quantity * updatedItems[index].unit_price;
    setInvoiceItems(updatedItems);
  };

  const updateItemPrice = (index, price) => {
    const updatedItems = [...invoiceItems];
    updatedItems[index].unit_price = price;
    updatedItems[index].total = updatedItems[index].quantity * price;
    setInvoiceItems(updatedItems);
  };

  const addItem = () => {
    setInvoiceItems([...invoiceItems, {
      product_id: '',
      product_name: '',
      description: '',
      quantity: 1,
      unit_price: 0,
      total: 0
    }]);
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

  const removeItem = (index) => {
    if (invoiceItems.length > 1) {
      setInvoiceItems(invoiceItems.filter((_, i) => i !== index));
    }
  };

  const calculateSubtotal = () => {
    return invoiceItems.reduce((sum, item) => sum + item.total, 0);
  };

  const calculateTax = () => {
    if (formData.tax_exempt) return 0;
    return calculateSubtotal() * (formData.tax_rate / 100);
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateTax();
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
        <h1 className="text-3xl font-bold text-gray-900">Create Invoice</h1>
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
        <h1 className="text-3xl font-bold text-gray-900">Create Invoice</h1>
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
            <CardTitle>Invoice Details</CardTitle>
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
              
              <div className="space-y-2">
                <Label htmlFor="tax_rate">Tax Rate (%)</Label>
                <div className="flex space-x-2">
                  <Input
                    id="tax_rate"
                    data-testid="tax-rate-input"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={formData.tax_rate}
                    onChange={(e) => setFormData({ ...formData, tax_rate: parseFloat(e.target.value) || 0 })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    data-testid="tax-settings-btn"
                    onClick={() => toast.info('Tax settings coming soon!')}
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="issue_date">Issue Date *</Label>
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
                <Label htmlFor="due_date">Due Date *</Label>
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
              <CardTitle>Items</CardTitle>
              <Button type="button" onClick={addItem} data-testid="add-item-btn">
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table data-testid="invoice-items-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[300px]">Product/Service</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-[100px]">Quantity</TableHead>
                  <TableHead className="w-[120px]">Unit Price</TableHead>
                  <TableHead className="w-[120px]">Total</TableHead>
                  <TableHead className="w-[50px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoiceItems.map((item, index) => (
                  <TableRow key={index} data-testid={`invoice-item-${index}`}>
                    <TableCell>
                      <Select 
                        value={item.product_id} 
                        onValueChange={(value) => handleProductSelect(index, value)}
                      >
                        <SelectTrigger data-testid={`product-select-${index}`}>
                          <SelectValue placeholder="Select product/service" />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map(product => (
                            <SelectItem key={product.id} value={product.id}>
                              {product.name} - {formatCurrency(product.price)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        value={item.description}
                        onChange={(e) => {
                          const updatedItems = [...invoiceItems];
                          updatedItems[index].description = e.target.value;
                          setInvoiceItems(updatedItems);
                        }}
                        data-testid={`item-description-${index}`}
                        placeholder="Description"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="1"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) => updateItemQuantity(index, parseFloat(e.target.value) || 1)}
                        data-testid={`item-quantity-${index}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unit_price}
                        onChange={(e) => updateItemPrice(index, parseFloat(e.target.value) || 0)}
                        data-testid={`item-price-${index}`}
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
                        disabled={invoiceItems.length === 1}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Totals */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex justify-end">
              <div className="w-64 space-y-2">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span data-testid="subtotal">{formatCurrency(calculateSubtotal())}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax ({formData.tax_rate}%):</span>
                  <span data-testid="tax-amount">{formatCurrency(calculateTax())}</span>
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
              placeholder="Additional notes or terms..."
              rows={3}
            />
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" asChild>
            <Link to="/invoices">Cancel</Link>
          </Button>
          <Button type="submit" data-testid="create-invoice-submit">
            Create Invoice
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CreateInvoicePage;