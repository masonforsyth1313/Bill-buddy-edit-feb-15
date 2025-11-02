import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Plus, Edit, Trash2, Package, Wrench, Upload, Download, Users, DollarSign, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { toast } from 'sonner';
import ProductAutocomplete from '@/components/ui/ProductAutocomplete';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ProductsPage = () => {
  const [products, setProducts] = useState([]);
  const [productGroups, setProductGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null); // {id, name}
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'product',
    price: '',
    unit: 'pcs',
    tax_code: '',
    group_name: '',
    gst_exempt: false,
    pst_exempt: false
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Add timestamp to force fresh data (bypass all caching)
      const timestamp = new Date().getTime();
      const [productsRes, groupsRes] = await Promise.all([
        fetch(`${API}/products?_t=${timestamp}`, {
          cache: 'no-cache',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        }),
        fetch(`${API}/product-groups?_t=${timestamp}`, {
          cache: 'no-cache',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        })
      ]);
      
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        console.log('Fetched products count:', productsData.length);
        setProducts(Array.isArray(productsData) ? productsData : []);
      } else {
        console.warn('Failed to fetch products');
        setProducts([]);
      }

      if (groupsRes.ok) {
        const groupsData = await groupsRes.json();
        setProductGroups(Array.isArray(groupsData) ? groupsData : []);
      } else {
        console.warn('Failed to fetch product groups');
        setProductGroups([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Error loading data');
      setProducts([]);
      setProductGroups([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    const productData = {
      ...formData,
      price: parseFloat(formData.price)
    };

    try {
      const url = editingProduct ? `${API}/products/${editingProduct.id}` : `${API}/products`;
      const method = editingProduct ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(productData),
      });

      if (response.ok) {
        toast.success(`Product ${editingProduct ? 'updated' : 'created'} successfully`);
        setIsDialogOpen(false);
        resetForm();
        fetchData();
      } else {
        toast.error(`Failed to ${editingProduct ? 'update' : 'create'} product`);
      }
    } catch (error) {
      console.error('Error saving product:', error);
      toast.error('Error saving product');
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      type: product.type,
      price: product.price.toString(),
      unit: product.unit || 'pcs',
      tax_code: product.tax_code || '',
      group_name: product.group_name || '',
      gst_exempt: product.gst_exempt || false,
      pst_exempt: product.pst_exempt || false
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (productId) => {
    console.log('🔴 DELETE BUTTON CLICKED for product:', productId);
    
    // Show custom confirmation dialog instead of window.confirm
    const productToDelete = products.find(p => p.id === productId);
    const productName = productToDelete?.name || 'Unknown';
    
    // Set state to show custom confirmation modal
    setDeleteConfirmation({ id: productId, name: productName });
  };
  
  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    
    const { id: productId, name: productName } = deleteConfirmation;
    setDeleteConfirmation(null); // Close modal
    setDeletingId(productId);
    toast.info(`Deleting ${productName}...`);
    
    try {
      console.log(`🌐 Sending DELETE request to: ${API}/products/${productId}`);
      const response = await fetch(`${API}/products/${productId}`, {
        method: 'DELETE',
      });

      console.log('📡 Delete response status:', response.status);
      const responseText = await response.text();
      console.log('📄 Delete response body:', responseText);
      
      if (response.ok) {
        toast.success(`✅ ${productName} deleted! Refreshing list...`);
        console.log('✅ Delete successful, fetching updated products list');
        await fetchData();
        console.log('✅ Products list refreshed, count:', products.length);
        toast.success(`Product list refreshed - should see ${products.length - 1} products now`);
      } else {
        console.error('❌ Delete failed:', response.status, responseText);
        toast.error(`❌ Failed to delete: ${responseText}`);
      }
    } catch (error) {
      console.error('❌ Error deleting product:', error);
      toast.error('❌ Network error: ' + error.message);
    } finally {
      setDeletingId(null);
    }
  };
  
  const cancelDelete = () => {
    console.log('Delete cancelled by user');
    setDeleteConfirmation(null);
    toast.info('Delete cancelled');
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      type: 'product',
      price: '',
      unit: 'pcs',
      tax_code: '',
      group_name: '',
      gst_exempt: false,
      pst_exempt: false
    });
    setEditingProduct(null);
  };

  // Excel upload functions
  const onDrop = useCallback(async (acceptedFiles) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API}/products/upload-excel`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const result = await response.json();
        
        // Handle successful upload
        toast.success(result.message);
        
        // Show warnings if there were validation issues with some rows
        if (result.warnings && result.warnings.length > 0) {
          const warningMessage = `${result.warnings.length} row(s) had issues:\n${result.warnings.slice(0, 5).join('\n')}${result.warnings.length > 5 ? '\n...and more' : ''}`;
          toast.warning(warningMessage, { duration: 8000 });
        }
        
        setIsUploadDialogOpen(false);
        fetchData();
      } else {
        const error = await response.json();
        const errorMessage = error.detail || 'Failed to upload Excel file';
        
        // Show detailed error message for validation failures
        if (errorMessage.includes('validation errors:')) {
          toast.error('Upload failed due to validation errors. Please check your Excel file and try again.', { 
            duration: 10000 
          });
          
          // Show specific errors in console for debugging
          console.error('Validation errors:', errorMessage);
        } else {
          toast.error(errorMessage);
        }
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      toast.error('Error uploading Excel file. Please check your file format and try again.');
    } finally {
      setUploadingFile(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls']
    },
    multiple: false
  });

  const downloadTemplate = async () => {
    console.log('downloadTemplate called, API:', API);
    try {
      const url = `${API}/templates/products`;
      console.log('Fetching:', url);
      const response = await fetch(url);
      console.log('Response status:', response.status);
      if (response.ok) {
        const blob = await response.blob();
        console.log('Blob size:', blob.size);
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = downloadUrl;
        a.download = 'products_template.xlsx';
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(downloadUrl);
        document.body.removeChild(a);
        toast.success('Template downloaded successfully');
      } else {
        console.error('Response not ok:', response.status, response.statusText);
        toast.error('Failed to download template');
      }
    } catch (error) {
      console.error('Error downloading template:', error);
      toast.error('Error downloading template');
    }
  };

  const downloadExistingData = async () => {
    try {
      const url = `${API}/products/export`;
      console.log('Downloading existing products:', url);
      
      // Use direct navigation method (more reliable for Edge)
      window.location.href = url;
      
      // Show success message after a short delay
      setTimeout(() => {
        toast.success('Products export started - check your Downloads folder');
      }, 500);
    } catch (error) {
      console.error('Error exporting products:', error);
      toast.error('Error exporting products');
    }
  };

  const deleteGroup = async (groupName) => {
    if (!window.confirm(`Are you sure you want to delete the group "${groupName}"? This will remove the group association from all products.`)) {
      return;
    }

    try {
      const response = await fetch(`${API}/product-groups/${encodeURIComponent(groupName)}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('Product group deleted successfully');
        fetchData();
      } else {
        toast.error('Failed to delete product group');
      }
    } catch (error) {
      console.error('Error deleting product group:', error);
      toast.error('Error deleting product group');
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency: 'CAD'
    }).format(amount);
  };

  // Filter products based on search term
  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.description && product.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
    product.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.price && product.price.toString().includes(searchTerm))
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Products & Services</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="products-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Products & Services</h1>
        <div className="flex flex-col items-end gap-2">
          <div className="flex space-x-2">
          <Button 
            variant="outline" 
            onClick={downloadTemplate}
          >
            <Download className="h-4 w-4 mr-2" />
            Download Template
          </Button>

          <Button 
            variant="outline" 
            onClick={downloadExistingData}
          >
            <Download className="h-4 w-4 mr-2" />
            Download Existing Products
          </Button>
          
          <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="upload-excel-btn">
                <Upload className="h-4 w-4 mr-2" />
                Upload Excel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Upload Products from Excel</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="text-sm text-gray-600">
                  Upload an Excel file with your products and services. The file should contain columns: 
                  Part Name, Cost, Tax Code, and optionally Description, Group Name, Unit, Type.
                </div>
                
                <div 
                  {...getRootProps()} 
                  className={`border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer transition-colors ${
                    isDragActive ? 'border-blue-400 bg-blue-50' : 'hover:border-gray-400'
                  }`}
                >
                  <input {...getInputProps()} />
                  <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                  {uploadingFile ? (
                    <p className="text-gray-600">Uploading...</p>
                  ) : isDragActive ? (
                    <p className="text-blue-600">Drop the Excel file here...</p>
                  ) : (
                    <div>
                      <p className="text-gray-600 mb-2">Drag & drop an Excel file here, or click to select</p>
                      <p className="text-sm text-gray-500">Supports .xlsx and .xls files</p>
                    </div>
                  )}
                </div>
                
                <Separator />
                
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Need a template?</span>
                  <Button type="button" variant="outline" onClick={downloadTemplate}>
                    <Download className="h-4 w-4 mr-2" />
                    Download Template
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} data-testid="add-product-btn">
                <Plus className="h-4 w-4 mr-2" />
                Add Product/Service
              </Button>
            </DialogTrigger>
          </div>
          </div>
        </div>
      </div>
      
      <p className="text-sm text-gray-600">
        💡 Not downloading? Check your browser's downloads (press <kbd className="px-2 py-1 bg-gray-100 border rounded">Ctrl+J</kbd>) or use this <a href={`${API}/products/export`} download="products_export.xlsx" className="text-blue-600 hover:underline">direct link</a>
      </p>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>
                  {editingProduct ? 'Edit Product/Service' : 'Add New Product/Service'}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Name *</Label>
                  <ProductAutocomplete
                    mode="input"
                    value={formData.name}
                    onChange={(value) => setFormData({ ...formData, name: value })}
                    onSelect={(product) => {
                      if (product && !editingProduct) {
                        // Auto-fill similar product details for new products
                        setFormData({ 
                          ...formData, 
                          name: product.name,
                          type: product.type,
                          price: product.price.toString(),
                          unit: product.unit || 'pcs',
                          tax_code: product.tax_code || '',
                          description: product.description || ''
                        });
                        toast.info(`Pre-filled with details from "${product.name}"`);
                      }
                    }}
                    placeholder="Enter product/service name (predictive typing enabled)"
                    showCreateOption={true}
                    data-testid="product-name-input"
                  />
                  {formData.name && (
                    <p className="text-xs text-muted-foreground">
                      💡 Tip: Similar products are suggested as you type. Select one to auto-fill details.
                    </p>
                  )}
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="type">Type *</Label>
                    <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                      <SelectTrigger data-testid="product-type-select">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="product">Product</SelectItem>
                        <SelectItem value="service">Service</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="tax_code">Tax Code</Label>
                    <Input
                      id="tax_code"
                      data-testid="product-tax-code-input"
                      value={formData.tax_code}
                      onChange={(e) => setFormData({ ...formData, tax_code: e.target.value })}
                      placeholder="TAXABLE, NON-TAXABLE, etc."
                    />
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="price">Price *</Label>
                    <Input
                      id="price"
                      data-testid="product-price-input"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      placeholder="0.00"
                      required
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="unit">Unit</Label>
                    <Input
                      id="unit"
                      data-testid="product-unit-input"
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      placeholder="pcs, hrs, etc."
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="group_name">Group Name (Optional)</Label>
                  <Input
                    id="group_name"
                    data-testid="product-group-name-input"
                    value={formData.group_name}
                    onChange={(e) => setFormData({ ...formData, group_name: e.target.value })}
                    placeholder="e.g., Electrical Components, Office Supplies"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    data-testid="product-description-input"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Optional description"
                    rows={3}
                  />
                </div>
                
                <div className="space-y-3">
                  <Label>Tax Exemptions</Label>
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="gst_exempt"
                        checked={formData.gst_exempt}
                        onCheckedChange={(checked) => setFormData({ ...formData, gst_exempt: checked })}
                      />
                      <Label htmlFor="gst_exempt" className="text-sm font-normal cursor-pointer">
                        GST Exempt
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="pst_exempt"
                        checked={formData.pst_exempt}
                        onCheckedChange={(checked) => setFormData({ ...formData, pst_exempt: checked })}
                      />
                      <Label htmlFor="pst_exempt" className="text-sm font-normal cursor-pointer">
                        PST Exempt
                      </Label>
                    </div>
                  </div>
                </div>
                
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" data-testid="save-product-btn">
                    {editingProduct ? 'Update' : 'Create'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      <p className="text-sm text-gray-600">
        💡 Not downloading? Check your browser's downloads (press <kbd className="px-2 py-1 bg-gray-100 border rounded">Ctrl+J</kbd>) or use this <a href={`${API}/products/export`} download="products_export.xlsx" className="text-blue-600 hover:underline">direct link</a>
      </p>

      <Tabs defaultValue="products" className="space-y-4">
        <TabsList>
          <TabsTrigger value="products">All Products & Services</TabsTrigger>
          <TabsTrigger value="groups">Legacy Groups</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>All Products & Services ({filteredProducts.length})</CardTitle>
              </div>
              <div className="mt-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <Input
                    placeholder="Search products by name, description, type, or price..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                    data-testid="search-products-input"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {products.length === 0 ? (
                <div className="text-center py-8" data-testid="no-products-message">
                  <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No products or services yet</h3>
                  <p className="text-gray-500 mb-4">Get started by adding your first product or service, or upload from Excel.</p>
                  <div className="flex justify-center space-x-2">
                    <Button onClick={() => { resetForm(); setIsDialogOpen(true); }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Product/Service
                    </Button>
                    <Button variant="outline" onClick={() => setIsUploadDialogOpen(true)}>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload Excel
                    </Button>
                  </div>
                </div>
              ) : (
                <Table data-testid="products-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Tax Code</TableHead>
                      <TableHead>Group</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="w-[100px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProducts.map((product) => (
                      <TableRow key={product.id} data-testid={`product-row-${product.id}`}>
                        <TableCell className="font-medium">{product.name}</TableCell>
                        <TableCell>
                          <Badge variant={product.type === 'product' ? 'default' : 'secondary'}>
                            {product.type === 'product' ? (
                              <Package className="h-3 w-3 mr-1" />
                            ) : (
                              <Wrench className="h-3 w-3 mr-1" />
                            )}
                            {product.type}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatCurrency(product.price)}</TableCell>
                        <TableCell>{product.unit}</TableCell>
                        <TableCell>
                          {product.tax_code ? (
                            <Badge variant="outline">{product.tax_code}</Badge>
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell>
                          {product.group_name ? (
                            <Badge variant="secondary">
                              <Users className="h-3 w-3 mr-1" />
                              {product.group_name}
                            </Badge>
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs truncate">
                          {product.description || '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEdit(product)}
                              data-testid={`edit-product-${product.id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(product.id);
                              }}
                              disabled={deletingId === product.id}
                              data-testid={`delete-product-${product.id}`}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              {deletingId === product.id ? (
                                <span className="h-4 w-4">⏳</span>
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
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
        </TabsContent>

        <TabsContent value="groups" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Legacy Product Groups ({productGroups.length})</CardTitle>
                <Button asChild>
                  <Link to="/product-groups">
                    <Users className="h-4 w-4 mr-2" />
                    Manage Groups
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {productGroups.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No product groups yet</h3>
                  <p className="text-gray-500 mb-4">
                    Product groups are automatically created when you add products with the same group name.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {productGroups.map((group) => (
                    <Card key={group.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="font-semibold text-lg">{group.group_name}</h3>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => deleteGroup(group.group_name)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Products:</span>
                            <span className="font-medium">{group.items ? group.items.length : 0}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Total Price:</span>
                            <span className="font-medium text-green-600">
                              <DollarSign className="h-3 w-3 inline mr-1" />
                              {formatCurrency(group.total_price || 0)}
                            </span>
                          </div>
                        </div>
                        
                        <div className="mt-3 pt-3 border-t">
                          <p className="text-xs text-gray-500">
                            Last updated: {new Date(group.updated_at).toLocaleDateString()}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Custom Delete Confirmation Dialog */}
      {deleteConfirmation && (
        <Dialog open={true} onOpenChange={() => setDeleteConfirmation(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Product?</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-gray-600">
                Are you sure you want to delete <strong>"{deleteConfirmation.name}"</strong>?
              </p>
              <p className="text-sm text-red-600 mt-2">
                This action cannot be undone.
              </p>
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={cancelDelete}>
                Cancel
              </Button>
              <Button 
                variant="destructive" 
                onClick={confirmDelete}
                className="bg-red-600 hover:bg-red-700"
              >
                Delete Product
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default ProductsPage;