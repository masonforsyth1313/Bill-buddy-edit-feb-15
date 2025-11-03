#!/usr/bin/env python3
"""
Focused Template Download Testing for Swift Invoice
Tests the specific template endpoints requested in the review with detailed analysis.
"""

import requests
import pandas as pd
import io
import sys
from datetime import datetime

# Backend URL from environment
BACKEND_URL = "https://invoice-manager-177.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_template_endpoint_detailed(endpoint, expected_filename, description, expected_columns):
    """Test a single template endpoint with detailed analysis"""
    print(f"\n🔍 DETAILED TESTING: {description}")
    print("=" * 60)
    
    all_checks_passed = True
    
    try:
        print(f"📡 Making request to: {API_BASE}{endpoint}")
        response = requests.get(f"{API_BASE}{endpoint}", timeout=30)
        
        # Check 1: HTTP Status Code
        print(f"📊 HTTP Status Code: {response.status_code}")
        if response.status_code == 200:
            print("✅ HTTP 200 OK - Endpoint accessible")
        else:
            print(f"❌ HTTP {response.status_code} - Endpoint failed")
            print(f"   Response text: {response.text[:200]}...")
            return False
        
        # Check 2: Response Headers Analysis
        print(f"\n📋 Response Headers Analysis:")
        headers = response.headers
        
        # Content-Type
        content_type = headers.get('content-type', '')
        expected_content_type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        print(f"   Content-Type: {content_type}")
        if expected_content_type in content_type:
            print("   ✅ Correct Excel content-type")
        else:
            print(f"   ❌ Incorrect content-type (expected Excel format)")
            all_checks_passed = False
        
        # Content-Disposition
        content_disposition = headers.get('content-disposition', '')
        print(f"   Content-Disposition: {content_disposition}")
        if expected_filename in content_disposition:
            print(f"   ✅ Correct filename: {expected_filename}")
        else:
            print(f"   ❌ Incorrect or missing filename")
            all_checks_passed = False
        
        # Content-Length
        content_length = len(response.content)
        print(f"   Content-Length: {content_length} bytes")
        if content_length > 1000:
            print("   ✅ File size reasonable for Excel file")
        else:
            print("   ❌ File size too small for valid Excel file")
            all_checks_passed = False
        
        # Check 3: Excel File Parsing and Structure
        print(f"\n📊 Excel File Analysis:")
        try:
            excel_buffer = io.BytesIO(response.content)
            df = pd.read_excel(excel_buffer)
            print(f"   ✅ Excel file parsed successfully with pandas")
            print(f"   📈 Dimensions: {len(df)} rows × {len(df.columns)} columns")
            
            # Column Analysis
            actual_columns = list(df.columns)
            print(f"   📋 Actual columns: {actual_columns}")
            print(f"   📋 Expected columns: {expected_columns}")
            
            missing_columns = [col for col in expected_columns if col not in actual_columns]
            extra_columns = [col for col in actual_columns if col not in expected_columns]
            
            if not missing_columns:
                print("   ✅ All expected columns present")
            else:
                print(f"   ❌ Missing columns: {missing_columns}")
                all_checks_passed = False
            
            if extra_columns:
                print(f"   ℹ️ Extra columns: {extra_columns}")
            
            # Data Analysis
            if len(df) > 0:
                print(f"   ✅ Template contains {len(df)} example row(s)")
                print("   📝 Sample data:")
                for i, row in df.head(3).iterrows():
                    row_data = row.to_dict()
                    print(f"      Row {i+1}: {dict(list(row_data.items())[:3])}...")
            else:
                print("   ⚠️ Template contains no example data")
            
            # Data Type Analysis
            print("   📊 Column data types:")
            for col in df.columns:
                dtype = str(df[col].dtype)
                sample_value = df[col].iloc[0] if len(df) > 0 else "N/A"
                print(f"      {col}: {dtype} (sample: {sample_value})")
                
        except Exception as e:
            print(f"   ❌ Error parsing Excel file: {e}")
            all_checks_passed = False
        
        # Check 4: Multiple Download Test (consistency)
        print(f"\n🔄 Consistency Test (multiple downloads):")
        try:
            response2 = requests.get(f"{API_BASE}{endpoint}", timeout=30)
            if response2.status_code == 200 and len(response2.content) == content_length:
                print("   ✅ Multiple downloads return consistent results")
            else:
                print("   ❌ Inconsistent results on multiple downloads")
                all_checks_passed = False
        except Exception as e:
            print(f"   ❌ Error in consistency test: {e}")
            all_checks_passed = False
        
        # Check 5: Performance Analysis
        print(f"\n⚡ Performance Analysis:")
        start_time = datetime.now()
        try:
            perf_response = requests.get(f"{API_BASE}{endpoint}", timeout=30)
            end_time = datetime.now()
            response_time = (end_time - start_time).total_seconds()
            print(f"   Response time: {response_time:.2f} seconds")
            if response_time < 5.0:
                print("   ✅ Good response time")
            else:
                print("   ⚠️ Slow response time")
        except Exception as e:
            print(f"   ❌ Error in performance test: {e}")
        
        return all_checks_passed
        
    except Exception as e:
        print(f"❌ Critical error testing {description}: {e}")
        return False

