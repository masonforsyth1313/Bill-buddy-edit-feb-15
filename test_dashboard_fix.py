#!/usr/bin/env python3
"""
Test script to verify the dashboard estimates integration fix
"""

import requests
import json

# Backend URL from environment
BACKEND_URL = "https://invoice-manager-177.preview.emergentagent.com"
API_BASE = f"{BACKEND_URL}/api"

def test_dashboard_estimates_integration():
    """Test Dashboard Integration for Estimates"""
    print("🔍 Testing Dashboard Estimates Integration Fix...")
    
    # Test dashboard stats include estimate statistics
    print("  📊 Testing dashboard stats include estimates...")
    try:
        response = requests.get(f"{API_BASE}/dashboard/stats", timeout=10)
        
        if response.status_code == 200:
            stats = response.json()
            print(f"✅ Retrieved dashboard statistics")
            
            # Check for estimate-related fields
            estimate_fields = [
                "total_estimates",
                "draft_estimates_count", 
                "draft_estimates_amount",
                "sent_estimates_count",
                "sent_estimates_amount", 
                "accepted_estimates_count",
                "accepted_estimates_amount",
                "converted_estimates_count",
                "declined_estimates_count",
                "expired_estimates_count"
            ]
            
            missing_fields = []
            for field in estimate_fields:
                if field not in stats:
                    missing_fields.append(field)
                else:
                    print(f"   ✅ {field}: {stats[field]}")
            
            if missing_fields:
                print(f"❌ Missing estimate fields in dashboard: {missing_fields}")
                return False
            else:
                print("✅ All estimate statistics fields present in dashboard")
            
            # Test logical relationships
            total_estimates = stats.get("total_estimates", 0)
            draft_count = stats.get("draft_estimates_count", 0)
            sent_count = stats.get("sent_estimates_count", 0)
            accepted_count = stats.get("accepted_estimates_count", 0)
            converted_count = stats.get("converted_estimates_count", 0)
            declined_count = stats.get("declined_estimates_count", 0)
            expired_count = stats.get("expired_estimates_count", 0)
            
            calculated_total = draft_count + sent_count + accepted_count + converted_count + declined_count + expired_count
            
            print(f"   Total estimates: {total_estimates}")
            print(f"   Sum of status counts: {calculated_total}")
            print(f"   Breakdown: draft={draft_count}, sent={sent_count}, accepted={accepted_count}, converted={converted_count}, declined={declined_count}, expired={expired_count}")
            
            # The totals should match exactly now
            if calculated_total == total_estimates:
                print("✅ Estimate counts are logically consistent")
                return True
            else:
                print("❌ Estimate counts are still inconsistent")
                return False
                
        else:
            print(f"❌ Failed to get dashboard stats: HTTP {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ Error testing dashboard integration: {e}")
        return False

if __name__ == "__main__":
    success = test_dashboard_estimates_integration()
    if success:
        print("🎉 Dashboard estimates integration fix verified successfully!")
    else:
        print("❌ Dashboard estimates integration fix failed!")