import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
  Plus, 
  Edit, 
  Trash2, 
  Users, 
  Mail, 
  Phone, 
  MapPin, 
  Building2,
  Search,
  Upload,
  Download,
  Eye,
  Filter
} from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Alphabetical navigation component - now inline instead of fixed
const AlphabeticalNav = ({ onLetterClick, activeLetter }) => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  
  return (
    <Card className="mb-4">
      <CardContent className="pt-4">
        <div className="flex flex-wrap gap-1 justify-center">
          <Button
            size="sm"
            variant={activeLetter === 'ALL' ? 'default' : 'ghost'}
            onClick={() => onLetterClick('ALL')}
            className="h-8 px-2 text-xs"
          >
            All
          </Button>
          {letters.map(letter => (
            <Button
              key={letter}
              size="sm"
              variant={activeLetter === letter ? 'default' : 'ghost'}
              onClick={() => onLetterClick(letter)}
              className="w-8 h-8 p-0 text-xs"
            >
              {letter}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

const ClientsPage = () => {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLetter, setActiveLetter] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    business_name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    country: ''
  });

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    try {
      const response = await fetch(`${API}/clients/search?sort_by=${sortBy}`);
      if (response.ok) {
        const data = await response.json();
        setClients(data);
      } else {
        toast.error('Failed to fetch clients');
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
      toast.error('Error loading clients');
    } finally {
      setLoading(false);
    }
  };

  const searchClients = async (query) => {
    try {
      const response = await fetch(`${API}/clients/search?q=${encodeURIComponent(query)}&sort_by=${sortBy}`);
      if (response.ok) {
        const data = await response.json();
        setClients(data);
      }
    } catch (error) {
      console.error('Error searching clients:', error);
    }
  };

  useEffect(() => {
    if (searchQuery) {
      const debounceTimer = setTimeout(() => {
        searchClients(searchQuery);
      }, 300);
      return () => clearTimeout(debounceTimer);
    } else {
      fetchClients();
    }
  }, [searchQuery, sortBy]);

  // Filter clients by selected letter
  const filteredClients = useMemo(() => {
    if (activeLetter === 'ALL') {
      return clients;
    }
    return clients.filter(client => 
      (client.first_name || client.display_name || '').toUpperCase().startsWith(activeLetter)
    );
  }, [clients, activeLetter]);

  // Group clients alphabetically by FIRST NAME
  const groupedClients = useMemo(() => {
    const groups = {};
    filteredClients.forEach(client => {
      const firstLetter = (client.first_name || client.display_name || 'Unknown').charAt(0).toUpperCase();
      if (!groups[firstLetter]) {
        groups[firstLetter] = [];
      }
      groups[firstLetter].push(client);
    });
    return groups;
  }, [filteredClients]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Basic validation - only first name is required
    if (!formData.first_name.trim()) {
      toast.error('First name is required');
      return;
    }
    
    try {
      const url = editingClient ? `${API}/clients/${editingClient.id}` : `${API}/clients`;
      const method = editingClient ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success(`Client ${editingClient ? 'updated' : 'created'} successfully`);
        setIsDialogOpen(false);
        resetForm();
        fetchClients();
      } else {
        toast.error(`Failed to ${editingClient ? 'update' : 'create'} client`);
      }
    } catch (error) {
      console.error('Error saving client:', error);
      toast.error('Error saving client');
    }
  };

  const handleEdit = (client) => {
    setEditingClient(client);
    setFormData({
      first_name: client.first_name,
      last_name: client.last_name,
      business_name: client.business_name || '',
      email: client.email,
      phone: client.phone || '',
      address: client.address || '',
      city: client.city || '',
      country: client.country || ''
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (clientId) => {
    if (!window.confirm('Are you sure you want to delete this client?')) {
      return;
    }

    try {
      const response = await fetch(`${API}/clients/${clientId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast.success('Client deleted successfully');
        fetchClients();
      } else {
        toast.error('Failed to delete client');
      }
    } catch (error) {
      console.error('Error deleting client:', error);
      toast.error('Error deleting client');
    }
  };

  const resetForm = () => {
    setFormData({
      first_name: '',
      last_name: '',
      business_name: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      country: ''
    });
    setEditingClient(null);
  };

  // Excel upload functions
  const onDrop = async (acceptedFiles) => {
    const file = acceptedFiles[0];
    if (!file) return;

    console.log('Upload started:', file.name, file.size, file.type);
    setUploadingFile(true);
    const uploadFormData = new FormData();
    uploadFormData.append('file', file);

    try {
      console.log('Sending request to:', `${API}/clients/upload-excel`);
      const response = await fetch(`${API}/clients/upload-excel`, {
        method: 'POST',
        body: uploadFormData,
      });
      console.log('Response received:', response.status, response.statusText);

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
        fetchClients();
      } else {
        const error = await response.json();
        const errorMessage = error.detail || 'Failed to upload Excel file';
        
        // Show detailed error message for validation failures
        if (errorMessage.includes('validation errors:')) {
          // Extract and show specific validation errors
          const errors = errorMessage.split('\n').slice(1); // Remove first line
          const displayErrors = errors.slice(0, 10).join('\n'); // Show first 10 errors
          
          toast.error(`Upload failed due to validation errors:\n${displayErrors}${errors.length > 10 ? '\n...and more' : ''}`, { 
            duration: 15000,
            style: { whiteSpace: 'pre-line', maxWidth: '500px' }
          });
          
          // Show all errors in console for debugging
          console.error('All validation errors:', errorMessage);
        } else {
          toast.error(errorMessage);
        }
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      console.error('Error details:', error.message, error.stack);
      toast.error(`Upload error: ${error.message}. Please check browser console for details.`);
    } finally {
      setUploadingFile(false);
    }
  };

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
      const url = `${API}/templates/customers`;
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
        a.download = 'customers_template.xlsx';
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
      const url = `${API}/clients/export`;
      console.log('Downloading existing clients:', url);
      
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
      link.download = `clients_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      
      toast.success('Clients exported successfully - check your Downloads folder');
    } catch (error) {
      console.error('Error exporting clients:', error);
      toast.error('Error exporting clients');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Customers</h1>
        <div className="animate-pulse space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-gray-200 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="clients-page">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Customers</h1>
        <div className="flex space-x-2">
          <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="upload-excel-btn">
                <Upload className="h-4 w-4 mr-2" />
                Upload Excel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Upload Customers from Excel</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="text-sm text-gray-600">
                  Upload an Excel file with your customers. Required columns: First Name, Last Name, Email.
                  Optional: Business, Phone, Address, City, Country.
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
            Download Existing Clients
          </Button>
          
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogTrigger asChild>
          <Button onClick={resetForm} data-testid="add-client-btn">
            <Plus className="h-4 w-4 mr-2" />
            Add Customer
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingClient ? 'Edit Customer' : 'Add New Customer'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200 mb-4">
                  <p className="text-sm text-blue-800">
                    <strong>Quick Add:</strong> You only need to provide basic information to get started. 
                    You can always edit and add more details later.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="first_name">First Name *</Label>
                    <Input
                      id="first_name"
                      data-testid="client-first-name-input"
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                      placeholder="First name"
                      required
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="last_name">Last Name</Label>
                    <Input
                      id="last_name"
                      data-testid="client-last-name-input"
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                      placeholder="Last name (optional)"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="business_name">Business Name</Label>
                  <Input
                    id="business_name"
                    data-testid="client-business-name-input"
                    value={formData.business_name}
                    onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                    placeholder="Company or business name (optional)"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    data-testid="client-email-input"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="client@example.com (optional)"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    data-testid="client-phone-input"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="Phone number"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Textarea
                    id="address"
                    data-testid="client-address-input"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Street address"
                    rows={2}
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input
                      id="city"
                      data-testid="client-city-input"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="City"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <Input
                      id="country"
                      data-testid="client-country-input"
                      value={formData.country}
                      onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                      placeholder="Country"
                    />
                  </div>
                </div>
                
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" data-testid="save-client-btn">
                    {editingClient ? 'Update' : 'Create'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      <p className="text-sm text-gray-600">
        💡 Not downloading? Check your browser's downloads (press <kbd className="px-2 py-1 bg-gray-100 border rounded">Ctrl+J</kbd>) or use this <a href={`${API}/clients/export`} download="clients_export.xlsx" className="text-blue-600 hover:underline">direct link</a>
      </p>

      {/* Search and Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search by name, business, or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-testid="search-clients-input"
                  className="pl-10"
                />
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="border border-gray-300 rounded-md px-3 py-2 text-sm"
              >
                <option value="name">Sort by Name</option>
                <option value="business">Sort by Business</option>
                <option value="recent">Most Recent</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Alphabetical Navigation */}
      <AlphabeticalNav onLetterClick={setActiveLetter} activeLetter={activeLetter} />

      {/* Clients List */}
      <div className="space-y-6">
        {Object.keys(groupedClients).length === 0 ? (
          <Card>
            <CardContent className="text-center py-8" data-testid="no-clients-message">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                {clients.length === 0 ? 'No customers yet' : 'No customers match your search'}
              </h3>
              <p className="text-gray-500 mb-4">
                {clients.length === 0 
                  ? 'Get started by adding your first customer or importing from Excel.' 
                  : 'Try adjusting your search criteria or browse alphabetically.'}
              </p>
              {clients.length === 0 && (
                <div className="flex justify-center space-x-2">
                  <Button onClick={() => { resetForm(); setIsDialogOpen(true); }}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Customer
                  </Button>
                  <Button variant="outline" onClick={() => setIsUploadDialogOpen(true)}>
                    <Upload className="h-4 w-4 mr-2" />
                    Upload Excel
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          Object.keys(groupedClients).sort().map(letter => (
            <Card key={letter}>
              <CardHeader>
                <CardTitle className="text-xl font-bold text-gray-800">
                  {letter} ({groupedClients[letter].length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groupedClients[letter].map((client) => (
                    <div 
                      key={client.id} 
                      className="border rounded-lg p-4 hover:shadow-md transition-shadow bg-white"
                      data-testid={`client-card-${client.id}`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2">
                            <h3 className="font-semibold text-lg text-gray-900">
                              {client.first_name} {client.last_name}
                            </h3>
                            {(!client.email || !client.phone || !client.business_name) && (
                              <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">
                                Incomplete
                              </Badge>
                            )}
                          </div>
                          {client.business_name && (
                            <div className="flex items-center mt-1 text-gray-600">
                              <Building2 className="h-4 w-4 mr-1" />
                              <span className="text-sm font-medium">{client.business_name}</span>
                            </div>
                          )}
                        </div>
                        <div className="flex space-x-1">
                          <Button size="sm" variant="outline" asChild>
                            <Link to={`/clients/${client.id}`} data-testid={`view-client-${client.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEdit(client)}
                            data-testid={`edit-client-${client.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDelete(client.id)}
                            data-testid={`delete-client-${client.id}`}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      
                      <div className="space-y-2 text-sm">
                        {client.email ? (
                          <div className="flex items-center text-gray-600">
                            <Mail className="h-4 w-4 mr-2" />
                            <span>{client.email}</span>
                          </div>
                        ) : (
                          <div className="flex items-center text-gray-400">
                            <Mail className="h-4 w-4 mr-2" />
                            <span className="italic">No email provided</span>
                          </div>
                        )}
                        
                        {client.phone ? (
                          <div className="flex items-center text-gray-600">
                            <Phone className="h-4 w-4 mr-2" />
                            <span>{client.phone}</span>
                          </div>
                        ) : (
                          <div className="flex items-center text-gray-400">
                            <Phone className="h-4 w-4 mr-2" />
                            <span className="italic">No phone provided</span>
                          </div>
                        )}
                        
                        {(client.city || client.country) ? (
                          <div className="flex items-center text-gray-600">
                            <MapPin className="h-4 w-4 mr-2" />
                            <span>{[client.city, client.country].filter(Boolean).join(', ')}</span>
                          </div>
                        ) : (
                          <div className="flex items-center text-gray-400">
                            <MapPin className="h-4 w-4 mr-2" />
                            <span className="italic">No location provided</span>
                          </div>
                        )}
                      </div>
                      
                      <div className="mt-3 pt-3 border-t">
                        <Button size="sm" className="w-full" asChild>
                          <Link to={`/invoices/create?client=${client.id}`}>
                            <Plus className="h-4 w-4 mr-2" />
                            New Invoice
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

export default ClientsPage;