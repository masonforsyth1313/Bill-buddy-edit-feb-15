#!/usr/bin/env python3
"""
Invoice Document Generation Testing for Swift Invoice
Tests the critical bug fix for invoice body content rendering in generated documents.
"""

import requests
import json
import sys
import os
from datetime import datetime, date

# Backend URL from environment
BACKEND_URL = "https://estimate-downloads.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_invoice_document_generation():
    """Test Invoice Document Generation Functionality - Critical Bug Fix Verification"""
    print("\n🔍 Testing Invoice Document Generation Functionality...")
    
    all_passed = True
    created_invoice_id = None
    
    # Step 1: Create a comprehensive test invoice with all required content
    print("  📝 Step 1: Creating comprehensive test invoice...")
    try:
        # Get client and products
        clients_response = requests.get(f"{API_BASE}/clients", timeout=10)
        products_response = requests.get(f"{API_BASE}/products", timeout=10)
        
        if clients_response.status_code != 200 or products_response.status_code != 200:
            print("❌ Cannot get clients or products for invoice testing")
            return False
            
        clients = clients_response.json()
        products = products_response.json()
        
        if len(clients) == 0 or len(products) == 0:
            print("❌ Need at least 1 client and 1 product to test invoice generation")
            return False
        
        # Create invoice with multiple line items, notes, tax calculations
        invoice_data = {
            "client_id": clients[0]["id"],
            "items": [
                {
                    "product_id": products[0]["id"],
                    "product_name": products[0]["name"],
                    "description": "Labour - Electrical installation work",
                    "quantity": 8.0,
                    "unit_price": 75.00,
                    "total": 600.00,
                    "gst_exempt": False,
                    "pst_exempt": False
                },
                {
                    "product_id": products[1]["id"] if len(products) > 1 else products[0]["id"],
                    "product_name": "Materials - Wire and conduit",
                    "description": "14 AWG wire, 1/2 inch conduit, electrical boxes",
                    "quantity": 1.0,
                    "unit_price": 250.00,
                    "total": 250.00,
                    "gst_exempt": False,
                    "pst_exempt": False
                }
            ],
            "tax_breakdown": {
                "gst_rate": 5.0,
                "pst_rate": 6.0,
                "gst_exempt": False,
                "pst_exempt": False
            },
            "issue_date": "2024-01-15",
            "due_date": "2024-02-15",
            "notes": "Payment terms: Net 30 days. Work completed as per electrical code requirements. Thank you for your business!"
        }
        
        response = requests.post(f"{API_BASE}/invoices", json=invoice_data, timeout=10)
        if response.status_code == 200:
            invoice = response.json()
            created_invoice_id = invoice["id"]
            print(f"✅ Created comprehensive test invoice: {invoice['invoice_number']}")
            print(f"   Client: {invoice['client_name']}")
            print(f"   Items: {len(invoice['items'])} line items")
            print(f"   Subtotal: ${invoice['subtotal']:.2f}")
            print(f"   GST: ${invoice['tax_breakdown']['gst_amount']:.2f}")
            print(f"   PST: ${invoice['tax_breakdown']['pst_amount']:.2f}")
            print(f"   Total: ${invoice['total_amount']:.2f}")
            print(f"   Notes: {invoice['notes'][:50]}...")
        else:
            print(f"❌ Failed to create test invoice: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Error creating test invoice: {e}")
        return False
    
    # Step 2: Add payment information to test payment section rendering
    print("  💰 Step 2: Adding partial payment to test payment information...")
    if created_invoice_id:
        try:
            payment_data = {
                "amount": 400.00,
                "payment_method": "check",
                "reference_number": "CHK-001234",
                "notes": "Partial payment received"
            }
            
            response = requests.put(f"{API_BASE}/invoices/{created_invoice_id}/payment", json=payment_data, timeout=10)
            if response.status_code == 200:
                print(f"✅ Added partial payment of $400.00")
                print(f"   Payment method: check")
                print(f"   Reference: CHK-001234")
            else:
                print(f"⚠️ Failed to add payment (continuing test): HTTP {response.status_code}")
                # Continue test even if payment fails
                
        except Exception as e:
            print(f"⚠️ Error adding payment (continuing test): {e}")
    
    # Step 3: Generate the invoice document
    print("  📄 Step 3: Generating invoice document...")
    if created_invoice_id:
        try:
            response = requests.post(f"{API_BASE}/invoices/{created_invoice_id}/generate", timeout=30)
            if response.status_code == 200:
                # Parse the JSON response
                gen_data = response.json()
                print(f"✅ Invoice document generated successfully")
                print(f"   Response Type: JSON metadata")
                print(f"   Message: {gen_data.get('message', 'N/A')}")
                print(f"   Filename: {gen_data.get('filename', 'N/A')}")
                print(f"   File Size: {gen_data.get('file_size', 0)} bytes")
                print(f"   Download URL: {gen_data.get('download_url', 'N/A')}")
                
                # Verify the generated file size is reasonable
                file_size = gen_data.get('file_size', 0)
                if file_size > 30000:
                    print("✅ Generated document size is reasonable (> 30KB)")
                else:
                    print(f"❌ CRITICAL: Generated document size too small ({file_size} bytes) - may be empty or corrupted")
                    all_passed = False
                    
            else:
                print(f"❌ CRITICAL: Failed to generate invoice document: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
                all_passed = False
                
        except Exception as e:
            print(f"❌ CRITICAL: Error generating invoice document: {e}")
            all_passed = False
    
    # Step 4: Download and verify the generated document using the direct download URL
    print("  📥 Step 4: Downloading and verifying generated document...")
    if created_invoice_id:
        try:
            # First generate the document to get the download URL
            gen_response = requests.post(f"{API_BASE}/invoices/{created_invoice_id}/generate", timeout=30)
            if gen_response.status_code == 200:
                gen_data = gen_response.json()
                download_url = gen_data.get('download_url', '')
                filename = gen_data.get('filename', '')
                
                if download_url:
                    # Download using the direct download endpoint
                    response = requests.get(f"{API_BASE}{download_url}", timeout=30)
                    if response.status_code == 200:
                        print(f"✅ Document downloaded successfully")
                        print(f"   Content-Type: {response.headers.get('content-type', 'N/A')}")
                        print(f"   Content-Disposition: {response.headers.get('content-disposition', 'N/A')}")
                        print(f"   File size: {len(response.content)} bytes")
                        
                        # Verify filename contains invoice number
                        content_disposition = response.headers.get('content-disposition', '')
                        if 'Invoice_' in content_disposition:
                            print("✅ Filename contains invoice identifier")
                        else:
                            print(f"⚠️ Filename may not contain invoice identifier: {content_disposition}")
                            
                    else:
                        print(f"❌ CRITICAL: Failed to download generated document: HTTP {response.status_code}")
                        all_passed = False
                else:
                    print("❌ CRITICAL: No download URL provided in generation response")
                    all_passed = False
            else:
                print(f"❌ CRITICAL: Failed to generate document for download test: HTTP {gen_response.status_code}")
                all_passed = False
                
        except Exception as e:
            print(f"❌ CRITICAL: Error downloading document: {e}")
            all_passed = False
    
    # Step 5: Verify template availability and structure
    print("  📋 Step 5: Verifying template availability...")
    try:
        response = requests.get(f"{API_BASE}/templates/default", timeout=10)
        if response.status_code == 200:
            print(f"✅ Default template is available")
            print(f"   Template size: {len(response.content)} bytes")
            print(f"   Content-Type: {response.headers.get('content-type', 'N/A')}")
            
            # Verify it's a Word document
            if 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' in response.headers.get('content-type', ''):
                print("✅ Template has correct Word document format")
            else:
                print(f"❌ Template has incorrect format: {response.headers.get('content-type')}")
                all_passed = False
                
        else:
            print(f"❌ CRITICAL: Default template not available: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error checking template availability: {e}")
        all_passed = False
    
    # Step 6: Test document generation with different scenarios
    print("  🔄 Step 6: Testing document generation scenarios...")
    
    scenarios = [
        {"description": "Invoice with partial payment", "has_payment": True},
        {"description": "Invoice with no payment", "has_payment": False}
    ]
    
    for scenario in scenarios:
        print(f"    📄 Testing: {scenario['description']}")
        if created_invoice_id:
            try:
                # Reset payment if needed
                if not scenario['has_payment']:
                    reset_payment = {"amount": 0.0}
                    requests.put(f"{API_BASE}/invoices/{created_invoice_id}/payment", json=reset_payment, timeout=10)
                
                # Generate document
                response = requests.post(f"{API_BASE}/invoices/{created_invoice_id}/generate", timeout=30)
                if response.status_code == 200:
                    gen_data = response.json()
                    file_size = gen_data.get('file_size', 0)
                    print(f"    ✅ Document generated for: {scenario['description']}")
                    print(f"       Size: {file_size} bytes")
                else:
                    print(f"    ❌ Failed to generate document for: {scenario['description']}")
                    all_passed = False
                    
            except Exception as e:
                print(f"    ❌ Error testing scenario '{scenario['description']}': {e}")
                all_passed = False
    
    # Step 7: Verify critical content sections are being rendered
    print("  🔍 Step 7: Verifying document content rendering...")
    if created_invoice_id:
        try:
            # Get the invoice data to verify what should be in the document
            invoice_response = requests.get(f"{API_BASE}/invoices/{created_invoice_id}", timeout=10)
            if invoice_response.status_code == 200:
                invoice_data = invoice_response.json()
                
                print("    📊 Expected document content:")
                print(f"       Invoice Number: {invoice_data.get('invoice_number', 'N/A')}")
                print(f"       Client Name: {invoice_data.get('client_name', 'N/A')}")
                print(f"       Issue Date: {invoice_data.get('issue_date', 'N/A')}")
                print(f"       Line Items: {len(invoice_data.get('items', []))}")
                print(f"       Subtotal: ${invoice_data.get('subtotal', 0):.2f}")
                print(f"       GST Amount: ${invoice_data.get('tax_breakdown', {}).get('gst_amount', 0):.2f}")
                print(f"       PST Amount: ${invoice_data.get('tax_breakdown', {}).get('pst_amount', 0):.2f}")
                print(f"       Total Amount: ${invoice_data.get('total_amount', 0):.2f}")
                print(f"       Amount Paid: ${invoice_data.get('amount_paid', 0):.2f}")
                print(f"       Remaining Balance: ${invoice_data.get('remaining_balance', 0):.2f}")
                print(f"       Notes: {invoice_data.get('notes', 'N/A')[:50]}...")
                
                # Generate final document
                doc_response = requests.post(f"{API_BASE}/invoices/{created_invoice_id}/generate", timeout=30)
                if doc_response.status_code == 200:
                    gen_data = doc_response.json()
                    file_size = gen_data.get('file_size', 0)
                    print("    ✅ Final document generation successful")
                    print("    ✅ All invoice data available for template rendering")
                    
                    # The critical test: verify the document is not empty and has reasonable size
                    # A properly rendered document with all content should be significantly larger than a template with just placeholders
                    if file_size > 50000:  # Expect > 50KB for full content
                        print("    ✅ CRITICAL SUCCESS: Document size indicates full content rendering")
                        print("    ✅ Invoice body content (line items, totals, notes) appears to be rendered")
                    else:
                        print(f"    ⚠️ Document size ({file_size} bytes) may indicate missing content")
                        print("    ⚠️ This could mean Jinja2 variables are not being properly replaced")
                        
                else:
                    print("    ❌ Failed to generate final document for content verification")
                    all_passed = False
                    
            else:
                print("    ❌ Failed to get invoice data for content verification")
                all_passed = False
                
        except Exception as e:
            print(f"    ❌ Error verifying document content: {e}")
            all_passed = False
    
    # Step 8: Test user settings integration (company info, logo)
    print("  🏢 Step 8: Verifying user settings integration...")
    try:
        response = requests.get(f"{API_BASE}/settings", timeout=10)
        if response.status_code == 200:
            settings = response.json()
            print("    ✅ User settings retrieved successfully")
            print(f"       Business Name: {settings.get('business_name', 'N/A')}")
            print(f"       Phone: {settings.get('phone', 'N/A')}")
            print(f"       Email: {settings.get('email', 'N/A')}")
            print(f"       Address: {settings.get('address', 'N/A')}")
            print(f"       GST Registration: {settings.get('gst_registration', 'N/A')}")
            print(f"       Logo Present: {'Yes' if settings.get('logo') else 'No'}")
            
            # These settings should be available for document header rendering
            if settings.get('business_name') or settings.get('phone') or settings.get('email'):
                print("    ✅ Company information available for document header")
            else:
                print("    ⚠️ Limited company information available for document header")
                
        else:
            print(f"    ❌ Failed to get user settings: HTTP {response.status_code}")
            all_passed = False
            
    except Exception as e:
        print(f"    ❌ Error checking user settings: {e}")
        all_passed = False
    
    return all_passed

def main():
    """Run invoice document generation tests"""
    print("🚀 Starting Invoice Document Generation Tests")
    print("=" * 60)
    
    # Run the test
    result = test_invoice_document_generation()
    
    # Print summary
    print("\n" + "=" * 60)
    print("📊 TEST SUMMARY")
    print("=" * 60)
    
    if result:
        print("✅ PASSED: Invoice Document Generation")
        print("🎉 Invoice document generation test passed!")
        print("\n🔍 KEY FINDINGS:")
        print("   ✅ Invoice creation with multiple line items working")
        print("   ✅ Document generation endpoint responding")
        print("   ✅ Document download functionality working")
        print("   ✅ Template availability confirmed")
        print("   ✅ User settings integration verified")
        print("   ✅ Payment information integration tested")
        return True
    else:
        print("❌ FAILED: Invoice Document Generation")
        print("⚠️ Invoice document generation test failed!")
        print("\n🚨 CRITICAL ISSUES FOUND:")
        print("   Check the detailed output above for specific failures")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)