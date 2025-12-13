import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import ProductAutocomplete from '@/components/ui/ProductAutocomplete';
import {
  Plus,
  Edit,
  Trash2,
  Users,
  Package,
  DollarSign,
  Save,
  X,
  Copy,
  Minus
} from 'lucide-react';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ProductGroupsPage = () => {
  const [groups, setGroups] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null); // {id, name}
  const [searchQuery, setSearchQuery] = useState('');
  
  const [formData, setFormData] = useState({
    group_name: '',
    description: '',
    items: []
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [groupsRes, productsRes] = await Promise.all([
        fetch(`${API}/product-groups`),
        fetch(`${API}/products`)
      ]);
      
      if (groupsRes.ok) {
        const groupsData = await groupsRes.json();
        setGroups(Array.isArray(groupsData) ? groupsData : []);
      } else {
        console.warn('Failed to fetch product groups');
        setGroups([]);
      }
      
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(Array.isArray(productsData) ? productsData : []);
      } else {
        console.warn('Failed to fetch products');
        setProducts([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Error loading data');
      setGroups([]);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const url = editingGroup ? `${API}/product-groups/${editingGroup.id}` : `${API}/product-groups`;
      const method = editingGroup ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success(`Group ${editingGroup ? 'updated' : 'created'} successfully`);
        setIsDialogOpen(false);
        resetForm();
        fetchData();
      } else {
        toast.error(`Failed to ${editingGroup ? 'update' : 'create'} group`);
      }
    } catch (error) {
      console.error('Error saving group:', error);
      toast.error('Error saving group');
    }
  };

  const handleEdit = (group) => {
    setEditingGroup(group);
    setFormData({
      group_name: group.group_name,
      description: group.description || '',
      items: [...group.items]
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (groupId) => {
    const groupToDelete = groups.find(g => g.id === groupId);
    const groupName = groupToDelete?.group_name || 'Unknown';
    
    // Show custom confirmation modal
    setDeleteConfirmation({ id: groupId, name: groupName });
  };
  
  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    
    const { id: groupId, name: groupName } = deleteConfirmation;
    setDeleteConfirmation(null); // Close modal
    setDeletingId(groupId);
    toast.info(`Deleting ${groupName}...`);

    try {
      const response = await fetch(`${API}/product-groups/${groupId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success(`✅ ${groupName} deleted successfully`);
        fetchData();
      } else {
        toast.error('Failed to delete product group');
      }
    } catch (error) {
      console.error('Error deleting product group:', error);
      toast.error('Error deleting product group');
    } finally {
      setDeletingId(null);
    }
  };
  
  const cancelDelete = () => {
    setDeleteConfirmation(null);
    toast.info('Delete cancelled');
  };

  const handleDuplicate = (group) => {
    setEditingGroup(null);
    setFormData({
      group_name: `${group.group_name} (Copy)`,
      description: group.description || '',
      items: [...group.items]
    });
    setIsDialogOpen(true);
  };

  const addItemToGroup = () => {
    setFormData({
      ...formData,
      items: [...formData.items, {
        product_id: '',
        product_name: '',
        quantity: 1,
        unit_price: 0,
        total_price: 0
      }]
    });
  };

  const removeItemFromGroup = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: newItems });
  };

  const updateGroupItem = (index, field, value) => {
    const newItems = [...formData.items];
    
    if (field === 'product_id') {
      // Handle both string ID and object (from ProductAutocomplete)
      const productId = typeof value === 'object' ? value.id : value;
      const selectedProduct = products.find(p => p.id === productId);
      console.log('updateGroupItem - productId:', productId);
      console.log('updateGroupItem - selectedProduct:', selectedProduct);
      console.log('updateGroupItem - quantity:', newItems[index].quantity);
      
      if (selectedProduct) {
        newItems[index] = {
          ...newItems[index],
          product_id: productId,
          product_name: selectedProduct.name,
          unit_price: selectedProduct.price,
          total_price: newItems[index].quantity * selectedProduct.price
        };
        console.log('updateGroupItem - newItem:', newItems[index]);
      }
    } else if (field === 'quantity') {
      newItems[index].quantity = parseFloat(value) || 0;
      newItems[index].total_price = newItems[index].quantity * newItems[index].unit_price;
    } else if (field === 'unit_price') {
      newItems[index].unit_price = parseFloat(value) || 0;
      newItems[index].total_price = newItems[index].quantity * newItems[index].unit_price;
    } else {
      newItems[index][field] = value;
    }
    
    setFormData({ ...formData, items: newItems });
  };

  const resetForm = () => {
    setFormData({
      group_name: '',
      description: '',
      items: []
    });
    setEditingGroup(null);
  };

  const calculateGroupTotal = (items) => {
    return items.reduce((sum, item) => sum + (item.total_price || 0), 0);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  // Filter groups based on search query
  const filteredGroups = groups.filter(group => {
    if (!searchQuery.trim()) return true;
    
    const query = searchQuery.toLowerCase();
    const groupName = group.group_name?.toLowerCase() || '';
    const description = group.description?.toLowerCase() || '';
    
    // Search in group name and description
    if (groupName.includes(query) || description.includes(query)) {
      return true;
    }
    
    // Search in items within the group
    const hasMatchingItem = group.items?.some(item => {
      const productName = item.product_name?.toLowerCase() || '';
      return productName.includes(query);
    });
    
    return hasMatchingItem;
  });

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Product Groups</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="product-groups-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Product Groups</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm} data-testid="add-group-btn">
              <Plus className="h-4 w-4 mr-2" />
              Create Group
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[800px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingGroup ? 'Edit Product Group' : 'Create New Product Group'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="group_name">Group Name *</Label>
                  <Input
                    id="group_name"
                    data-testid="group-name-input"
                    value={formData.group_name}
                    onChange={(e) => setFormData({ ...formData, group_name: e.target.value })}
                    placeholder="Enter group name"
                    required
                  />
                </div>
                
                <div className="space-y-2">
                  <Label>Total Price</Label>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(calculateGroupTotal(formData.items))}
                  </div>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  data-testid="group-description-input"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Optional description for this group"
                  rows={2}
                />
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Group Items ({formData.items.length})</h3>
                </div>

                {formData.items.length === 0 ? (
                  <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
                    <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No items in group</h3>
                    <p className="text-gray-500 mb-4">Add products to this group with specific quantities.</p>
                    <Button type="button" onClick={addItemToGroup}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add First Item
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {formData.items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-4 bg-gray-50">
                          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
                            <div className="md:col-span-2">
                              <Label>Product/Service *</Label>
                              <ProductAutocomplete
                                value={item.product_id}
                                onSelect={(productId) => updateGroupItem(index, 'product_id', productId)}
                                placeholder="Search individual products..."
                                excludeGroups={true}
                              />
                            </div>
                            
                            <div>
                              <Label>Quantity</Label>
                              <Input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.quantity}
                                onChange={(e) => updateGroupItem(index, 'quantity', e.target.value)}
                                data-testid={`quantity-${index}`}
                              />
                            </div>
                            
                            <div>
                              <Label>Unit Price</Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unit_price}
                                onChange={(e) => updateGroupItem(index, 'unit_price', e.target.value)}
                                data-testid={`unit-price-${index}`}
                              />
                            </div>
                            
                            <div>
                              <Label>Total</Label>
                              <div className="font-medium text-green-600 py-2">
                                {formatCurrency(item.total_price)}
                              </div>
                            </div>
                            
                            <div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => removeItemFromGroup(index)}
                                data-testid={`remove-item-${index}`}
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    <Button type="button" onClick={addItemToGroup} className="w-full" data-testid="add-item-to-group">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Item
                    </Button>
                  </>
                )}
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" data-testid="save-group-btn">
                  <Save className="h-4 w-4 mr-2" />
                  {editingGroup ? 'Update Group' : 'Create Group'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Search Input */}
      <div className="flex items-center space-x-4">
        <div className="flex-1">
          <Input
            type="text"
            placeholder="Search groups by name, description, or product..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
            data-testid="search-groups-input"
          />
        </div>
        {searchQuery && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchQuery('')}
            data-testid="clear-search-btn"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Groups List */}
      <div className="space-y-4">
        {groups.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No product groups yet</h3>
              <p className="text-gray-500 mb-4">
                Create groups to bundle products together with specific quantities.
              </p>
              <Button onClick={() => { resetForm(); setIsDialogOpen(true); }}>
                <Plus className="h-4 w-4 mr-2" />
                Create First Group
              </Button>
            </CardContent>
          </Card>
        ) : filteredGroups.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No groups found</h3>
              <p className="text-gray-500 mb-4">
                No groups match your search criteria. Try a different search term.
              </p>
              <Button onClick={() => setSearchQuery('')}>
                <X className="h-4 w-4 mr-2" />
                Clear Search
              </Button>
            </CardContent>
          </Card>
        ) : (
          filteredGroups.map((group) => (
            <Card key={group.id} className="hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-xl">{group.group_name}</CardTitle>
                    {group.description && (
                      <p className="text-gray-600 mt-1">{group.description}</p>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="text-right">
                      <div className="text-2xl font-bold text-green-600">
                        {formatCurrency(group.total_price)}
                      </div>
                      <div className="text-sm text-gray-500">
                        {group.items.length} items
                      </div>
                    </div>
                    <div className="flex space-x-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDuplicate(group)}
                        data-testid={`duplicate-group-${group.id}`}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(group)}
                        data-testid={`edit-group-${group.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDelete(group.id)}
                        data-testid={`delete-group-${group.id}`}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {group.items.length === 0 ? (
                  <p className="text-gray-500 italic">No items in this group</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-center">Quantity</TableHead>
                        <TableHead className="text-right">Unit Price</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((item, index) => (
                        <TableRow key={index}>
                          <TableCell className="font-medium">{item.product_name}</TableCell>
                          <TableCell className="text-center">{item.quantity}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.unit_price)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(item.total_price)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
      
      {/* Delete Confirmation Modal */}
      {deleteConfirmation && (
        <Dialog open={true} onOpenChange={() => setDeleteConfirmation(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Product Group</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-gray-600">
                Are you sure you want to delete <strong>&quot;{deleteConfirmation.name}&quot;</strong>?
              </p>
              <p className="text-sm text-red-600 mt-2">
                This will remove the group association from all products. This action cannot be undone.
              </p>
            </div>
            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={cancelDelete}>
                Cancel
              </Button>
              <Button 
                variant="destructive" 
                onClick={confirmDelete}
                disabled={deletingId === deleteConfirmation.id}
              >
                {deletingId === deleteConfirmation.id ? 'Deleting...' : 'Delete'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default ProductGroupsPage;