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
BACKEND_URL = "https://666c5b23-5096-4e1a-8fa2-f3faed555edc.preview.emergentagent.com"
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
    print("🚀 Starting Swift Invoice Backend Tests")
    print("=" * 50)
    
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
    
    # Summary
    print("\n" + "=" * 50)
    print("📊 TEST SUMMARY")
    print("=" * 50)
    
    passed_tests = 0
    total_tests = len(test_results)
    
    for test_name, result in test_results:
        status = "✅ PASSED" if result else "❌ FAILED"
        print(f"{test_name:<20}: {status}")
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