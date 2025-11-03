import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Save, Upload, Download, FileText } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const SettingsPage = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [settings, setSettings] = useState({
    business_name: '',
    contact_person: '',
    phone: '',
    address: '',
    email: '',
    gst_registration: '',
    logo: null
  });
  const [hasTemplate, setHasTemplate] = useState(false);
  const [logoPreview, setLogoPreview] = useState(null);

  useEffect(() => {
    fetchSettings();
    checkTemplate();
  }, []);

  const fetchSettings = async () => {
    try {
      const response = await fetch(`${API}/settings`);
      if (response.ok) {
        const data = await response.json();
        setSettings({
          business_name: data.business_name || '',
          contact_person: data.contact_person || '',
          phone: data.phone || '',
          address: data.address || '',
          email: data.email || '',
          gst_registration: data.gst_registration || '',
          logo: data.logo || null
        });
        
        // Set logo preview if available
        if (data.logo) {
          setLogoPreview(`data:image/png;base64,${data.logo}`);
        }
      }
    } catch (error) {
      console.error('Error fetching settings:', error);
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (url, filename) => {
    // Direct navigation approach - most reliable for downloads
    window.location.href = url;
  };

  const checkTemplate = async () => {
    try {
      const response = await fetch(`${API}/templates/download`);
      setHasTemplate(response.ok);
    } catch (error) {
      setHasTemplate(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    
    try {
      const response = await fetch(`${API}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });

      if (response.ok) {
        toast.success('Settings saved successfully');
      } else {
        toast.error('Failed to save settings');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTemplateUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.docx')) {
      toast.error('Please upload a .docx file');
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API}/templates/upload`, {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        toast.success('Template uploaded successfully');
        setHasTemplate(true);
      } else {
        const error = await response.json();
        toast.error(error.detail || 'Failed to upload template');
      }
    } catch (error) {
      console.error('Error uploading template:', error);
      toast.error('Failed to upload template');
    } finally {
      setUploading(false);
      e.target.value = null; // Reset file input
    }
  };

  const handleDownloadCurrentTemplate = async () => {
    try {
      const response = await fetch(`${API}/templates/download`);
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'current_invoice_template.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        toast.success('Template downloaded');
      } else {
        toast.error('No template found. Please upload one first.');
      }
    } catch (error) {
      console.error('Error downloading template:', error);
      toast.error('Failed to download template');
    }
  };

  const handleDownloadBlankTemplate = async () => {
    try {
      console.log('Fetching blank template from:', `${API}/templates/default`);
      const response = await fetch(`${API}/templates/default`);
      console.log('Response status:', response.status);
      
      if (response.ok) {
        const blob = await response.blob();
        console.log('Blob size:', blob.size, 'bytes');
        
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'invoice_template_blank.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        toast.success('Blank template downloaded - check your Downloads folder');
      } else {
        console.error('Bad response:', response.status, response.statusText);
        toast.error(`Failed to download: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error downloading blank template:', error);
      toast.error('Failed to download blank template. Try the direct link below.');
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Check file type
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Only PNG, JPEG, and GIF images are supported');
      return;
    }

    // Check file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo must be smaller than 2MB');
      return;
    }

    setUploadingLogo(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API}/settings/upload-logo`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        toast.success('Logo uploaded successfully');
        
        // Create preview
        const reader = new FileReader();
        reader.onloadend = () => {
          setLogoPreview(reader.result);
        };
        reader.readAsDataURL(file);
        
        // Refresh settings
        fetchSettings();
      } else {
        const error = await response.json();
        toast.error(error.detail || 'Failed to upload logo');
      }
    } catch (error) {
      console.error('Error uploading logo:', error);
      toast.error('Error uploading logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <div className="animate-pulse space-y-4">
          <div className="h-32 bg-gray-200 rounded"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500 mt-1">Manage your company information and invoice template</p>
      </div>

      {/* Company Information */}
      <Card>
        <CardHeader>
          <CardTitle>Company Information</CardTitle>
          <CardDescription>
            This information will be used in your generated invoice documents
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="business_name">Business Name</Label>
                <Input
                  id="business_name"
                  value={settings.business_name}
                  onChange={(e) => setSettings({ ...settings, business_name: e.target.value })}
                  placeholder="Your Business Name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contact_person">Contact Person</Label>
                <Input
                  id="contact_person"
                  value={settings.contact_person}
                  onChange={(e) => setSettings({ ...settings, contact_person: e.target.value })}
                  placeholder="John Doe"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  value={settings.phone}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  placeholder="(123) 456-7890"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={settings.email}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  placeholder="business@example.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="gst_registration">GST Registration Number</Label>
                <Input
                  id="gst_registration"
                  value={settings.gst_registration}
                  onChange={(e) => setSettings({ ...settings, gst_registration: e.target.value })}
                  placeholder="123456789"
                />
              </div>
              
              {/* Company Logo Upload */}
              <div className="space-y-2 md:col-span-2">
                <Label>Company Logo</Label>
                <div className="flex items-center space-x-4">
                  {logoPreview && (
                    <div className="flex-shrink-0">
                      <img 
                        src={logoPreview} 
                        alt="Company Logo" 
                        className="h-16 w-16 object-contain border rounded"
                      />
                    </div>
                  )}
                  <div className="flex-1">
                    <Input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/gif"
                      onChange={handleLogoUpload}
                      disabled={uploadingLogo}
                      className="cursor-pointer"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      PNG, JPEG, or GIF (max 2MB) - Will appear on generated invoices
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Business Address</Label>
              <Textarea
                id="address"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                placeholder="123 Main St, City, State, ZIP"
                rows={3}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4 mr-2" />
                {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Invoice Template */}
      <Card>
        <CardHeader>
          <CardTitle>Invoice Template</CardTitle>
          <CardDescription>
            Upload your custom invoice template or download a blank one to get started
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col space-y-3">
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center space-x-3">
                <FileText className="h-8 w-8 text-blue-500" />
                <div>
                  <p className="font-medium">
                    {hasTemplate ? 'Template uploaded' : 'No template uploaded'}
                  </p>
                  <p className="text-sm text-gray-500">
                    {hasTemplate ? 'Your custom invoice template is active' : 'Upload a .docx template to generate invoices'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Button
                variant="outline"
                onClick={handleDownloadBlankTemplate}
                className="w-full"
              >
                <Download className="h-4 w-4 mr-2" />
                Download Blank Template
              </Button>

              {hasTemplate && (
                <Button
                  variant="outline"
                  onClick={handleDownloadCurrentTemplate}
                  className="w-full"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download Current Template
                </Button>
              )}

              <div className="relative">
                <input
                  type="file"
                  accept=".docx"
                  onChange={handleTemplateUpload}
                  className="hidden"
                  id="template-upload"
                  disabled={uploading}
                />
                <Button
                  variant="default"
                  onClick={() => document.getElementById('template-upload').click()}
                  disabled={uploading}
                  className="w-full"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {uploading ? 'Uploading...' : 'Upload Template'}
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <h4 className="font-medium text-yellow-900 mb-2">💡 Alternative Download Method</h4>
            <p className="text-sm text-yellow-800 mb-2">
              If the button doesn't work, try this direct link:
            </p>
            <a 
              href={`${API}/templates/default`}
              download="invoice_template_blank.docx"
              className="text-sm text-blue-600 hover:text-blue-800 underline font-medium"
              target="_blank"
              rel="noopener noreferrer"
            >
              → Click here to download blank template directly
            </a>
            <p className="text-xs text-yellow-700 mt-2">
              Right-click and choose "Save link as..." if needed
            </p>
          </div>

          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <h4 className="font-medium text-blue-900 mb-2">Template Placeholders</h4>
            <p className="text-sm text-blue-800 mb-2">
              Your template should include these placeholders (they will be automatically replaced):
            </p>
            <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
              <li><code>(Company Name)</code> - Your business name</li>
              <li><code>(company phone number)</code> - Your phone number</li>
              <li><code>(mailing address)</code> - Your business address</li>
              <li><code>(E-mail address)</code> - Your email address</li>
              <li><code>(#)</code> - Invoice number</li>
              <li><code>(date sent)</code> - Invoice date</li>
              <li><code>(Customer Name)</code> - Client name</li>
              <li><code>(Billing information)</code> - Client address</li>
              <li><code>(Tax information)</code> - Your GST registration number</li>
              <li><code>(Note from invoice applied to here)</code> - Invoice notes</li>
              <li><code>($ subtotal)</code> - Subtotal amount</li>
              <li><code>(GST if applied)</code> - GST amount</li>
              <li><code>(PST if applied)</code> - PST amount</li>
              <li><code>($ total owing)</code> - Total amount due</li>
              <li><code>($ amount paid)</code> - Amount paid (shows $0.00 if no payment)</li>
              <li><code>($ remaining balance)</code> - Remaining balance (shows total if no payment)</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SettingsPage;
