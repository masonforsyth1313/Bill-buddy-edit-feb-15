#!/usr/bin/env python3
"""
Test script to verify the estimate update fix
"""

import requests
import json

# Backend URL from environment
BACKEND_URL = "https://invoice-manager-177.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_estimate_update_fix():
    """Test the estimate update fix"""
    print("🔍 Testing Estimate Update Fix...")
    
    # Step 1: Get clients and products
    clients_response = requests.get(f"{API_BASE}/clients", timeout=10)
    products_response = requests.get(f"{API_BASE}/products", timeout=10)
    
    if clients_response.status_code != 200 or products_response.status_code != 200:
        print("❌ Cannot get clients or products")
        return False
        
    clients = clients_response.json()
    products = products_response.json()
    
    if len(clients) == 0 or len(products) == 0:
        print("❌ Need at least 1 client and 1 product")
        return False
    
    # Step 2: Create a test estimate
    print("  📝 Creating test estimate...")
    estimate_data = {
        "client_id": clients[0]["id"],
        "items": [
            {
                "product_id": products[0]["id"],
                "product_name": products[0]["name"],
                "description": products[0].get("description", ""),
                "quantity": 1.0,
                "unit_price": products[0]["price"],
                "total": products[0]["price"] * 1.0
            }
        ],
        "issue_date": "2024-01-15",
        "expiry_date": "2024-02-15",
        "notes": "Test estimate for update fix"
    }
    
    response = requests.post(f"{API_BASE}/estimates", json=estimate_data, timeout=10)
    if response.status_code != 200:
        print(f"❌ Failed to create estimate: HTTP {response.status_code}")
        return False
        
    estimate = response.json()
    estimate_id = estimate["id"]
    print(f"✅ Created estimate: {estimate['estimate_number']}")
    
    # Step 3: Test the update with date fields
    print("  ✏️ Testing estimate update with date fields...")
    update_data = {
        "notes": "Updated test estimate notes",
        "expiry_date": "2024-03-15"
    }
    
    response = requests.put(f"{API_BASE}/estimates/{estimate_id}", json=update_data, timeout=10)
    if response.status_code == 200:
        updated_estimate = response.json()
        print(f"✅ Updated estimate successfully")
        print(f"   New notes: {updated_estimate['notes']}")
        print(f"   New expiry date: {updated_estimate['expiry_date']}")
        
        # Verify the changes
        if updated_estimate['notes'] == update_data['notes']:
            print("✅ Notes updated correctly")
        else:
            print("❌ Notes not updated correctly")
            return False
            
        if updated_estimate['expiry_date'] == update_data['expiry_date']:
            print("✅ Expiry date updated correctly")
        else:
            print("❌ Expiry date not updated correctly")
            return False
            
        return True
    else:
        print(f"❌ Failed to update estimate: HTTP {response.status_code}")
        print(f"   Response: {response.text}")
        return False

if __name__ == "__main__":
    success = test_estimate_update_fix()
    if success:
        print("🎉 Estimate update fix verified successfully!")
    else:
        print("❌ Estimate update fix failed!")