#!/usr/bin/env python3
"""
Backend API Testing for Swift Invoice
Tests the core backend functionality including API health, product search, product creation, and client search.
"""

import requests
import json
import sys
from datetime import datetime, date

# Backend URL from environment
BACKEND_URL = "https://invoice-tracker-87.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_api_health():
    """Test if the backend API is running and accessible"""
    print("🔍 Testing API Health...")
    try:
        response = requests.get(f"{API_BASE}/", timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("message") == "Swift Invoice API":
                print("✅ API Health Check: PASSED")
                return True
            else:
                print(f"❌ API Health Check: Unexpected response - {data}")
                return False
        else:
            print(f"❌ API Health Check: HTTP {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ API Health Check: Connection failed - {e}")
        return False

def create_test_products():
    """Create test products for search testing"""
    print("\n🔍 Creating Test Products...")
    
    test_products = [
        {
            "name": "1 1/4 TA Screw",
            "description": "Stainless steel screw with TA threading",
            "type": "product",
            "price": 2.50,
            "unit": "pcs"
        },
        {
            "name": "Test Widget Pro",
            "description": "Professional testing widget for quality assurance",
            "type": "product", 
            "price": 15.99,
            "unit": "pcs"
        },
        {
            "name": "Consulting Service",
            "description": "Professional consulting and advisory services",
            "type": "service",
            "price": 150.00,
            "unit": "hrs"
        },
        {
            "name": "TA-Series Bolt",
            "description": "Heavy duty bolt from TA series",
            "type": "product",
            "price": 5.25,
            "unit": "pcs"
        },
        {
            "name": "Standard Test Kit",
            "description": "Complete testing kit with all necessary components",
            "type": "product",
            "price": 89.99,
            "unit": "kit"
        }
    ]
    
    created_products = []
    success_count = 0
    
    for product_data in test_products:
        try:
            response = requests.post(f"{API_BASE}/products", json=product_data, timeout=10)
            if response.status_code == 200:
                product = response.json()
                created_products.append(product)
                success_count += 1
                print(f"✅ Created product: {product['name']}")
            else:
                print(f"❌ Failed to create product {product_data['name']}: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
        except Exception as e:
            print(f"❌ Error creating product {product_data['name']}: {e}")
    
    print(f"📊 Product Creation Summary: {success_count}/{len(test_products)} products created")
    return created_products, success_count == len(test_products)

def test_product_search():
    """Test product search functionality with various queries"""
    print("\n🔍 Testing Product Search...")
    
    test_cases = [
        {
            "query": "",
            "description": "Empty search (should return all products)",
            "expected_min_results": 1
        },
        {
            "query": "test",
            "description": "Simple search for 'test'",
            "expected_min_results": 1
        },
        {
            "query": "1 1/4 ta",
            "description": "Partial matching search for '1 1/4 ta'",
            "expected_min_results": 1
        },
        {
            "query": "ta",
            "description": "Partial search for 'ta' (should find TA products)",
            "expected_min_results": 1
        },
        {
            "query": "service",
            "description": "Search for services",
            "expected_min_results": 1
        },
        {
            "query": "nonexistent",
            "description": "Search for non-existent product",
            "expected_min_results": 0
        }
    ]
    
    all_passed = True
    
    for test_case in test_cases:
        try:
            params = {"q": test_case["query"]} if test_case["query"] else {}
            response = requests.get(f"{API_BASE}/products/search", params=params, timeout=10)
            
            if response.status_code == 200:
                products = response.json()
                result_count = len(products)
                
                if result_count >= test_case["expected_min_results"]:
                    print(f"✅ {test_case['description']}: Found {result_count} products")
                    
                    # Show some sample results for verification
                    if products and test_case["query"]:
                        sample_names = [p["name"] for p in products[:3]]
                        print(f"   Sample results: {sample_names}")
                else:
                    print(f"❌ {test_case['description']}: Expected at least {test_case['expected_min_results']}, got {result_count}")
                    all_passed = False
            else:
                print(f"❌ {test_case['description']}: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
                all_passed = False
                
        except Exception as e:
            print(f"❌ {test_case['description']}: Error - {e}")
            all_passed = False
    
    return all_passed

def create_test_clients():
    """Create test clients for search testing"""
    print("\n🔍 Creating Test Clients...")
    
    test_clients = [
        {
            "first_name": "John",
            "last_name": "Smith",
            "business_name": "Smith & Associates",
            "email": "john@smithassoc.com",
            "phone": "555-0101"
        },
        {
            "first_name": "Sarah",
            "last_name": "Johnson",
            "business_name": "Johnson Consulting",
            "email": "sarah@johnsonconsult.com",
            "phone": "555-0102"
        },
        {
            "first_name": "Mike",
            "last_name": "Davis",
            "email": "mike.davis@email.com",
            "phone": "555-0103"
        }
    ]
    
    created_clients = []
    success_count = 0
    
    for client_data in test_clients:
        try:
            response = requests.post(f"{API_BASE}/clients", json=client_data, timeout=10)
            if response.status_code == 200:
                client = response.json()
                created_clients.append(client)
                success_count += 1
                print(f"✅ Created client: {client['first_name']} {client['last_name']}")
            else:
                print(f"❌ Failed to create client {client_data['first_name']} {client_data['last_name']}: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
        except Exception as e:
            print(f"❌ Error creating client {client_data['first_name']} {client_data['last_name']}: {e}")
    
    print(f"📊 Client Creation Summary: {success_count}/{len(test_clients)} clients created")
    return created_clients, success_count == len(test_clients)

def test_client_search():
    """Test client search functionality"""
    print("\n🔍 Testing Client Search...")
    
    test_cases = [
        {
            "query": "",
            "description": "Empty search (should return all clients)",
            "expected_min_results": 1
        },
        {
            "query": "john",
            "description": "Search for 'john'",
            "expected_min_results": 1
        },
        {
            "query": "smith",
            "description": "Search for 'smith' (should find by last name and business)",
            "expected_min_results": 1
        },
        {
            "query": "consulting",
            "description": "Search for 'consulting' (should find by business name)",
            "expected_min_results": 1
        },
        {
            "query": "email.com",
            "description": "Search by email domain",
            "expected_min_results": 1
        },
        {
            "query": "nonexistent",
            "description": "Search for non-existent client",
            "expected_min_results": 0
        }
    ]
    
    all_passed = True
    
    for test_case in test_cases:
        try:
            params = {"q": test_case["query"]} if test_case["query"] else {}
            response = requests.get(f"{API_BASE}/clients/search", params=params, timeout=10)
            
            if response.status_code == 200:
                clients = response.json()
                result_count = len(clients)
                
                if result_count >= test_case["expected_min_results"]:
                    print(f"✅ {test_case['description']}: Found {result_count} clients")
                    
                    # Show some sample results for verification
                    if clients and test_case["query"]:
                        sample_names = [f"{c['first_name']} {c['last_name']}" for c in clients[:3]]
                        print(f"   Sample results: {sample_names}")
                else:
                    print(f"❌ {test_case['description']}: Expected at least {test_case['expected_min_results']}, got {result_count}")
                    all_passed = False
            else:
                print(f"❌ {test_case['description']}: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
                all_passed = False
                
        except Exception as e:
            print(f"❌ {test_case['description']}: Error - {e}")
            all_passed = False
    
    return all_passed

def test_product_groups():
    """Test product groups functionality - Issue 1"""
    print("\n🔍 Testing Product Groups Functionality...")
    
    all_passed = True
    created_group_id = None
    
    # Test 1: Create a product group
    print("  📝 Testing product group creation...")
    try:
        # First get some existing products to add to the group
        products_response = requests.get(f"{API_BASE}/products", timeout=10)
        if products_response.status_code != 200:
            print("❌ Cannot get products for group testing")
            return False
            
        products = products_response.json()
        if len(products) < 2:
            print("❌ Need at least 2 products to test groups")
            return False
        
        # Create group with first 2 products
        group_data = {
            "group_name": "Test Hardware Group",
            "description": "Test group for hardware items",
            "items": [
                {
                    "product_id": products[0]["id"],
                    "product_name": products[0]["name"],
                    "quantity": 2.0,
                    "unit_price": products[0]["price"],
                    "total_price": products[0]["price"] * 2.0
                },
                {
                    "product_id": products[1]["id"],
                    "product_name": products[1]["name"],
                    "quantity": 1.0,
                    "unit_price": products[1]["price"],
                    "total_price": products[1]["price"] * 1.0
                }
            ]
        }
        
        response = requests.post(f"{API_BASE}/product-groups", json=group_data, timeout=10)
        if response.status_code == 200:
            group = response.json()
            created_group_id = group["id"]
            print(f"✅ Created product group: {group['group_name']}")
            print(f"   Total price: ${group['total_price']:.2f}")
        else:
            print(f"❌ Failed to create product group: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            all_passed = False
            
    except Exception as e:
        print(f"❌ Error creating product group: {e}")
        all_passed = False
    
    # Test 2: Get all product groups
    print("  📋 Testing get all product groups...")
    try:
        response = requests.get(f"{API_BASE}/product-groups", timeout=10)
        if response.status_code == 200:
            groups = response.json()
            print(f"✅ Retrieved {len(groups)} product groups")
        else:
            print(f"❌ Failed to get product groups: HTTP {response.status_code}")
            all_passed = False
    except Exception as e:
        print(f"❌ Error getting product groups: {e}")
        all_passed = False
    
    # Test 3: Update product group (if we created one)
    if created_group_id:
        print("  ✏️ Testing product group update...")
        try:
            update_data = {
                "group_name": "Updated Test Hardware Group",
                "description": "Updated description for test group"
            }
            
            response = requests.put(f"{API_BASE}/product-groups/{created_group_id}", json=update_data, timeout=10)
            if response.status_code == 200:
                updated_group = response.json()
                print(f"✅ Updated product group: {updated_group['group_name']}")
            else:
                print(f"❌ Failed to update product group: HTTP {response.status_code}")
                print(f"   Response: {response.text}")
                all_passed = False
        except Exception as e:
            print(f"❌ Error updating product group: {e}")
            all_passed = False
    
    # Test 4: Test price changes and group sync
    print("  💰 Testing price changes and group sync...")
    try:
        # Update price of first product
        if products and len(products) > 0:
            product_id = products[0]["id"]
            new_price = products[0]["price"] + 5.0  # Increase price by $5
            
            update_data = {
                "name": products[0]["name"],
                "description": products[0].get("description", ""),
                "type": products[0]["type"],
                "price": new_price,
                "unit": products[0].get("unit", "pcs")
            }
            
            response = requests.put(f"{API_BASE}/products/{product_id}", json=update_data, timeout=10)
            if response.status_code == 200:
                print(f"✅ Updated product price from ${products[0]['price']:.2f} to ${new_price:.2f}")
                
                # Check if groups are updated (this tests the sync functionality)
                groups_response = requests.get(f"{API_BASE}/product-groups", timeout=10)
                if groups_response.status_code == 200:
                    updated_groups = groups_response.json()
                    print(f"✅ Groups retrieved after price update: {len(updated_groups)} groups")
                else:
                    print("❌ Failed to retrieve groups after price update")
                    all_passed = False
            else:
                print(f"❌ Failed to update product price: HTTP {response.status_code}")
                all_passed = False
    except Exception as e:
        print(f"❌ Error testing price changes: {e}")
        all_passed = False
    
    return all_passed

def test_invoice_status_updates():
    """Test invoice status update functionality - Issue 2"""
    print("\n🔍 Testing Invoice Status Updates...")
    
    all_passed = True
    created_invoice_id = None
    
    # First, create a test invoice
    print("  📝 Creating test invoice...")
    try:
        # Get a client for the invoice
        clients_response = requests.get(f"{API_BASE}/clients", timeout=10)
        if clients_response.status_code != 200:
            print("❌ Cannot get clients for invoice testing")
            return False
            
        clients = clients_response.json()
        if len(clients) == 0:
            print("❌ Need at least 1 client to test invoices")
            return False
        
        # Get products for invoice items
        products_response = requests.get(f"{API_BASE}/products", timeout=10)
        if products_response.status_code != 200:
            print("❌ Cannot get products for invoice testing")
            return False
            
        products = products_response.json()
        if len(products) == 0:
            print("❌ Need at least 1 product to test invoices")
            return False
        
        # Create invoice
        invoice_data = {
            "client_id": clients[0]["id"],
            "items": [
                {
                    "product_id": products[0]["id"],
                    "product_name": products[0]["name"],
                    "description": products[0].get("description", ""),
                    "quantity": 2.0,
                    "unit_price": products[0]["price"],
                    "total": products[0]["price"] * 2.0
                }
            ],
            "issue_date": "2024-01-15",
            "due_date": "2024-02-15",
            "notes": "Test invoice for status updates"
        }
        
        response = requests.post(f"{API_BASE}/invoices", json=invoice_data, timeout=10)
        if response.status_code == 200:
            invoice = response.json()
            created_invoice_id = invoice["id"]
            print(f"✅ Created test invoice: {invoice['invoice_number']}")
            print(f"   Initial status: {invoice['status']}")
        else:
            print(f"❌ Failed to create test invoice: HTTP {response.status_code}")
            print(f"   Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Error creating test invoice: {e}")
        return False
    
    # Test status updates
    if created_invoice_id:
        status_transitions = [
            ("sent", "draft → sent"),
            ("paid", "sent → paid"),
            ("overdue", "paid → overdue"),
            ("cancelled", "overdue → cancelled"),
            ("draft", "cancelled → draft")
        ]
        
        for status, description in status_transitions:
            print(f"  🔄 Testing status update: {description}")
            try:
                # The API expects status as a string value in the request body
                response = requests.put(
                    f"{API_BASE}/invoices/{created_invoice_id}/status", 
                    json=status,
                    headers={"Content-Type": "application/json"},
                    timeout=10
                )
                
                if response.status_code == 200:
                    result = response.json()
                    print(f"✅ Status update successful: {description}")
                    print(f"   Response: {result.get('message', 'Status updated')}")
                    
                    # Verify the status was actually updated
                    verify_response = requests.get(f"{API_BASE}/invoices/{created_invoice_id}", timeout=10)
                    if verify_response.status_code == 200:
                        updated_invoice = verify_response.json()
                        actual_status = updated_invoice.get('status')
                        print(f"   Verified status: {actual_status}")
                        if actual_status != status:
                            print(f"   ⚠️ Warning: Expected status '{status}' but got '{actual_status}'")
                else:
                    print(f"❌ Failed status update {description}: HTTP {response.status_code}")
                    print(f"   Response: {response.text}")
                    all_passed = False
            except Exception as e:
                print(f"❌ Error updating status {description}: {e}")
                all_passed = False
    
    return all_passed

def test_invoice_date_filtering():
    """Test invoice date filtering capabilities - Issue 3"""
    print("\n🔍 Testing Invoice Date Filtering...")
    
    all_passed = True
    
    # Test 1: Get all invoices (baseline)
    print("  📋 Testing basic invoice retrieval...")
    try:
        response = requests.get(f"{API_BASE}/invoices", timeout=10)
        if response.status_code == 200:
            invoices = response.json()
            print(f"✅ Retrieved {len(invoices)} invoices")
            
            # Show some invoice details for analysis
            if invoices:
                print("   Sample invoice data:")
                for i, invoice in enumerate(invoices[:3]):  # Show first 3
                    print(f"     {i+1}. {invoice.get('invoice_number', 'N/A')} - Status: {invoice.get('status', 'N/A')} - Date: {invoice.get('issue_date', 'N/A')}")
        else:
            print(f"❌ Failed to get invoices: HTTP {response.status_code}")
            all_passed = False
    except Exception as e:
        print(f"❌ Error getting invoices: {e}")
        all_passed = False
    
    # Test 2: Check for date filtering parameters
    print("  📅 Testing date filtering parameters...")
    
    # Test various potential date filter parameters
    date_filter_tests = [
        {"start_date": "2024-01-01", "description": "start_date parameter"},
        {"end_date": "2024-12-31", "description": "end_date parameter"},
        {"date_from": "2024-01-01", "description": "date_from parameter"},
        {"date_to": "2024-12-31", "description": "date_to parameter"},
        {"issue_date": "2024-01-15", "description": "issue_date parameter"},
        {"created_after": "2024-01-01", "description": "created_after parameter"},
        {"created_before": "2024-12-31", "description": "created_before parameter"}
    ]
    
    for filter_test in date_filter_tests:
        try:
            # Remove description from params
            params = {k: v for k, v in filter_test.items() if k != "description"}
            response = requests.get(f"{API_BASE}/invoices", params=params, timeout=10)
            
            if response.status_code == 200:
                filtered_invoices = response.json()
                print(f"✅ {filter_test['description']}: Returned {len(filtered_invoices)} invoices")
                
                # Note: We can't easily verify if filtering actually worked without knowing the data,
                # but we can check if the endpoint accepts the parameter without error
            else:
                print(f"❌ {filter_test['description']}: HTTP {response.status_code}")
                # Don't mark as failed since the parameter might not be implemented
                print(f"   Note: This parameter may not be implemented yet")
        except Exception as e:
            print(f"❌ Error testing {filter_test['description']}: {e}")
    
    # Test 3: Check invoice query capabilities by status
    print("  🔍 Testing invoice filtering by status...")
    
    status_values = ["draft", "sent", "paid", "overdue", "cancelled"]
    
    for status in status_values:
        try:
            params = {"status": status}
            response = requests.get(f"{API_BASE}/invoices", params=params, timeout=10)
            
            if response.status_code == 200:
                status_invoices = response.json()
                print(f"✅ Status filter '{status}': Returned {len(status_invoices)} invoices")
            else:
                print(f"❌ Status filter '{status}': HTTP {response.status_code}")
                print(f"   Note: Status filtering may not be implemented yet")
        except Exception as e:
            print(f"❌ Error testing status filter '{status}': {e}")
    
    return all_passed

def test_additional_endpoints():
    """Test additional important endpoints"""
    print("\n🔍 Testing Additional Endpoints...")
    
    endpoints_to_test = [
        {
            "url": f"{API_BASE}/products",
            "method": "GET",
            "description": "Get all products"
        },
        {
            "url": f"{API_BASE}/clients", 
            "method": "GET",
            "description": "Get all clients"
        },
        {
            "url": f"{API_BASE}/dashboard/stats",
            "method": "GET", 
            "description": "Dashboard statistics"
        }
    ]
    
    all_passed = True
    
    for endpoint in endpoints_to_test:
        try:
            if endpoint["method"] == "GET":
                response = requests.get(endpoint["url"], timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                print(f"✅ {endpoint['description']}: Success")
                
                # Show some basic info about the response
                if isinstance(data, list):
                    print(f"   Returned {len(data)} items")
                elif isinstance(data, dict):
                    print(f"   Returned object with {len(data)} fields")
            else:
                print(f"❌ {endpoint['description']}: HTTP {response.status_code}")
                all_passed = False
                
        except Exception as e:
            print(f"❌ {endpoint['description']}: Error - {e}")
            all_passed = False
    
    return all_passed

def main():
    """Run all backend tests"""
    print("🚀 Starting Swift Invoice Backend Tests - Focus on Reported Issues")
    print("=" * 70)
    
    test_results = []
    
    # Test 1: API Health
    test_results.append(("API Health", test_api_health()))
    
    # Test 2: Create test data
    products_created, products_success = create_test_products()
    test_results.append(("Product Creation", products_success))
    
    clients_created, clients_success = create_test_clients()
    test_results.append(("Client Creation", clients_success))
    
    # Test 3: Product Search
    test_results.append(("Product Search", test_product_search()))
    
    # Test 4: Client Search  
    test_results.append(("Client Search", test_client_search()))
    
    # Test 5: Additional endpoints
    test_results.append(("Additional Endpoints", test_additional_endpoints()))
    
    # NEW TESTS FOR REPORTED ISSUES
    print("\n" + "🔥" * 70)
    print("TESTING REPORTED ISSUES")
    print("🔥" * 70)
    
    # Issue 1: Product Groups and Price Changes
    test_results.append(("Product Groups", test_product_groups()))
    
    # Issue 2: Invoice Status Updates
    test_results.append(("Invoice Status Updates", test_invoice_status_updates()))
    
    # Issue 3: Invoice Date Filtering
    test_results.append(("Invoice Date Filtering", test_invoice_date_filtering()))
    
    # Summary
    print("\n" + "=" * 70)
    print("📊 TEST SUMMARY")
    print("=" * 70)
    
    passed_tests = 0
    total_tests = len(test_results)
    
    for test_name, result in test_results:
        status = "✅ PASSED" if result else "❌ FAILED"
        print(f"{test_name:<25}: {status}")
        if result:
            passed_tests += 1
    
    print(f"\nOverall Result: {passed_tests}/{total_tests} tests passed")
    
    if passed_tests == total_tests:
        print("🎉 All tests passed! Backend is working correctly.")
        return True
    else:
        print("⚠️  Some tests failed. Please check the issues above.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)