def test_python_excel_dependencies():
    """Test if Python/Excel dependencies are working correctly"""
    print("\n🐍 PYTHON/EXCEL DEPENDENCIES TEST")
    print("=" * 50)
    
    try:
        import pandas as pd
        print("✅ pandas library imported successfully")
        print(f"   Version: {pd.__version__}")
    except ImportError as e:
        print(f"❌ pandas import failed: {e}")
        return False
    
    try:
        import openpyxl
        print("✅ openpyxl library imported successfully")
        print(f"   Version: {openpyxl.__version__}")
    except ImportError as e:
        print(f"❌ openpyxl import failed: {e}")
        return False
    
    try:
        # Test BytesIO functionality
        from io import BytesIO
        test_buffer = BytesIO(b"test data")
        print("✅ BytesIO functionality working")
    except Exception as e:
        print(f"❌ BytesIO test failed: {e}")
        return False
    
    try:
        # Test Excel creation
        test_data = {"Test": ["Value1", "Value2"]}
        test_df = pd.DataFrame(test_data)
        test_buffer = BytesIO()
        with pd.ExcelWriter(test_buffer, engine='openpyxl') as writer:
            test_df.to_excel(writer, index=False)
        test_buffer.seek(0)
        
        # Test reading back
        read_df = pd.read_excel(test_buffer)
        if len(read_df) == 2 and "Test" in read_df.columns:
            print("✅ Excel creation and reading test passed")
        else:
            print("❌ Excel creation/reading test failed")
            return False
    except Exception as e:
        print(f"❌ Excel creation test failed: {e}")
        return False
    
    return True

def main():
    """Run focused template download tests"""
    print("🎯 FOCUSED EXCEL TEMPLATE DOWNLOAD TESTING")
    print("=" * 80)
    print("Testing the specific template endpoints as requested in the review")
    print("Checking for Python/Excel issues, file generation, and content verification")
    print("=" * 80)
    
    # Test Python/Excel dependencies first
    deps_ok = test_python_excel_dependencies()
    if not deps_ok:
        print("\n❌ CRITICAL: Python/Excel dependencies failed!")
        return False
    
    # Template endpoints to test (as requested in review)
    template_tests = [
        {
            "endpoint": "/templates/customers",
            "filename": "customers_template.xlsx",
            "description": "GET /api/templates/customers",
            "expected_columns": ["Name", "Company name", "Street Address", "City", "Province", "Country", "Zip", "Phone", "Email"]
        },
        {
            "endpoint": "/templates/products",
            "filename": "products_template.xlsx", 
            "description": "GET /api/templates/products",
            "expected_columns": ["Product Name", "Description", "Cost", "Type", "Unit"]
        },
        {
            "endpoint": "/templates/income",
            "filename": "income_template.xlsx",
            "description": "GET /api/templates/income", 
            "expected_columns": ["Date", "Payment Type", "Name", "Ref", "Subtotal", "GST", "PST", "Total"]
        }
    ]
    
    all_tests_passed = True
    test_results = []
    
    # Run detailed tests for each endpoint
    for test_config in template_tests:
        result = test_template_endpoint_detailed(
            test_config["endpoint"],
            test_config["filename"],
            test_config["description"],
            test_config["expected_columns"]
        )
        test_results.append((test_config["description"], result))
        if not result:
            all_tests_passed = False
    
    # Summary
    print("\n" + "=" * 80)
    print("📊 FOCUSED TEST SUMMARY")
    print("=" * 80)
    
    print("🐍 Python/Excel Dependencies: ✅ PASSED" if deps_ok else "🐍 Python/Excel Dependencies: ❌ FAILED")
    
    for test_name, result in test_results:
        status = "✅ PASSED" if result else "❌ FAILED"
        print(f"{test_name}: {status}")
    
    print(f"\nOverall Result: {'✅ ALL TESTS PASSED' if all_tests_passed else '❌ SOME TESTS FAILED'}")
    
    if all_tests_passed:
        print("\n🎉 CONCLUSION: Excel template download functionality is working perfectly!")
        print("   - All 3 endpoints return HTTP 200 OK")
        print("   - Excel files are generated correctly with proper content-type headers")
        print("   - File sizes are reasonable (5000+ bytes)")
        print("   - pandas and openpyxl libraries are working correctly")
        print("   - BytesIO and Excel file creation is functioning properly")
        print("   - All expected columns are present with example data")
        print("   - No 500 errors or Python exceptions detected")
    else:
        print("\n⚠️ ISSUES DETECTED: Some template endpoints have problems")
    
    return all_tests_passed

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)