#!/usr/bin/env python3
"""
Excel Upload Validation Testing for Swift Invoice
Tests the enhanced Excel upload validation functionality as requested in the review.
"""

import requests
import json
import sys
import io
import pandas as pd
from datetime import datetime

# Backend URL from environment
BACKEND_URL = "https://invoice-manager-177.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_template_downloads():
    """Test 1: Template and Upload Alignment - Download templates and verify structure"""
    print("🔍 Testing Template Downloads and Structure...")
    
    all_passed = True
    templates = [
        {
            "endpoint": "/templates/customers",
            "filename": "customers_template.xlsx",
            "expected_columns": ["First Name", "Last Name", "Email", "Business", "Phone", "Address", "City", "Province", "Country", "Zip"],
            "description": "Customers template"
        },
        {
            "endpoint": "/templates/products", 
            "filename": "products_template.xlsx",
            "expected_columns": ["Part Name", "Description", "Cost", "Tax Code", "Type", "Unit"],
            "description": "Products template"
        },
        {
            "endpoint": "/templates/income",
            "filename": "income_template.xlsx", 
            "expected_columns": ["Date", "Payment Type", "Name", "Ref", "Subtotal", "GST", "PST", "Total"],
            "description": "Income template"
        }
    ]
    
    for template in templates:
        print(f"  📋 Testing {template['description']}...")
        try:
            response = requests.get(f"{API_BASE}{template['endpoint']}", timeout=10)
            
            if response.status_code == 200:
                print(f"✅ {template['description']} download successful")
                print(f"   Status: HTTP {response.status_code}")
                print(f"   Content-Type: {response.headers.get('content-type', 'N/A')}")
                print(f"   Content-Length: {len(response.content)} bytes")
                
                # Verify content type
                expected_content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                actual_content_type = response.headers.get('content-type', '')
                if expected_content_type in actual_content_type:
                    print("✅ Correct Excel content-type header")
                else:
                    print(f"❌ Incorrect content-type: expected Excel, got {actual_content_type}")
                    all_passed = False
                
                # Verify filename in headers
                content_disposition = response.headers.get('content-disposition', '')
                if template['filename'] in content_disposition:
                    print(f"✅ Correct filename in headers: {template['filename']}")
                else:
                    print(f"❌ Incorrect filename in headers: {content_disposition}")
                    all_passed = False
                
                # Try to parse Excel content and verify columns
                try:
                    df = pd.read_excel(io.BytesIO(response.content))
                    actual_columns = list(df.columns)
                    print(f"   Template columns: {actual_columns}")
                    
                    # Check if all expected columns are present
                    missing_columns = [col for col in template['expected_columns'] if col not in actual_columns]
                    extra_columns = [col for col in actual_columns if col not in template['expected_columns']]
                    
                    if not missing_columns:
                        print("✅ All expected columns present in template")
                    else:
                        print(f"❌ Missing columns in template: {missing_columns}")
                        all_passed = False
                    
                    if extra_columns:
                        print(f"ℹ️ Extra columns in template: {extra_columns}")
                    
                    # Check if template has example data
                    if len(df) > 0:
                        print(f"✅ Template includes {len(df)} example rows")
                        # Show first example row
                        first_row = df.iloc[0].to_dict()
                        print(f"   Example data: {dict(list(first_row.items())[:3])}...")
                    else:
                        print("⚠️ Template has no example data")
                        
                except Exception as e:
                    print(f"❌ Failed to parse Excel template: {e}")
                    all_passed = False
                    
            else:
                print(f"❌ {template['description']} download failed: HTTP {response.status_code}")
                print(f"   Response: {response.text[:200]}...")
                all_passed = False
                
        except Exception as e:
            print(f"❌ Error testing {template['description']}: {e}")
            all_passed = False
    
    return all_passed

def create_test_excel_file(data, filename):
    """Helper function to create Excel files for testing"""
    df = pd.DataFrame(data)
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Sheet1')
    output.seek(0)
    return output

def test_customers_upload_validation():
    """Test 3: Customers Upload Validation"""
    print("\n🔍 Testing Customers Upload Validation...")
    
    all_passed = True
    
    # Test 1: Valid data upload
    print("  📝 Test 1: Valid customers data upload...")
    try:
        # Generate unique emails to avoid conflicts
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        valid_data = [
            {
                "First Name": "John",
                "Last Name": "Smith", 
                "Email": f"john.smith.{timestamp}@example.com",
                "Business": "Smith Corp",
                "Phone": "555-0101",
                "Address": "123 Main St",
                "City": "Toronto",
                "Province": "ON",
                "Country": "Canada",
                "Zip": "M1A 1A1"
            },
            {
                "First Name": "Jane",
                "Last Name": "Doe",
                "Email": f"jane.doe.{timestamp}@example.com", 
                "Business": "Doe Industries",
                "Phone": "555-0102",
                "Address": "456 Oak Ave",
                "City": "Vancouver",
                "Province": "BC", 
                "Country": "Canada",
                "Zip": "V1A 1A1"
            }
        ]
        
        excel_file = create_test_excel_file(valid_data, "valid_customers.xlsx")
        files = {'file': ('valid_customers.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 200:
            result = response.json()
            print("✅ Valid customers upload successful")
            print(f"   Message: {result.get('message', 'N/A')}")
            print(f"   Clients created: {len(result.get('clients', []))}")
            
            if 'warnings' in result:
                print(f"   Warnings: {result['warnings']}")
            
        else:
            print(f"❌ Valid customers upload failed: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing valid customers upload: {e}")
        all_passed = False
    
    # Test 2: Missing required columns
    print("  📝 Test 2: Missing required columns...")
    try:
        invalid_data = [
            {
                "Name": "John Smith",  # Wrong column name
                "Email": "john@example.com"
                # Missing Last Name
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "missing_columns.xlsx")
        files = {'file': ('missing_columns.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Missing columns properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check if error mentions missing columns
            if "Missing required columns" in error_detail:
                print("✅ Error message mentions missing required columns")
            else:
                print("❌ Error message doesn't mention missing columns")
                all_passed = False
                
        else:
            print(f"❌ Missing columns should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing missing columns: {e}")
        all_passed = False
    
    # Test 3: Missing required field data
    print("  📝 Test 3: Missing required field data...")
    try:
        invalid_data = [
            {
                "First Name": "",  # Empty required field
                "Last Name": "Smith",
                "Email": "john@example.com"
            },
            {
                "First Name": "Jane",
                "Last Name": "",  # Empty required field
                "Email": "jane@example.com"
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "missing_data.xlsx")
        files = {'file': ('missing_data.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Missing required data properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check for row-specific error messages
            if "Row" in error_detail and "required" in error_detail:
                print("✅ Error includes row numbers and field requirements")
            else:
                print("❌ Error doesn't include helpful row-level details")
                all_passed = False
                
        else:
            print(f"❌ Missing data should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing missing data: {e}")
        all_passed = False
    
    # Test 4: Invalid email addresses
    print("  📝 Test 4: Invalid email addresses...")
    try:
        invalid_data = [
            {
                "First Name": "John",
                "Last Name": "Smith",
                "Email": "invalid-email"  # Invalid email format
            },
            {
                "First Name": "Jane", 
                "Last Name": "Doe",
                "Email": "another@invalid"  # Invalid email format
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "invalid_emails.xlsx")
        files = {'file': ('invalid_emails.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Invalid emails properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check for email validation messages
            if "email" in error_detail.lower() and "valid" in error_detail.lower():
                print("✅ Error mentions email validation")
            else:
                print("❌ Error doesn't mention email validation")
                all_passed = False
                
        else:
            print(f"❌ Invalid emails should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing invalid emails: {e}")
        all_passed = False
    
    # Test 5: Empty rows (should be ignored)
    print("  📝 Test 5: Empty rows handling...")
    try:
        # Generate unique emails to avoid conflicts
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        mixed_data = [
            {
                "First Name": "John",
                "Last Name": "Smith", 
                "Email": f"john.{timestamp}@example.com"
            },
            {
                "First Name": "",
                "Last Name": "",
                "Email": ""  # Empty row
            },
            {
                "First Name": "Jane",
                "Last Name": "Doe",
                "Email": f"jane.{timestamp}@example.com"
            }
        ]
        
        excel_file = create_test_excel_file(mixed_data, "with_empty_rows.xlsx")
        files = {'file': ('with_empty_rows.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 200:
            result = response.json()
            clients_created = len(result.get('clients', []))
            print(f"✅ Empty rows handled correctly, created {clients_created} clients")
            
            # Should create 2 clients (ignoring the empty row)
            if clients_created == 2:
                print("✅ Empty rows properly ignored")
            else:
                print(f"❌ Expected 2 clients, got {clients_created}")
                all_passed = False
                
        else:
            print(f"❌ Empty rows handling failed: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing empty rows: {e}")
        all_passed = False
    
    return all_passed

def test_products_upload_validation():
    """Test 4: Products Upload Validation"""
    print("\n🔍 Testing Products Upload Validation...")
    
    all_passed = True
    
    # Test 1: Valid products data upload
    print("  📝 Test 1: Valid products data upload...")
    try:
        # Generate unique names to avoid conflicts
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        valid_data = [
            {
                "Part Name": f"Test Widget Pro {timestamp}",
                "Cost": 25.99,
                "Tax Code": "TAXABLE",
                "Description": "Professional testing widget",
                "Type": "product",
                "Unit": "pcs"
            },
            {
                "Part Name": f"Consulting Service {timestamp}",
                "Cost": 150.00,
                "Tax Code": "NON-TAXABLE", 
                "Description": "Professional consulting",
                "Type": "service",
                "Unit": "hrs"
            }
        ]
        
        excel_file = create_test_excel_file(valid_data, "valid_products.xlsx")
        files = {'file': ('valid_products.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/products/upload-excel", files=files, timeout=15)
        
        if response.status_code == 200:
            result = response.json()
            print("✅ Valid products upload successful")
            print(f"   Message: {result.get('message', 'N/A')}")
            print(f"   Products created: {len(result.get('products', []))}")
            
        else:
            print(f"❌ Valid products upload failed: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing valid products upload: {e}")
        all_passed = False
    
    # Test 2: Missing required columns
    print("  📝 Test 2: Missing required columns...")
    try:
        invalid_data = [
            {
                "Product Name": "Test Widget",  # Wrong column name (should be "Part Name")
                "Price": 25.99  # Wrong column name (should be "Cost")
                # Missing Tax Code
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "missing_product_columns.xlsx")
        files = {'file': ('missing_product_columns.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/products/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Missing product columns properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check for specific required columns
            required_columns = ["Part Name", "Cost", "Tax Code"]
            for col in required_columns:
                if col in error_detail:
                    print(f"✅ Error mentions missing '{col}' column")
                else:
                    print(f"❌ Error doesn't mention missing '{col}' column")
                    all_passed = False
                    
        else:
            print(f"❌ Missing columns should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing missing product columns: {e}")
        all_passed = False
    
    # Test 3: Invalid cost values
    print("  📝 Test 3: Invalid cost values...")
    try:
        invalid_data = [
            {
                "Part Name": "Widget A",
                "Cost": "invalid",  # Non-numeric cost
                "Tax Code": "TAXABLE"
            },
            {
                "Part Name": "Widget B", 
                "Cost": -10.50,  # Negative cost
                "Tax Code": "TAXABLE"
            },
            {
                "Part Name": "Widget C",
                "Cost": "",  # Empty cost
                "Tax Code": "TAXABLE"
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "invalid_costs.xlsx")
        files = {'file': ('invalid_costs.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/products/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Invalid costs properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check for cost validation messages
            validation_checks = [
                ("valid number", "numeric validation"),
                ("negative", "negative cost validation"),
                ("required", "required field validation")
            ]
            
            for check, description in validation_checks:
                if check in error_detail.lower():
                    print(f"✅ Error includes {description}")
                else:
                    print(f"❌ Error missing {description}")
                    all_passed = False
                    
        else:
            print(f"❌ Invalid costs should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing invalid costs: {e}")
        all_passed = False
    
    # Test 4: Invalid product types
    print("  📝 Test 4: Invalid product types...")
    try:
        invalid_data = [
            {
                "Part Name": "Widget A",
                "Cost": 25.99,
                "Tax Code": "TAXABLE",
                "Type": "invalid_type"  # Should be 'product' or 'service'
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "invalid_types.xlsx")
        files = {'file': ('invalid_types.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/products/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Invalid product types properly rejected")
            print(f"   Error message: {error_detail}")
            
            # Check for type validation
            if "product" in error_detail and "service" in error_detail:
                print("✅ Error mentions valid type options")
            else:
                print("❌ Error doesn't mention valid type options")
                all_passed = False
                
        else:
            print(f"❌ Invalid types should be rejected with 400, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing invalid types: {e}")
        all_passed = False
    
    # Test 5: Duplicate product names
    print("  📝 Test 5: Duplicate product names...")
    try:
        duplicate_data = [
            {
                "Part Name": "Duplicate Widget",
                "Cost": 25.99,
                "Tax Code": "TAXABLE"
            },
            {
                "Part Name": "Duplicate Widget",  # Same name
                "Cost": 30.99,
                "Tax Code": "TAXABLE"
            }
        ]
        
        excel_file = create_test_excel_file(duplicate_data, "duplicate_products.xlsx")
        files = {'file': ('duplicate_products.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/products/upload-excel", files=files, timeout=15)
        
        # This might be a partial success (first created, second rejected) or complete failure
        if response.status_code in [200, 400]:
            if response.status_code == 200:
                result = response.json()
                print("✅ Duplicate handling - partial success")
                print(f"   Products created: {len(result.get('products', []))}")
                if 'warnings' in result:
                    print(f"   Warnings about duplicates: {len(result['warnings'])}")
                    print("✅ Duplicate detection working")
                else:
                    print("❌ No warnings about duplicates")
                    all_passed = False
            else:
                error_detail = response.json().get('detail', '')
                print("✅ Duplicates properly rejected")
                print(f"   Error message: {error_detail}")
                
                if "already exists" in error_detail or "duplicate" in error_detail.lower():
                    print("✅ Error mentions duplicate detection")
                else:
                    print("❌ Error doesn't mention duplicate detection")
                    all_passed = False
        else:
            print(f"❌ Unexpected response for duplicates: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing duplicate products: {e}")
        all_passed = False
    
    return all_passed

def test_response_format_verification():
    """Test 5: Response Format Verification"""
    print("\n🔍 Testing Response Format Verification...")
    
    all_passed = True
    
    # Test 1: Successful upload response format
    print("  📝 Test 1: Successful upload response format...")
    try:
        # Generate unique email to avoid conflicts
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        valid_data = [
            {
                "First Name": "Response",
                "Last Name": "Test",
                "Email": f"response.test.{timestamp}@example.com"
            }
        ]
        
        excel_file = create_test_excel_file(valid_data, "response_test.xlsx")
        files = {'file': ('response_test.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 200:
            result = response.json()
            print("✅ Successful upload response received")
            
            # Check required response fields
            required_fields = ['message', 'clients']
            for field in required_fields:
                if field in result:
                    print(f"✅ Response includes '{field}' field")
                else:
                    print(f"❌ Response missing '{field}' field")
                    all_passed = False
            
            # Check message format
            message = result.get('message', '')
            if 'Successfully imported' in message and 'clients' in message:
                print("✅ Success message format correct")
            else:
                print(f"❌ Success message format incorrect: {message}")
                all_passed = False
            
            # Check clients array
            clients = result.get('clients', [])
            if isinstance(clients, list) and len(clients) > 0:
                print(f"✅ Clients array contains {len(clients)} items")
            else:
                print("❌ Clients array is empty or invalid")
                all_passed = False
                
        else:
            print(f"❌ Expected successful response, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing successful response format: {e}")
        all_passed = False
    
    # Test 2: Partial success response format
    print("  📝 Test 2: Partial success response format...")
    try:
        # Generate unique email to avoid conflicts
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        mixed_data = [
            {
                "First Name": "Valid",
                "Last Name": "User",
                "Email": f"valid.{timestamp}@example.com"
            },
            {
                "First Name": "",  # Invalid - empty required field
                "Last Name": "Invalid",
                "Email": f"invalid.{timestamp}@example.com"
            }
        ]
        
        excel_file = create_test_excel_file(mixed_data, "partial_success.xlsx")
        files = {'file': ('partial_success.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 200:
            result = response.json()
            print("✅ Partial success response received")
            
            # Check for partial success indicators
            expected_fields = ['message', 'clients', 'warnings', 'partial_success']
            for field in expected_fields:
                if field in result:
                    print(f"✅ Response includes '{field}' field")
                else:
                    print(f"❌ Response missing '{field}' field")
                    all_passed = False
            
            # Check warnings array
            warnings = result.get('warnings', [])
            if isinstance(warnings, list) and len(warnings) > 0:
                print(f"✅ Warnings array contains {len(warnings)} items")
                print(f"   Sample warning: {warnings[0][:100]}...")
            else:
                print("❌ Warnings array is empty or invalid")
                all_passed = False
            
            # Check partial_success flag
            if result.get('partial_success') is True:
                print("✅ Partial success flag correctly set")
            else:
                print("❌ Partial success flag not set")
                all_passed = False
                
        else:
            print(f"❌ Expected partial success response, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing partial success response: {e}")
        all_passed = False
    
    # Test 3: Complete failure response format
    print("  📝 Test 3: Complete failure response format...")
    try:
        invalid_data = [
            {
                "First Name": "",  # All invalid
                "Last Name": "",
                "Email": "invalid-email"
            }
        ]
        
        excel_file = create_test_excel_file(invalid_data, "complete_failure.xlsx")
        files = {'file': ('complete_failure.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            result = response.json()
            print("✅ Complete failure response received")
            
            # Check error response format
            if 'detail' in result:
                print("✅ Error response includes 'detail' field")
                
                detail = result['detail']
                if 'validation errors' in detail.lower():
                    print("✅ Error mentions validation errors")
                else:
                    print("❌ Error doesn't mention validation errors")
                    all_passed = False
                
                # Check for row-level error details
                if 'Row' in detail:
                    print("✅ Error includes row-level details")
                else:
                    print("❌ Error missing row-level details")
                    all_passed = False
                    
            else:
                print("❌ Error response missing 'detail' field")
                all_passed = False
                
        else:
            print(f"❌ Expected 400 error response, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing complete failure response: {e}")
        all_passed = False
    
    # Test 4: Clear error messages with actionable guidance
    print("  📝 Test 4: Clear error messages with actionable guidance...")
    try:
        # Test with missing columns to check guidance
        invalid_data = [{"Name": "Test"}]  # Wrong column structure
        
        excel_file = create_test_excel_file(invalid_data, "guidance_test.xlsx")
        files = {'file': ('guidance_test.xlsx', excel_file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        
        response = requests.post(f"{API_BASE}/clients/upload-excel", files=files, timeout=15)
        
        if response.status_code == 400:
            error_detail = response.json().get('detail', '')
            print("✅ Error response received for guidance test")
            
            # Check for actionable guidance
            guidance_indicators = [
                ("download the template", "template download guidance"),
                ("correct format", "format guidance"),
                ("required", "requirement guidance")
            ]
            
            for indicator, description in guidance_indicators:
                if indicator in error_detail.lower():
                    print(f"✅ Error includes {description}")
                else:
                    print(f"❌ Error missing {description}")
                    all_passed = False
                    
        else:
            print(f"❌ Expected error response for guidance test, got: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error testing error message guidance: {e}")
        all_passed = False
    
    return all_passed

def main():
    """Main test execution"""
    print("🚀 Starting Excel Upload Validation Testing...")
    print("=" * 60)
    
    # Track overall results
    test_results = []
    
    # Run all test suites
    test_suites = [
        ("Template Downloads and Structure", test_template_downloads),
        ("Customers Upload Validation", test_customers_upload_validation), 
        ("Products Upload Validation", test_products_upload_validation),
        ("Response Format Verification", test_response_format_verification)
    ]
    
    for suite_name, test_function in test_suites:
        print(f"\n{'='*60}")
        print(f"🧪 Running {suite_name}")
        print(f"{'='*60}")
        
        try:
            result = test_function()
            test_results.append((suite_name, result))
            
            if result:
                print(f"\n✅ {suite_name}: ALL TESTS PASSED")
            else:
                print(f"\n❌ {suite_name}: SOME TESTS FAILED")
                
        except Exception as e:
            print(f"\n💥 {suite_name}: CRITICAL ERROR - {e}")
            test_results.append((suite_name, False))
    
    # Final summary
    print(f"\n{'='*60}")
    print("📊 FINAL TEST SUMMARY")
    print(f"{'='*60}")
    
    passed_count = 0
    total_count = len(test_results)
    
    for suite_name, result in test_results:
        status = "✅ PASSED" if result else "❌ FAILED"
        print(f"{status}: {suite_name}")
        if result:
            passed_count += 1
    
    print(f"\n📈 Overall Results: {passed_count}/{total_count} test suites passed")
    
    if passed_count == total_count:
        print("🎉 ALL EXCEL UPLOAD VALIDATION TESTS PASSED!")
        return True
    else:
        print("⚠️ SOME EXCEL UPLOAD VALIDATION TESTS FAILED!")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)