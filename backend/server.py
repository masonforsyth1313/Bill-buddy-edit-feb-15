from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse, FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, date, timedelta
from enum import Enum
import pandas as pd
import io
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml
import base64


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection - Initialize client but don't connect yet
mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
db_name = os.environ.get('DB_NAME', 'swift_invoice')
client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
db = client[db_name]

# Create the main app without a prefix
app = FastAPI(title="Swift Invoice API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Enums
class PaymentStatus(str, Enum):
    DRAFT = "draft"
    SENT = "sent"
    PARTIALLY_PAID = "partially_paid"
    PAID = "paid"
    OVERPAID = "overpaid"
    OVERDUE = "overdue"
    CANCELLED = "cancelled"

class TransactionType(str, Enum):
    PAYMENT = "payment"
    CREDIT = "credit"
    REFUND = "refund"
    CREDIT_APPLIED = "credit_applied"

class EstimateStatus(str, Enum):
    DRAFT = "draft"
    SENT = "sent"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    EXPIRED = "expired"
    CONVERTED = "converted"

class ProductType(str, Enum):
    PRODUCT = "product"
    SERVICE = "service"

# Models
class Client(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    first_name: str
    last_name: Optional[str] = ""
    business_name: Optional[str] = None
    email: Optional[str] = ""
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()
    
    @property 
    def display_name(self) -> str:
        if self.business_name:
            return f"{self.full_name} ({self.business_name})"
        return self.full_name

class ClientCreate(BaseModel):
    first_name: str
    last_name: Optional[str] = ""
    business_name: Optional[str] = None
    email: Optional[str] = ""
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None

class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: Optional[str] = None
    type: ProductType
    price: float
    unit: Optional[str] = "pcs"
    tax_code: Optional[str] = None
    group_name: Optional[str] = None
    gst_exempt: bool = False
    pst_exempt: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)

class ProductCreate(BaseModel):
    name: str
    description: Optional[str] = None
    type: ProductType
    price: float
    unit: Optional[str] = "pcs"
    tax_code: Optional[str] = None
    group_name: Optional[str] = None
    gst_exempt: bool = False
    pst_exempt: bool = False

class GroupItem(BaseModel):
    product_id: str
    product_name: str
    quantity: float = 1.0
    unit_price: float
    total_price: float

class ProductGroup(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    group_name: str
    description: Optional[str] = None
    items: List[GroupItem] = []
    total_price: float = 0.0
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class ProductGroupCreate(BaseModel):
    group_name: str
    description: Optional[str] = None
    items: List[GroupItem] = []

class ProductGroupUpdate(BaseModel):
    group_name: Optional[str] = None
    description: Optional[str] = None
    items: Optional[List[GroupItem]] = None

class PaymentTransaction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    invoice_id: str
    amount: float
    transaction_type: TransactionType = TransactionType.PAYMENT
    payment_method: Optional[str] = "cash"  # cash, check, card, transfer, etc.
    reference_number: Optional[str] = None
    notes: Optional[str] = None
    transaction_date: datetime = Field(default_factory=datetime.utcnow)
    created_at: datetime = Field(default_factory=datetime.utcnow)

class CreditBalance(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_id: str
    total_credit: float = 0.0
    available_credit: float = 0.0  # total_credit - applied_credit
    applied_credit: float = 0.0
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class InvoiceItem(BaseModel):
    product_id: str
    product_name: str
    description: Optional[str] = None
    quantity: float
    unit_price: float
    total: float
    gst_exempt: bool = False
    pst_exempt: bool = False

class TaxSettings(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str = "Default Tax"
    rate: float = 0.0  # Percentage
    is_default: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class TaxBreakdown(BaseModel):
    gst_rate: float = 5.0  # GST rate (%)
    pst_rate: float = 6.0  # PST rate (%)
    gst_amount: float = 0.0
    pst_amount: float = 0.0
    gst_exempt: bool = False
    pst_exempt: bool = False
    total_tax_amount: float = 0.0

class Invoice(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    invoice_number: str
    client_id: str
    client_name: str
    client_email: Optional[str] = None
    client_address: Optional[str] = None
    items: List[InvoiceItem]
    subtotal: float
    tax_breakdown: TaxBreakdown = Field(default_factory=TaxBreakdown)
    total_amount: float
    amount_paid: float = 0.0  # Calculated from transactions
    remaining_balance: float = 0.0  # Calculated: total_amount - amount_paid
    credit_applied: float = 0.0  # Total credits applied to this invoice
    status: PaymentStatus = PaymentStatus.DRAFT
    issue_date: date
    due_date: date
    paid_date: Optional[date] = None  # Date when invoice was fully paid
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class InvoiceSettings(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    next_invoice_number: int = 1000  # Starting invoice number
    invoice_prefix: str = "INV"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class InvoiceCreate(BaseModel):
    client_id: str
    items: List[InvoiceItem]
    tax_breakdown: TaxBreakdown = Field(default_factory=TaxBreakdown)
    issue_date: date
    due_date: Optional[date] = None  # Optional - will auto-calculate to Net 30
    notes: Optional[str] = None

class InvoiceUpdate(BaseModel):
    client_id: Optional[str] = None
    items: Optional[List[InvoiceItem]] = None
    tax_breakdown: Optional[TaxBreakdown] = None
    issue_date: Optional[date] = None
    due_date: Optional[date] = None
    notes: Optional[str] = None
    status: Optional[PaymentStatus] = None

class StatusUpdate(BaseModel):
    status: PaymentStatus

class PaymentRecord(BaseModel):
    amount: float  # Amount being paid
    payment_method: Optional[str] = "cash"
    reference_number: Optional[str] = None
    notes: Optional[str] = None

class CreditApplication(BaseModel):
    credit_amount: float
    notes: Optional[str] = None

class PaymentResponse(BaseModel):
    message: str
    invoice: Invoice
    transaction: PaymentTransaction
    credit_created: Optional[float] = None
    new_credit_balance: Optional[float] = None

# Estimate Models
class Estimate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    estimate_number: str
    client_id: str
    client_name: str
    client_email: Optional[str] = None
    client_address: Optional[str] = None
    items: List[InvoiceItem]  # Reusing InvoiceItem structure
    subtotal: float
    tax_breakdown: TaxBreakdown = Field(default_factory=TaxBreakdown)
    total_amount: float
    status: EstimateStatus = EstimateStatus.DRAFT
    issue_date: date
    expiry_date: date  # Estimates expire after certain period
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    converted_invoice_id: Optional[str] = None  # Track if converted to invoice

class EstimateSettings(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    next_estimate_number: int = 1000  # Starting estimate number
    estimate_prefix: str = "EST"
    default_expiry_days: int = 30  # Estimates expire in 30 days by default
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class EstimateCreate(BaseModel):
    client_id: str
    items: List[InvoiceItem]
    tax_breakdown: TaxBreakdown = Field(default_factory=TaxBreakdown)
    issue_date: date
    expiry_date: Optional[date] = None  # Optional - will auto-calculate based on settings
    notes: Optional[str] = None

class EstimateUpdate(BaseModel):
    client_id: Optional[str] = None
    items: Optional[List[InvoiceItem]] = None
    tax_breakdown: Optional[TaxBreakdown] = None
    issue_date: Optional[date] = None
    expiry_date: Optional[date] = None
    notes: Optional[str] = None
    status: Optional[EstimateStatus] = None

class EstimateStatusUpdate(BaseModel):
    status: EstimateStatus

# Notification Models
class NotificationType(str, Enum):
    ESTIMATE_FOLLOWUP = "estimate_followup"
    ESTIMATE_EXPIRING = "estimate_expiring"
    INVOICE_OVERDUE = "invoice_overdue"
    PAYMENT_RECEIVED = "payment_received"

class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: NotificationType
    title: str
    message: str
    reference_id: str  # ID of the related estimate/invoice
    reference_number: str  # EST-XXXXX or INV-XXXXX
    reference_type: str  # "estimate" or "invoice"
    trigger_date: datetime  # When the notification should appear
    is_read: bool = False
    is_dismissed: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)

# User Settings Models
class UserSettings(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = "default"  # For future multi-user support
    business_name: Optional[str] = None
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    gst_registration: Optional[str] = None
    logo: Optional[str] = None  # Base64 encoded logo image
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class UserSettingsUpdate(BaseModel):
    business_name: Optional[str] = None
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    gst_registration: Optional[str] = None
    logo: Optional[str] = None

# Invoice Template Models
class InvoiceTemplate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = "default"
    filename: str
    file_data: str  # Base64 encoded docx file
    uploaded_at: datetime = Field(default_factory=datetime.utcnow)

# Generated Document Models
class GeneratedDocument(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    invoice_id: str
    invoice_number: str
    filename: str
    file_data: str  # Base64 encoded docx file
    generated_at: datetime = Field(default_factory=datetime.utcnow)

# Payment System Helper Functions
async def calculate_invoice_totals(invoice_id: str) -> dict:
    """Calculate invoice payment totals from transaction history"""
    transactions = await db.payment_transactions.find({"invoice_id": invoice_id}).to_list(1000)
    
    total_paid = 0.0
    credit_applied = 0.0
    
    for transaction in transactions:
        if transaction.get("transaction_type") == "payment":
            total_paid += transaction.get("amount", 0.0)
        elif transaction.get("transaction_type") == "credit_applied":
            credit_applied += transaction.get("amount", 0.0)
    
    return {
        "amount_paid": total_paid,
        "credit_applied": credit_applied,
        "total_received": total_paid + credit_applied
    }

async def update_invoice_payment_status(invoice_id: str):
    """Update invoice payment status based on current totals"""
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        return None
    
    totals = await calculate_invoice_totals(invoice_id)
    total_amount = invoice.get("total_amount", 0.0)
    total_received = totals["total_received"]
    previous_status = invoice.get("status")
    
    # Calculate new status
    if total_received == 0:
        status = "sent"
    elif total_received < total_amount:
        status = "partially_paid"
    elif total_received == total_amount:
        status = "paid"
    elif total_received > total_amount:
        status = "overpaid"
    else:
        status = invoice.get("status", "sent")
    
    # Update invoice (round remaining_balance to 2 decimal places)
    update_data = {
        "amount_paid": round(totals["amount_paid"], 2),
        "credit_applied": round(totals["credit_applied"], 2),
        "remaining_balance": round(max(0, total_amount - total_received), 2),
        "status": status,
        "updated_at": datetime.utcnow()
    }
    
    # Set paid_date when invoice becomes fully paid for the first time
    if status in ["paid", "overpaid"] and previous_status not in ["paid", "overpaid"]:
        update_data["paid_date"] = date.today().isoformat()
    
    await db.invoices.update_one({"id": invoice_id}, {"$set": update_data})
    return await db.invoices.find_one({"id": invoice_id})

async def create_or_update_credit_balance(client_id: str, credit_amount: float):
    """Create or update client credit balance"""
    existing_credit = await db.credit_balances.find_one({"client_id": client_id})
    
    if existing_credit:
        new_total = round(existing_credit.get("total_credit", 0.0) + credit_amount, 2)
        new_available = round(existing_credit.get("available_credit", 0.0) + credit_amount, 2)
        
        await db.credit_balances.update_one(
            {"client_id": client_id},
            {
                "$set": {
                    "total_credit": new_total,
                    "available_credit": new_available,
                    "updated_at": datetime.utcnow()
                }
            }
        )
        return new_available
    else:
        credit_balance = {
            "id": str(uuid.uuid4()),
            "client_id": client_id,
            "total_credit": round(credit_amount, 2),
            "available_credit": round(credit_amount, 2),
            "applied_credit": 0.0,
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow()
        }
        await db.credit_balances.insert_one(credit_balance)
        return round(credit_amount, 2)

# Root endpoint
@api_router.get("/")
async def root():
    return {"message": "Swift Invoice API"}

# Search clients (must come before general /clients endpoint)
@api_router.get("/clients/search")
async def search_clients(q: str = "", sort_by: str = "name"):
    # Search clients by name, business, or email with improved ranking
    if not q:
        # If no query, return all clients sorted by name
        sort_field = "first_name" if sort_by == "name" else sort_by
        clients_raw = await db.clients.find().sort([(sort_field, 1)]).to_list(1000)
    else:
        # Build comprehensive search with ranking
        search_term = q.lower().strip()
        
        # Create aggregation pipeline for better search ranking
        pipeline = [
            {
                "$match": {
                    "$or": [
                        {"first_name": {"$regex": q, "$options": "i"}},
                        {"last_name": {"$regex": q, "$options": "i"}},
                        {"business_name": {"$regex": q, "$options": "i"}},
                        {"email": {"$regex": q, "$options": "i"}},
                        {"name": {"$regex": q, "$options": "i"}}  # Legacy support
                    ]
                }
            },
            {
                "$addFields": {
                    # Calculate search relevance score
                    "relevance_score": {
                        "$sum": [
                            # Exact first name match gets highest score
                            {"$cond": [{"$eq": [{"$toLower": "$first_name"}, search_term]}, 100, 0]},
                            # Exact last name match gets high score  
                            {"$cond": [{"$eq": [{"$toLower": "$last_name"}, search_term]}, 95, 0]},
                            # First name starts with search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$first_name"}, "regex": f"^{search_term}"}}, 50, 0]},
                            # Last name starts with search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$last_name"}, "regex": f"^{search_term}"}}, 45, 0]},
                            # Business name starts with search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$business_name"}, "regex": f"^{search_term}"}}, 40, 0]},
                            # First name contains search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$first_name"}, "regex": search_term}}, 20, 0]},
                            # Last name contains search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$last_name"}, "regex": search_term}}, 15, 0]},
                            # Business name contains search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$business_name"}, "regex": search_term}}, 10, 0]},
                            # Email contains search term
                            {"$cond": [{"$regexMatch": {"input": {"$toLower": "$email"}, "regex": search_term}}, 5, 0]}
                        ]
                    }
                }
            },
            {
                "$sort": {
                    "relevance_score": -1,  # Highest relevance first
                    "first_name": 1,        # Then alphabetical by first name
                    "last_name": 1          # Then alphabetical by last name
                }
            },
            {"$limit": 50}  # Increased limit for better results
        ]
        
        try:
            clients_raw = await db.clients.aggregate(pipeline).to_list(50)
        except Exception as e:
            # Fallback to simple search if aggregation fails
            print(f"Search aggregation failed, using simple search: {e}")
            query = {
                "$or": [
                    {"first_name": {"$regex": q, "$options": "i"}},
                    {"last_name": {"$regex": q, "$options": "i"}},
                    {"business_name": {"$regex": q, "$options": "i"}},
                    {"email": {"$regex": q, "$options": "i"}},
                    {"name": {"$regex": q, "$options": "i"}}  # Legacy support
                ]
            }
            clients_raw = await db.clients.find(query).sort([("first_name", 1), ("last_name", 1)]).limit(50).to_list(50)
    
    # Convert legacy clients to new format
    clients = []
    for client_raw in clients_raw:
        # Handle legacy client format
        if "name" in client_raw and "first_name" not in client_raw:
            name_parts = client_raw["name"].split(" ", 1)
            client_raw["first_name"] = name_parts[0]
            client_raw["last_name"] = name_parts[1] if len(name_parts) > 1 else ""
        
        # Ensure required fields exist
        if "first_name" not in client_raw:
            client_raw["first_name"] = ""
        if "last_name" not in client_raw:
            client_raw["last_name"] = ""
            
        try:
            clients.append(Client(**client_raw))
        except Exception as e:
            print(f"Error processing client {client_raw.get('id', 'unknown')}: {e}")
            continue
    
    return clients

# Client endpoints
@api_router.post("/clients", response_model=Client)
async def create_client(client: ClientCreate):
    client_dict = client.dict()
    client_obj = Client(**client_dict)
    await db.clients.insert_one(client_obj.dict())
    return client_obj

@api_router.get("/clients", response_model=List[Client])
async def get_clients():
    clients = await db.clients.find().sort([("first_name", 1), ("last_name", 1)]).to_list(1000)
    return [Client(**client) for client in clients]

# Export existing data (must be before {id} routes)
@api_router.get("/clients/export")
async def export_clients():
    """Export all clients to Excel format"""
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Get all clients
    clients = await db.clients.find({}).to_list(None)
    
    if not clients:
        raise HTTPException(status_code=404, detail="No clients found to export")
    
    # Prepare data in the same format as the template
    export_data = []
    for client in clients:
        # Combine first and last name for Name column
        full_name = f"{client.get('first_name', '')} {client.get('last_name', '')}".strip()
        
        export_data.append({
            "Name": full_name,
            "Company name": client.get('business_name', ''),
            "Street Address": client.get('address', ''),
            "City": client.get('city', ''),
            "Province": client.get('province', ''),
            "Country": client.get('country', ''),
            "Zip": client.get('postal_code', ''),
            "Phone": client.get('phone', ''),
            "Email": client.get('email', '')
        })
    
    df = pd.DataFrame(export_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Clients', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=clients_export.xlsx"}
    )

@api_router.get("/clients/{client_id}", response_model=Client)
async def get_client(client_id: str):
    client = await db.clients.find_one({"id": client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return Client(**client)

@api_router.put("/clients/{client_id}", response_model=Client)
async def update_client(client_id: str, client_update: ClientCreate):
    existing_client = await db.clients.find_one({"id": client_id})
    if not existing_client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    update_data = client_update.dict()
    await db.clients.update_one({"id": client_id}, {"$set": update_data})
    
    updated_client = await db.clients.find_one({"id": client_id})
    return Client(**updated_client)

@api_router.delete("/clients/{client_id}")
async def delete_client(client_id: str):
    result = await db.clients.delete_one({"id": client_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Client not found")
    return {"message": "Client deleted successfully"}

# Excel Upload for Clients
@api_router.post("/clients/upload-excel")
async def upload_clients_excel(file: UploadFile = File(...)):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Please upload an Excel file (.xlsx or .xls)")
    
    try:
        # Read Excel file
        contents = await file.read()
        df = pd.read_excel(io.BytesIO(contents))
        
        # Remove completely empty rows
        df = df.dropna(how='all')
        
        if df.empty:
            raise HTTPException(status_code=400, detail="Excel file contains no data rows")
        
        # Validate required columns - only Name is required now
        required_columns = ['Name']
        missing_columns = [col for col in required_columns if col not in df.columns]
        if missing_columns:
            raise HTTPException(status_code=400, detail=f"Missing required columns: {missing_columns}. Please download the template to see the correct format.")
        
        # Validation errors tracking
        validation_errors = []
        created_clients = []
        
        # Process clients with validation
        for index, row in df.iterrows():
            row_num = index + 2  # +2 because pandas index starts at 0 and Excel rows start at 1, plus header
            row_errors = []
            
            # Validate required fields are not empty
            name = str(row['Name']).strip() if pd.notna(row['Name']) else ""
            email = str(row['Email']).strip() if pd.notna(row['Email']) and 'Email' in df.columns else ""
            
            if not name:
                row_errors.append(f"Row {row_num}: Name is required")
            
            # Email validation only if email is provided
            if email and ('@' not in email or '.' not in email):
                row_errors.append(f"Row {row_num}: Email '{email}' is not a valid email address")
            
            # Skip this row if there are validation errors
            if row_errors:
                validation_errors.extend(row_errors)
                continue
            
            # Check if client already exists (by email or name) - UPDATE instead of skip
            existing_client = None
            if email:
                existing_client = await db.clients.find_one({"email": email})
            
            # If no email match, try matching by name
            if not existing_client:
                existing_client = await db.clients.find_one({
                    "first_name": name.split()[0] if name.split() else "",
                    "last_name": " ".join(name.split()[1:]) if len(name.split()) > 1 else ""
                })
            
            # Parse name into first and last name
            name_parts = name.split()
            first_name = name_parts[0] if name_parts else ""
            last_name = " ".join(name_parts[1:]) if len(name_parts) > 1 else ""
            
            # Build client data
            client_data = {
                "first_name": first_name,
                "last_name": last_name,
                "display_name": name  # Store full name as display name
            }
            
            # Add email only if provided
            if email:
                client_data["email"] = email
            
            # Handle optional columns with validation using new column names
            if 'Company name' in df.columns and pd.notna(row['Company name']):
                company = str(row['Company name']).strip()
                if company:
                    client_data["business_name"] = company
            
            if 'Phone' in df.columns and pd.notna(row['Phone']):
                phone = str(row['Phone']).strip()
                if phone:
                    client_data["phone"] = phone
            
            if 'Street Address' in df.columns and pd.notna(row['Street Address']):
                address = str(row['Street Address']).strip()
                if address:
                    client_data["address"] = address
                
            if 'City' in df.columns and pd.notna(row['City']):
                city = str(row['City']).strip()
                if city:
                    client_data["city"] = city
            
            if 'Province' in df.columns and pd.notna(row['Province']):
                province = str(row['Province']).strip()
                if province:
                    client_data["province"] = province
                
            if 'Country' in df.columns and pd.notna(row['Country']):
                country = str(row['Country']).strip()
                if country:
                    client_data["country"] = country
            
            if 'Zip' in df.columns and pd.notna(row['Zip']):
                zip_code = str(row['Zip']).strip()
                if zip_code:
                    client_data["postal_code"] = zip_code
            
            try:
                if existing_client:
                    # UPDATE existing client
                    client_data["id"] = existing_client["id"]  # Keep existing ID
                    client_obj = Client(**client_data)
                    await db.clients.update_one(
                        {"id": existing_client["id"]},
                        {"$set": client_obj.dict()}
                    )
                    created_clients.append(client_obj)
                else:
                    # CREATE new client
                    client_obj = Client(**client_data)
                    await db.clients.insert_one(client_obj.dict())
                    created_clients.append(client_obj)
            except Exception as e:
                validation_errors.append(f"Row {row_num}: Error saving client - {str(e)}")
        
        # Return results with validation feedback
        if validation_errors and not created_clients:
            # No clients created, all had errors
            raise HTTPException(
                status_code=400, 
                detail="No clients could be imported due to validation errors:\n" + "\n".join(validation_errors)
            )
        elif validation_errors:
            # Some clients created, some had errors
            return {
                "message": f"Successfully imported {len(created_clients)} clients",
                "clients": created_clients,
                "warnings": validation_errors,
                "partial_success": True
            }
        else:
            # All clients created successfully
            return {
                "message": f"Successfully imported {len(created_clients)} clients",
                "clients": created_clients
            }
    
    except pd.errors.EmptyDataError:
        raise HTTPException(status_code=400, detail="Excel file is empty or corrupted")
    except pd.errors.ParserError:
        raise HTTPException(status_code=400, detail="Could not parse Excel file. Please ensure it's a valid Excel format")
    except HTTPException:
        raise  # Re-raise HTTP exceptions
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing Excel file: {str(e)}")

# Client template download
@api_router.get("/clients/template")
async def download_clients_template():
    from fastapi.responses import StreamingResponse
    
    # Create sample template
    template_data = {
        'First Name': ['John', 'Jane', 'Robert'],
        'Last Name': ['Doe', 'Smith', 'Johnson'],
        'Business': ['Doe Enterprises', 'Smith & Co', 'Johnson LLC'],
        'Email': ['john@doeenterprises.com', 'jane@smithco.com', 'robert@johnsonllc.com'],
        'Phone': ['555-0101', '555-0102', '555-0103'],
        'Address': ['123 Main St', '456 Oak Ave', '789 Pine Rd'],
        'City': ['New York', 'Los Angeles', 'Chicago'],
        'Country': ['USA', 'USA', 'USA']
    }
    
    df = pd.DataFrame(template_data)
    
    # Create Excel file in memory
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Clients')
    
    output.seek(0)
    
    return StreamingResponse(
        io.BytesIO(output.read()),
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={"Content-Disposition": "attachment; filename=clients_template.xlsx"}
    )

# This endpoint is now moved above to avoid path conflicts

# Get client invoices
@api_router.get("/clients/{client_id}/invoices")
async def get_client_invoices(client_id: str):
    # Check and update overdue invoices
    await check_and_update_overdue_invoices()
    
    # Verify client exists
    client = await db.clients.find_one({"id": client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Get all invoices for this client, sorted by date (newest first)
    invoices = await db.invoices.find({"client_id": client_id}).sort("created_at", -1).to_list(1000)
    
    return {
        "client": Client(**client),
        "invoices": [Invoice(**invoice) for invoice in invoices],
        "total_invoices": len(invoices),
        "total_amount": sum(invoice.get("total_amount", 0) for invoice in invoices),
        "paid_amount": sum(invoice.get("total_amount", 0) for invoice in invoices if invoice.get("status") == "paid"),
        "pending_amount": sum(invoice.get("total_amount", 0) for invoice in invoices if invoice.get("status") in ["draft", "sent"]),
        "overdue_amount": sum(invoice.get("total_amount", 0) for invoice in invoices if invoice.get("status") == "overdue")
    }

# Product/Service endpoints
@api_router.post("/products", response_model=Product)
async def create_product(product: ProductCreate):
    product_dict = product.dict()
    product_obj = Product(**product_dict)
    await db.products.insert_one(product_obj.dict())
    
    # Update product groups if this product has a group
    if product_dict.get('group_name'):
        await update_legacy_product_groups()
    
    return product_obj

@api_router.get("/products", response_model=List[Product])
async def get_products():
    products = await db.products.find().to_list(1000)
    return [Product(**product) for product in products]

# Products search for invoice creation (must come before specific product endpoint)
@api_router.get("/products/search")
async def search_products(q: str = "", sort_by: str = "name"):
    results = []
    
    # Search individual products by name or description
    product_query = {}
    if q:
        product_query = {
            "$or": [
                {"name": {"$regex": q, "$options": "i"}},
                {"description": {"$regex": q, "$options": "i"}}
            ]
        }
    
    # Search product groups by group name or description
    group_query = {}
    if q:
        group_query = {
            "$or": [
                {"group_name": {"$regex": q, "$options": "i"}},
                {"description": {"$regex": q, "$options": "i"}}
            ]
        }
    
    # Sort options
    sort_options = {
        "name": [("name", 1)],  # Alphabetical
        "price": [("price", -1)],  # Highest price first
        "recent": [("created_at", -1)]  # Most recent first
    }
    
    sort_criteria = sort_options.get(sort_by, [("name", 1)])
    
    # Fetch individual products
    products = await db.products.find(product_query).sort(sort_criteria).to_list(100)
    for product in products:
        results.append(Product(**product).dict())
    
    # Fetch product groups and format them for the frontend
    groups = await db.product_groups.find(group_query).sort([("group_name", 1)]).to_list(100)
    for group in groups:
        # Format product group to be compatible with product search results
        group_result = {
            "id": group["id"],
            "name": group["group_name"],  # Use group_name as the display name
            "group_name": group["group_name"],  # Keep original field for frontend logic
            "description": group.get("description", ""),
            "price": group["total_price"],  # Use total_price as the price
            "total_price": group["total_price"],  # Keep original field for frontend logic
            "type": "group",  # Mark as group type
            "unit": "group",
            "created_at": group.get("created_at"),
            "updated_at": group.get("updated_at"),
            "items": group.get("items", [])  # Include items for frontend processing
        }
        results.append(group_result)
    
    # Sort all results by name if requested
    if sort_by == "name":
        results.sort(key=lambda x: x.get("name", "").lower())
    elif sort_by == "price":
        results.sort(key=lambda x: x.get("price", 0), reverse=True)
    elif sort_by == "recent":
        results.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    
    # Limit total results
    return results[:100]

# Export existing products (must be before {id} routes)
@api_router.get("/products/export")
async def export_products():
    """Export all products to Excel format"""
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Get all products
    products = await db.products.find({}).to_list(None)
    
    if not products:
        raise HTTPException(status_code=404, detail="No products found to export")
    
    # Prepare data in the SAME format as the upload template
    export_data = []
    for product in products:
        export_data.append({
            "Part Name": product.get('name', ''),  # Changed from "Product Name"
            "Cost": product.get('price', 0),
            "Tax Code": product.get('tax_code', 'G'),  # Added Tax Code
            "Description": product.get('description', ''),
            "Type": product.get('type', 'product'),
            "Unit": product.get('unit', 'each')
        })
    
    df = pd.DataFrame(export_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Products', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=products_export.xlsx"}
    )

@api_router.get("/products/{product_id}", response_model=Product)
async def get_product(product_id: str):
    product = await db.products.find_one({"id": product_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return Product(**product)

@api_router.put("/products/{product_id}", response_model=Product)
async def update_product(product_id: str, product_update: ProductCreate):
    existing_product = await db.products.find_one({"id": product_id})
    if not existing_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    old_price = existing_product["price"]
    update_data = product_update.dict()
    await db.products.update_one({"id": product_id}, {"$set": update_data})
    
    # If price changed, sync with product groups
    if update_data["price"] != old_price:
        await sync_product_group_prices(product_id, update_data["price"])
    
    # Update product groups after modification (legacy)
    await update_legacy_product_groups()
    
    updated_product = await db.products.find_one({"id": product_id})
    return Product(**updated_product)

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Update any groups that contained this product
    await update_legacy_product_groups()
    return {"message": "Product deleted successfully"}

# Excel Upload endpoint
@api_router.post("/products/upload-excel")
async def upload_products_excel(file: UploadFile = File(...)):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Please upload an Excel file (.xlsx or .xls)")
    
    try:
        # Read Excel file
        contents = await file.read()
        df = pd.read_excel(io.BytesIO(contents))
        
        # Remove completely empty rows
        df = df.dropna(how='all')
        
        if df.empty:
            raise HTTPException(status_code=400, detail="Excel file contains no data rows")
        
        # Validate required columns
        required_columns = ['Part Name', 'Cost', 'Tax Code']
        missing_columns = [col for col in required_columns if col not in df.columns]
        if missing_columns:
            raise HTTPException(status_code=400, detail=f"Missing required columns: {missing_columns}. Please download the template to see the correct format.")
        
        # Validation errors tracking
        validation_errors = []
        created_products = []
        
        # Process products with validation
        for index, row in df.iterrows():
            row_num = index + 2  # +2 because pandas index starts at 0 and Excel rows start at 1, plus header
            row_errors = []
            
            # Validate required fields
            part_name = str(row['Part Name']).strip() if pd.notna(row['Part Name']) else ""
            cost = row['Cost'] if pd.notna(row['Cost']) else None
            tax_code = str(row['Tax Code']).strip() if pd.notna(row['Tax Code']) else ""
            
            if not part_name:
                row_errors.append(f"Row {row_num}: Part Name is required")
            
            if cost is None:
                row_errors.append(f"Row {row_num}: Cost is required")
            else:
                try:
                    cost = float(cost)
                    if cost < 0:
                        row_errors.append(f"Row {row_num}: Cost cannot be negative")
                except (ValueError, TypeError):
                    row_errors.append(f"Row {row_num}: Cost must be a valid number (e.g., 25.00)")
            
            if not tax_code:
                row_errors.append(f"Row {row_num}: Tax Code is required")
            
            # Skip this row if there are validation errors
            if row_errors:
                validation_errors.extend(row_errors)
                continue
            
            # Check if product already exists - UPDATE instead of skip
            existing_product = await db.products.find_one({"name": part_name})
            
            # Build product data
            product_data = {
                "name": part_name,
                "price": cost,
                "tax_code": tax_code,
                "type": "product",  # Default to product
                "unit": "pcs"  # Default unit
            }
            
            # Handle optional columns with validation
            if 'Description' in df.columns and pd.notna(row['Description']):
                description = str(row['Description']).strip()
                if description:
                    product_data["description"] = description
            
            if 'Type' in df.columns and pd.notna(row['Type']):
                product_type = str(row['Type']).lower().strip()
                if product_type in ['product', 'service']:
                    product_data["type"] = product_type
                elif product_type:
                    validation_errors.append(f"Row {row_num}: Type must be 'product' or 'service', got '{product_type}'")
                    continue
            
            if 'Unit' in df.columns and pd.notna(row['Unit']):
                unit = str(row['Unit']).strip()
                if unit:
                    product_data["unit"] = unit
            
            try:
                if existing_product:
                    # UPDATE existing product
                    product_data["id"] = existing_product["id"]  # Keep existing ID
                    product_obj = Product(**product_data)
                    await db.products.update_one(
                        {"id": existing_product["id"]},
                        {"$set": product_obj.dict()}
                    )
                    created_products.append(product_obj)
                else:
                    # CREATE new product
                    product_obj = Product(**product_data)
                    await db.products.insert_one(product_obj.dict())
                    created_products.append(product_obj)
            except Exception as e:
                validation_errors.append(f"Row {row_num}: Error saving product - {str(e)}")
        
        # Return results with validation feedback
        if validation_errors and not created_products:
            # No products created, all had errors
            raise HTTPException(
                status_code=400, 
                detail="No products could be imported due to validation errors:\n" + "\n".join(validation_errors)
            )
        elif validation_errors:
            # Some products created, some had errors
            return {
                "message": f"Successfully imported {len(created_products)} products",
                "products": created_products,
                "warnings": validation_errors,
                "partial_success": True
            }
        else:
            # All products created successfully
            return {
                "message": f"Successfully imported {len(created_products)} products",
                "products": created_products
            }
    
    except pd.errors.EmptyDataError:
        raise HTTPException(status_code=400, detail="Excel file is empty or corrupted")
    except pd.errors.ParserError:
        raise HTTPException(status_code=400, detail="Could not parse Excel file. Please ensure it's a valid Excel format")
    except HTTPException:
        raise  # Re-raise HTTP exceptions
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing Excel file: {str(e)}")

# Helper function to calculate group total
def calculate_group_total(items: List[GroupItem]) -> float:
    return sum(item.total_price for item in items)

# Helper function to sync product group prices with updated product prices
async def sync_product_group_prices(updated_product_id: str, new_price: float):
    # Find all product groups that contain this product
    groups = await db.product_groups.find().to_list(1000)
    
    for group in groups:
        updated = False
        for item in group.get("items", []):
            if item.get("product_id") == updated_product_id:
                # Update the item's unit price and total price
                item["unit_price"] = new_price
                item["total_price"] = item["quantity"] * new_price
                updated = True
        
        if updated:
            # Recalculate total group price
            new_total = sum(item["total_price"] for item in group.get("items", []))
            
            # Update the group in database
            await db.product_groups.update_one(
                {"id": group["id"]},
                {
                    "$set": {
                        "items": group["items"],
                        "total_price": new_total,
                        "updated_at": datetime.utcnow()
                    }
                }
            )

# Helper function to update legacy product groups (for backwards compatibility)
async def update_legacy_product_groups():
    # Get all products with group names (legacy approach)
    products = await db.products.find({"group_name": {"$ne": None}}).to_list(1000)
    
    # Group products by group_name
    legacy_groups = {}
    for product in products:
        group_name = product["group_name"]
        if group_name not in legacy_groups:
            legacy_groups[group_name] = []
        legacy_groups[group_name].append(product)
    
    # Convert legacy groups to new format
    for group_name, group_products in legacy_groups.items():
        # Check if group already exists in new format
        existing_group = await db.product_groups.find_one({"group_name": group_name})
        
        if not existing_group:
            # Create new format group from legacy products
            items = []
            for product in group_products:
                items.append(GroupItem(
                    product_id=product["id"],
                    product_name=product["name"],
                    quantity=1.0,
                    unit_price=product["price"],
                    total_price=product["price"]
                ))
            
            group_obj = ProductGroup(
                group_name=group_name,
                description="Auto-created from legacy products",
                items=items,
                total_price=calculate_group_total(items)
            )
            await db.product_groups.insert_one(group_obj.dict())

# Product Groups endpoints
@api_router.post("/product-groups", response_model=ProductGroup)
async def create_product_group(group_data: ProductGroupCreate):
    # Calculate total price
    total_price = calculate_group_total(group_data.items)
    
    # Create group
    group_dict = group_data.dict()
    group_dict["total_price"] = total_price
    group_obj = ProductGroup(**group_dict)
    
    await db.product_groups.insert_one(group_obj.dict())
    return group_obj

@api_router.get("/product-groups", response_model=List[ProductGroup])
async def get_product_groups():
    # First, update legacy groups
    await update_legacy_product_groups()
    
    groups = await db.product_groups.find().sort("group_name", 1).to_list(1000)
    return [ProductGroup(**group) for group in groups]

@api_router.get("/product-groups/{group_id}", response_model=ProductGroup)
async def get_product_group(group_id: str):
    group = await db.product_groups.find_one({"id": group_id})
    if not group:
        raise HTTPException(status_code=404, detail="Product group not found")
    return ProductGroup(**group)

@api_router.put("/product-groups/{group_id}", response_model=ProductGroup)
async def update_product_group(group_id: str, group_update: ProductGroupUpdate):
    existing_group = await db.product_groups.find_one({"id": group_id})
    if not existing_group:
        raise HTTPException(status_code=404, detail="Product group not found")
    
    # Prepare update data
    update_data = {"updated_at": datetime.utcnow()}
    
    if group_update.group_name is not None:
        update_data["group_name"] = group_update.group_name
    if group_update.description is not None:
        update_data["description"] = group_update.description
    if group_update.items is not None:
        update_data["items"] = [item.dict() for item in group_update.items]
        update_data["total_price"] = calculate_group_total(group_update.items)
    
    # Update group
    await db.product_groups.update_one({"id": group_id}, {"$set": update_data})
    
    # Return updated group
    updated_group = await db.product_groups.find_one({"id": group_id})
    return ProductGroup(**updated_group)

@api_router.delete("/product-groups/{group_id}")
async def delete_product_group(group_id: str):
    result = await db.product_groups.delete_one({"id": group_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product group not found")
    return {"message": "Product group deleted successfully"}

# Add item to existing group
@api_router.post("/product-groups/{group_id}/items")
async def add_item_to_group(group_id: str, item: GroupItem):
    group = await db.product_groups.find_one({"id": group_id})
    if not group:
        raise HTTPException(status_code=404, detail="Product group not found")
    
    # Add item to group
    group_obj = ProductGroup(**group)
    group_obj.items.append(item)
    group_obj.total_price = calculate_group_total(group_obj.items)
    group_obj.updated_at = datetime.utcnow()
    
    # Update in database
    await db.product_groups.update_one(
        {"id": group_id}, 
        {"$set": {
            "items": [item.dict() for item in group_obj.items],
            "total_price": group_obj.total_price,
            "updated_at": group_obj.updated_at
        }}
    )
    
    return {"message": "Item added to group successfully"}

# Remove item from group
@api_router.delete("/product-groups/{group_id}/items/{item_index}")
async def remove_item_from_group(group_id: str, item_index: int):
    group = await db.product_groups.find_one({"id": group_id})
    if not group:
        raise HTTPException(status_code=404, detail="Product group not found")
    
    group_obj = ProductGroup(**group)
    
    if item_index < 0 or item_index >= len(group_obj.items):
        raise HTTPException(status_code=404, detail="Item not found in group")
    
    # Remove item
    group_obj.items.pop(item_index)
    group_obj.total_price = calculate_group_total(group_obj.items)
    group_obj.updated_at = datetime.utcnow()
    
    # Update in database
    await db.product_groups.update_one(
        {"id": group_id}, 
        {"$set": {
            "items": [item.dict() for item in group_obj.items],
            "total_price": group_obj.total_price,
            "updated_at": group_obj.updated_at
        }}
    )
    
    return {"message": "Item removed from group successfully"}

# Excel template download
@api_router.get("/products/template")
async def download_excel_template():
    from fastapi.responses import StreamingResponse
    
    # Create sample template
    template_data = {
        'Part Name': ['Sample Product 1', 'Sample Product 2', 'Sample Service 1'],
        'Cost': [10.50, 25.00, 50.00],
        'Tax Code': ['TAXABLE', 'NON-TAXABLE', 'TAXABLE'],
        'Description': ['Sample product description', 'Another product', 'Professional service'],
        'Group Name': ['Group A', 'Group A', None],
        'Unit': ['pcs', 'pcs', 'hrs'],
        'Type': ['product', 'product', 'service']
    }
    
    df = pd.DataFrame(template_data)
    
    # Create Excel file in memory
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Products')
    
    output.seek(0)
    
    return StreamingResponse(
        io.BytesIO(output.read()),
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={"Content-Disposition": "attachment; filename=product_template.xlsx"}
    )

# Tax Settings endpoints
@api_router.get("/tax-settings", response_model=List[TaxSettings])
async def get_tax_settings():
    settings = await db.tax_settings.find().to_list(100)
    if not settings:
        # Create default tax setting if none exists
        default_tax = TaxSettings()
        await db.tax_settings.insert_one(default_tax.dict())
        return [default_tax]
    return [TaxSettings(**setting) for setting in settings]

@api_router.put("/tax-settings/{tax_id}")
async def update_tax_settings(tax_id: str, tax_rate: float):
    result = await db.tax_settings.update_one(
        {"id": tax_id}, 
        {"$set": {"rate": tax_rate}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Tax setting not found")
    return {"message": "Tax rate updated successfully"}

# Invoice Settings endpoints
@api_router.get("/invoice-settings")
async def get_invoice_settings():
    settings = await db.invoice_settings.find_one()
    if not settings:
        # Create default settings
        default_settings = InvoiceSettings()
        await db.invoice_settings.insert_one(default_settings.dict())
        return default_settings
    return InvoiceSettings(**settings)

@api_router.put("/invoice-settings")
async def update_invoice_settings(next_number: int, prefix: str = "INV"):
    settings = await db.invoice_settings.find_one()
    if settings:
        await db.invoice_settings.update_one(
            {"id": settings["id"]},
            {"$set": {"next_invoice_number": next_number, "invoice_prefix": prefix, "updated_at": datetime.utcnow()}}
        )
    else:
        new_settings = InvoiceSettings(next_invoice_number=next_number, invoice_prefix=prefix)
        await db.invoice_settings.insert_one(new_settings.dict())
    return {"message": "Invoice settings updated successfully"}

# Invoice endpoints
@api_router.post("/invoices", response_model=Invoice)
async def create_invoice(invoice_data: InvoiceCreate):
    # Get client details
    client = await db.clients.find_one({"id": invoice_data.client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Get invoice settings and generate invoice number
    settings = await db.invoice_settings.find_one()
    if not settings:
        settings = InvoiceSettings().dict()
        await db.invoice_settings.insert_one(settings)
    
    invoice_number = f"{settings['invoice_prefix']}-{settings['next_invoice_number']:05d}"
    
    # Update next invoice number
    await db.invoice_settings.update_one(
        {"id": settings["id"]},
        {"$set": {"next_invoice_number": settings["next_invoice_number"] + 1}}
    )
    
    # Calculate totals
    subtotal = round(sum(item.total for item in invoice_data.items), 2)
    
    # Calculate GST and PST (rounded to 2 decimal places)
    tax_breakdown = invoice_data.tax_breakdown
    gst_amount = 0.0 if tax_breakdown.gst_exempt else round(subtotal * (tax_breakdown.gst_rate / 100), 2)
    pst_amount = 0.0 if tax_breakdown.pst_exempt else round(subtotal * (tax_breakdown.pst_rate / 100), 2)
    total_tax_amount = round(gst_amount + pst_amount, 2)
    total_amount = round(subtotal + total_tax_amount, 2)
    
    # Update tax breakdown with calculated amounts
    tax_breakdown.gst_amount = gst_amount
    tax_breakdown.pst_amount = pst_amount
    tax_breakdown.total_tax_amount = total_tax_amount
    
    # Handle legacy client data (name field) vs new structure (first_name, last_name)
    client_name = client.get("name") or f"{client.get('first_name', '')} {client.get('last_name', '')}".strip()
    client_address = client.get("address")
    if client.get("city") or client.get("country"):
        address_parts = []
        if client.get("address"):
            address_parts.append(client["address"])
        if client.get("city"):
            address_parts.append(client["city"])
        if client.get("country"):
            address_parts.append(client["country"])
        client_address = ", ".join(address_parts)
    
    # Create invoice
    invoice_dict = invoice_data.dict()
    
    # Auto-calculate due_date as Net 30 (issue_date + 30 days) if not provided
    if not invoice_dict.get("due_date"):
        issue_date_obj = invoice_dict["issue_date"]
        if isinstance(issue_date_obj, str):
            issue_date_obj = datetime.fromisoformat(issue_date_obj).date()
        invoice_dict["due_date"] = issue_date_obj + timedelta(days=30)
    
    invoice_dict.update({
        "invoice_number": invoice_number,
        "client_name": client_name,
        "client_email": client.get("email", "") or "",
        "client_address": client_address,
        "subtotal": subtotal,
        "tax_breakdown": tax_breakdown.dict(),
        "total_amount": total_amount,
        "amount_paid": 0.0,
        "remaining_balance": total_amount,
        "status": PaymentStatus.DRAFT,
        "issue_date": invoice_dict["issue_date"].isoformat() if hasattr(invoice_dict["issue_date"], 'isoformat') else str(invoice_dict["issue_date"]),
        "due_date": invoice_dict["due_date"].isoformat() if hasattr(invoice_dict["due_date"], 'isoformat') else str(invoice_dict["due_date"])
    })
    
    invoice_obj = Invoice(**invoice_dict)
    
    # Convert to dict for MongoDB, handling date fields
    invoice_doc = invoice_obj.dict()
    if hasattr(invoice_doc["issue_date"], 'isoformat'):
        invoice_doc["issue_date"] = invoice_doc["issue_date"].isoformat()
    if hasattr(invoice_doc["due_date"], 'isoformat'):
        invoice_doc["due_date"] = invoice_doc["due_date"].isoformat()
    if hasattr(invoice_doc["created_at"], 'isoformat'):
        invoice_doc["created_at"] = invoice_doc["created_at"].isoformat()
    if hasattr(invoice_doc["updated_at"], 'isoformat'):
        invoice_doc["updated_at"] = invoice_doc["updated_at"].isoformat()
    
    await db.invoices.insert_one(invoice_doc)
    return invoice_obj

# Helper function to automatically update overdue invoices
async def check_and_update_overdue_invoices():
    """
    Automatically updates invoices from 'sent' to 'overdue' if their due_date has passed.
    This runs every time invoices are fetched to ensure status is always up-to-date.
    """
    today = date.today().isoformat()
    
    # Find all 'sent' invoices where due_date < today
    overdue_invoices = await db.invoices.find({
        "status": "sent",
        "due_date": {"$lt": today}
    }).to_list(1000)
    
    # Update each invoice to 'overdue' status
    for invoice in overdue_invoices:
        await db.invoices.update_one(
            {"id": invoice["id"]},
            {"$set": {"status": "overdue", "updated_at": datetime.utcnow().isoformat()}}
        )
    
    return len(overdue_invoices)  # Return count of updated invoices

@api_router.get("/invoices", response_model=List[Invoice])
async def get_invoices(
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    client_id: Optional[str] = None,
    date_type: Optional[str] = "issue_date"  # "issue_date" or "paid_date"
):
    # First, check and update any overdue invoices
    await check_and_update_overdue_invoices()
    
    # Build filter query
    query = {}
    
    # Status filter
    if status and status != "all":
        query["status"] = status
    
    # Date range filter
    if start_date or end_date:
        date_filter = {}
        if start_date:
            try:
                date_filter["$gte"] = start_date
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
        if end_date:
            try:
                date_filter["$lte"] = end_date
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
        
        # Use paid_date for paid invoices, issue_date otherwise
        if date_type == "paid_date":
            query["paid_date"] = date_filter
        else:
            query["issue_date"] = date_filter
    
    # Client filter
    if client_id:
        query["client_id"] = client_id
    
    invoices = await db.invoices.find(query).sort("created_at", -1).to_list(1000)
    return [Invoice(**invoice) for invoice in invoices]

# Export invoices as income report (must be before {invoice_id} route)
@api_router.get("/invoices/export-income")
async def export_income_report(
    start_date: str = None,
    end_date: str = None,
    status: str = "paid"  # Default to only paid invoices
):
    """Export paid invoices as income report filtered by payment date (paid_date)"""
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Build query
    query = {}
    
    # Filter by status (default to paid only for income)
    if status and status != 'all':
        query["status"] = status
    
    # Filter by PAYMENT DATE (paid_date) if provided
    if start_date or end_date:
        query["paid_date"] = {}
        if start_date:
            query["paid_date"]["$gte"] = start_date
        if end_date:
            query["paid_date"]["$lte"] = end_date
    
    # Get invoices sorted by payment date
    invoices = await db.invoices.find(query).sort("paid_date", 1).to_list(None)
    
    if not invoices:
        raise HTTPException(status_code=404, detail="No invoices found for the specified criteria")
    
    # Prepare income data
    income_data = []
    for invoice in invoices:
        # Use paid_date for paid invoices, otherwise use issue_date
        display_date = invoice.get('paid_date') or invoice.get('issue_date', '')
        
        income_data.append({
            "Date": display_date,
            "Payment Type": "Invoice Payment",
            "Name": invoice.get('client_name', ''),
            "Ref": invoice.get('invoice_number', ''),
            "Subtotal": invoice.get('subtotal', 0),
            "GST": invoice.get('tax_breakdown', {}).get('gst_amount', 0),
            "PST": invoice.get('tax_breakdown', {}).get('pst_amount', 0),
            "Total": invoice.get('total_amount', 0),
            "Status": invoice.get('status', '').upper(),
            "Paid Date": invoice.get('paid_date', 'N/A')
        })
    
    df = pd.DataFrame(income_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Income', index=False)
        
        # Add a summary sheet
        summary_data = {
            "Metric": ["Total Invoices", "Total Revenue", "Total GST", "Total PST", "Grand Total"],
            "Value": [
                len(invoices),
                df['Subtotal'].sum(),
                df['GST'].sum(),
                df['PST'].sum(),
                df['Total'].sum()
            ]
        }
        summary_df = pd.DataFrame(summary_data)
        summary_df.to_excel(writer, sheet_name='Summary', index=False)
    
    excel_buffer.seek(0)
    
    # Generate filename with date range
    filename = "income_report"
    if start_date:
        filename += f"_{start_date}"
    if end_date:
        filename += f"_to_{end_date}"
    filename += ".xlsx"
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@api_router.get("/invoices/export-active")
async def export_active_invoices():
    """Export active/unpaid invoices (draft, sent, overdue, partially_paid) for migration"""
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Get active invoices (not paid or cancelled)
    query = {"status": {"$in": ["draft", "sent", "overdue", "partially_paid"]}}
    invoices = await db.invoices.find(query, {"_id": 0}).sort("invoice_number", 1).to_list(None)
    
    if not invoices:
        raise HTTPException(status_code=404, detail="No active invoices found")
    
    # Prepare data for export
    export_data = []
    for invoice in invoices:
        export_data.append({
            "Invoice Number": invoice.get('invoice_number', ''),
            "Client Name": invoice.get('client_name', ''),
            "Client Email": invoice.get('client_email', ''),
            "Status": invoice.get('status', ''),
            "Issue Date": invoice.get('issue_date', ''),
            "Due Date": invoice.get('due_date', ''),
            "Subtotal": invoice.get('subtotal', 0),
            "GST Rate": invoice.get('tax_breakdown', {}).get('gst_rate', 5),
            "PST Rate": invoice.get('tax_breakdown', {}).get('pst_rate', 6),
            "GST Exempt": invoice.get('tax_breakdown', {}).get('gst_exempt', False),
            "PST Exempt": invoice.get('tax_breakdown', {}).get('pst_exempt', False),
            "Total Amount": invoice.get('total_amount', 0),
            "Amount Paid": invoice.get('amount_paid', 0),
            "Notes": invoice.get('notes', ''),
        })
    
    df = pd.DataFrame(export_data)
    
    # Create Excel file
    excel_buffer = BytesIO()
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Active Invoices', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=active_invoices_export.xlsx"}
    )

@api_router.get("/invoices/{invoice_id}", response_model=Invoice)
async def get_invoice(invoice_id: str):
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return Invoice(**invoice)

@api_router.put("/invoices/{invoice_id}", response_model=Invoice)
async def update_invoice(invoice_id: str, invoice_data: InvoiceUpdate):
    # Get existing invoice
    existing_invoice = await db.invoices.find_one({"id": invoice_id})
    if not existing_invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    update_data = {}
    
    # Update client if changed
    if invoice_data.client_id and invoice_data.client_id != existing_invoice["client_id"]:
        client = await db.clients.find_one({"id": invoice_data.client_id})
        if not client:
            raise HTTPException(status_code=404, detail="Client not found")
        update_data.update({
            "client_id": invoice_data.client_id,
            "client_name": client["name"],
            "client_email": client.get("email", "") or "",
            "client_address": client.get("address")
        })
    
    # Update other fields
    if invoice_data.items is not None:
        update_data["items"] = [item.dict() for item in invoice_data.items]
    if invoice_data.tax_breakdown is not None:
        update_data["tax_breakdown"] = invoice_data.tax_breakdown.dict()
    if invoice_data.issue_date is not None:
        # Convert date to ISO string for MongoDB
        update_data["issue_date"] = invoice_data.issue_date.isoformat() if hasattr(invoice_data.issue_date, 'isoformat') else str(invoice_data.issue_date)
        # Auto-update due_date to Net 30 when issue_date changes (unless due_date is explicitly provided)
        if invoice_data.due_date is None:
            issue_date_obj = invoice_data.issue_date
            if isinstance(issue_date_obj, str):
                issue_date_obj = datetime.fromisoformat(issue_date_obj).date()
            due_date_obj = issue_date_obj + timedelta(days=30)
            update_data["due_date"] = due_date_obj.isoformat() if hasattr(due_date_obj, 'isoformat') else str(due_date_obj)
    
    if invoice_data.due_date is not None:
        # Convert date to ISO string for MongoDB
        update_data["due_date"] = invoice_data.due_date.isoformat() if hasattr(invoice_data.due_date, 'isoformat') else str(invoice_data.due_date)
    if invoice_data.notes is not None:
        update_data["notes"] = invoice_data.notes
    if invoice_data.status is not None:
        update_data["status"] = invoice_data.status
        # Auto-update issue_date to today when changing from draft to sent
        if existing_invoice.get("status") == "draft" and invoice_data.status == "sent":
            today = date.today().isoformat()
            update_data["issue_date"] = today
            # Also update due date to 30 days from today
            due_date = (date.today() + timedelta(days=30)).isoformat()
            update_data["due_date"] = due_date
    
    # Auto-update issue_date to today for any invoice edit (unless explicitly provided)
    # This ensures the issue_date reflects the last time the invoice was modified
    if invoice_data.issue_date is None and len(update_data) > 0:
        today = date.today().isoformat()
        update_data["issue_date"] = today
        # Also update due date to 30 days from today (unless explicitly provided)
        if invoice_data.due_date is None:
            due_date = (date.today() + timedelta(days=30)).isoformat()
            update_data["due_date"] = due_date
    
    # Recalculate totals if items or tax changed
    if "items" in update_data or "tax_breakdown" in update_data:
        items = invoice_data.items if invoice_data.items else [InvoiceItem(**item) for item in existing_invoice["items"]]
        
        # Get tax breakdown
        if invoice_data.tax_breakdown:
            tax_breakdown = invoice_data.tax_breakdown
        else:
            existing_tax = existing_invoice.get("tax_breakdown", {})
            tax_breakdown = TaxBreakdown(**existing_tax) if existing_tax else TaxBreakdown()
        
        subtotal = round(sum(item.total for item in items), 2)
        
        # Calculate GST and PST (rounded to 2 decimal places)
        gst_amount = 0.0 if tax_breakdown.gst_exempt else round(subtotal * (tax_breakdown.gst_rate / 100), 2)
        pst_amount = 0.0 if tax_breakdown.pst_exempt else round(subtotal * (tax_breakdown.pst_rate / 100), 2)
        total_tax_amount = round(gst_amount + pst_amount, 2)
        total_amount = round(subtotal + total_tax_amount, 2)
        
        # Update tax breakdown with calculated amounts
        tax_breakdown.gst_amount = gst_amount
        tax_breakdown.pst_amount = pst_amount
        tax_breakdown.total_tax_amount = total_tax_amount
        
        update_data.update({
            "subtotal": subtotal,
            "tax_breakdown": tax_breakdown.dict(),
            "total_amount": total_amount
        })
    
    update_data["updated_at"] = datetime.utcnow().isoformat()
    
    # Update invoice
    await db.invoices.update_one({"id": invoice_id}, {"$set": update_data})
    
    # Return updated invoice
    updated_invoice = await db.invoices.find_one({"id": invoice_id})
    return Invoice(**updated_invoice)

@api_router.put("/invoices/{invoice_id}/status")
async def update_invoice_status(invoice_id: str, status_update: StatusUpdate):
    # Get current invoice to check existing status
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    update_fields = {
        "status": status_update.status,
        "updated_at": datetime.utcnow().isoformat()
    }
    
    # Auto-update issue_date to today when changing from draft to sent
    if invoice.get("status") == "draft" and status_update.status == "sent":
        today = date.today().isoformat()
        update_fields["issue_date"] = today
        # Also update due date to 30 days from today
        due_date = (date.today() + timedelta(days=30)).isoformat()
        update_fields["due_date"] = due_date
    
    result = await db.invoices.update_one(
        {"id": invoice_id}, 
        {"$set": update_fields}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Invoice not found or no changes made")
    
    return {"message": "Invoice status updated successfully"}

@api_router.put("/invoices/{invoice_id}/mark-paid")
async def mark_invoice_paid(invoice_id: str):
    result = await db.invoices.update_one(
        {"id": invoice_id}, 
        {"$set": {"status": PaymentStatus.PAID, "updated_at": datetime.utcnow()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return {"message": "Invoice marked as paid successfully"}

@api_router.put("/invoices/{invoice_id}/payment")
async def record_invoice_payment(invoice_id: str, payment: PaymentRecord):
    """Record a payment for an invoice with comprehensive transaction logging"""
    # Validate payment amount
    if payment.amount < 0:
        raise HTTPException(status_code=400, detail="Payment amount cannot be negative")
    
    # Get the invoice
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    total_amount = float(invoice['total_amount'])
    payment_amount = float(payment.amount)
    
    # Create payment transaction record
    transaction = PaymentTransaction(
        invoice_id=invoice_id,
        amount=payment_amount,
        transaction_type=TransactionType.PAYMENT,
        payment_method=payment.payment_method,
        reference_number=payment.reference_number,
        notes=payment.notes
    )
    
    # Insert transaction
    await db.payment_transactions.insert_one(transaction.dict())
    
    # Update invoice totals and status
    updated_invoice = await update_invoice_payment_status(invoice_id)
    if not updated_invoice:
        raise HTTPException(status_code=500, detail="Failed to update invoice")
    
    # Check for overpayment and create credit if needed
    credit_created = None
    new_credit_balance = None
    total_received = updated_invoice.get("amount_paid", 0.0) + updated_invoice.get("credit_applied", 0.0)
    
    if total_received > total_amount:
        # Overpayment - create credit (rounded to 2 decimal places)
        overpayment = round(total_received - total_amount, 2)
        client_id = invoice.get("client_id")
        
        if client_id:
            # Create credit transaction
            credit_transaction = PaymentTransaction(
                invoice_id=invoice_id,
                amount=overpayment,
                transaction_type=TransactionType.CREDIT,
                payment_method="credit",
                notes=f"Credit from overpayment on invoice {invoice.get('invoice_number')}"
            )
            await db.payment_transactions.insert_one(credit_transaction.dict())
            
            # Update client credit balance
            new_credit_balance = await create_or_update_credit_balance(client_id, overpayment)
            credit_created = overpayment
    
    # Prepare response
    response_invoice = Invoice(**updated_invoice)
    response_transaction = PaymentTransaction(**transaction.dict())
    
    return PaymentResponse(
        message=f"Payment of ${payment_amount:.2f} recorded successfully",
        invoice=response_invoice,
        transaction=response_transaction,
        credit_created=credit_created,
        new_credit_balance=new_credit_balance
    )

@api_router.put("/invoices/{invoice_id}/clear-payment")
async def clear_invoice_payment(invoice_id: str):
    """Clear all payments and credits from an invoice"""
    # Get the invoice
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    # Delete all payment transactions for this invoice
    await db.payment_transactions.delete_many({"invoice_id": invoice_id})
    
    # Reset invoice payment fields
    total_amount = float(invoice['total_amount'])
    update_data = {
        "amount_paid": 0.0,
        "credit_applied": 0.0,
        "remaining_balance": total_amount,
        "status": "sent",
        "updated_at": datetime.utcnow()
    }
    
    result = await db.invoices.update_one({"id": invoice_id}, {"$set": update_data})
    
    if result.modified_count == 0:
        raise HTTPException(status_code=500, detail="Failed to clear payment")
    
    return {
        "message": "Payment cleared successfully",
        "amount_paid": 0.0,
        "remaining_balance": total_amount,
        "status": "sent"
    }

# New Payment Transaction and Credit Management Endpoints

@api_router.get("/invoices/{invoice_id}/transactions")
async def get_invoice_transactions(invoice_id: str):
    """Get all payment transactions for an invoice"""
    transactions = await db.payment_transactions.find({"invoice_id": invoice_id}).sort("transaction_date", -1).to_list(1000)
    
    # Convert datetime objects to ISO strings for JSON serialization
    for transaction in transactions:
        if 'transaction_date' in transaction and transaction['transaction_date']:
            transaction['transaction_date'] = transaction['transaction_date'].isoformat()
        if 'created_at' in transaction and transaction['created_at']:
            transaction['created_at'] = transaction['created_at'].isoformat()
        # Remove _id field if present
        if '_id' in transaction:
            del transaction['_id']
    
    return transactions

@api_router.get("/clients/{client_id}/credits")
async def get_client_credits(client_id: str):
    """Get client credit balance"""
    credit_balance = await db.credit_balances.find_one({"client_id": client_id})
    if not credit_balance:
        return {"client_id": client_id, "total_credit": 0.0, "available_credit": 0.0, "applied_credit": 0.0}
    
    # Convert datetime objects to ISO strings for JSON serialization
    if 'created_at' in credit_balance and credit_balance['created_at']:
        credit_balance['created_at'] = credit_balance['created_at'].isoformat()
    if 'updated_at' in credit_balance and credit_balance['updated_at']:
        credit_balance['updated_at'] = credit_balance['updated_at'].isoformat()
    # Remove _id field if present
    if '_id' in credit_balance:
        del credit_balance['_id']
    
    return credit_balance

@api_router.get("/clients/{client_id}/transactions")
async def get_client_transactions(client_id: str):
    """Get all payment transactions for a client across all their invoices"""
    # Get all invoices for this client
    invoices = await db.invoices.find({"client_id": client_id}).to_list(1000)
    invoice_ids = [inv['id'] for inv in invoices]
    
    # Get all transactions for these invoices
    transactions = await db.payment_transactions.find(
        {"invoice_id": {"$in": invoice_ids}}
    ).sort([("created_at", -1)]).to_list(1000)
    
    # Convert datetime objects to ISO strings for JSON serialization
    for transaction in transactions:
        if 'transaction_date' in transaction and transaction['transaction_date']:
            transaction['transaction_date'] = transaction['transaction_date'].isoformat()
        if 'created_at' in transaction and transaction['created_at']:
            transaction['created_at'] = transaction['created_at'].isoformat()
        # Remove _id field if present
        if '_id' in transaction:
            del transaction['_id']
    
    return transactions

@api_router.put("/invoices/{invoice_id}/apply-credit")
async def apply_credit_to_invoice(invoice_id: str, credit_request: CreditApplication):
    """Apply available client credit to an invoice"""
    # Get invoice
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    client_id = invoice.get("client_id")
    if not client_id:
        raise HTTPException(status_code=400, detail="Invoice has no client associated")
    
    # Get client credit balance
    credit_balance = await db.credit_balances.find_one({"client_id": client_id})
    if not credit_balance:
        raise HTTPException(status_code=400, detail="Client has no credit balance")
    
    available_credit = credit_balance.get("available_credit", 0.0)
    requested_amount = credit_request.credit_amount
    
    if requested_amount > available_credit:
        raise HTTPException(
            status_code=400, 
            detail=f"Insufficient credit. Available: ${available_credit:.2f}, Requested: ${requested_amount:.2f}"
        )
    
    # Create credit application transaction
    transaction = PaymentTransaction(
        invoice_id=invoice_id,
        amount=requested_amount,
        transaction_type=TransactionType.CREDIT_APPLIED,
        payment_method="credit",
        notes=credit_request.notes or "Credit applied from client balance"
    )
    
    await db.payment_transactions.insert_one(transaction.dict())
    
    # Update client credit balance
    await db.credit_balances.update_one(
        {"client_id": client_id},
        {
            "$inc": {
                "available_credit": -requested_amount,
                "applied_credit": requested_amount
            },
            "$set": {"updated_at": datetime.utcnow()}
        }
    )
    
    # Update invoice status
    updated_invoice = await update_invoice_payment_status(invoice_id)
    
    return {
        "message": f"${requested_amount:.2f} credit applied successfully",
        "transaction_id": transaction.id,
        "amount": requested_amount
    }

@api_router.delete("/invoices/{invoice_id}")
async def delete_invoice(invoice_id: str):
    """Delete an invoice and all associated transactions"""
    # Delete payment transactions first
    await db.payment_transactions.delete_many({"invoice_id": invoice_id})
    
    # Delete generated documents
    await db.generated_documents.delete_many({"invoice_id": invoice_id})
    
    # Delete the invoice
    result = await db.invoices.delete_one({"id": invoice_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    return {"message": "Invoice deleted successfully"}

# Estimate endpoints
@api_router.post("/estimates", response_model=Estimate)
async def create_estimate(estimate_data: EstimateCreate):
    # Get client details
    client = await db.clients.find_one({"id": estimate_data.client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Get estimate settings or create default
    estimate_settings = await db.estimate_settings.find_one({})
    if not estimate_settings:
        estimate_settings = EstimateSettings().dict()
        await db.estimate_settings.insert_one(estimate_settings)
    
    # Generate estimate number
    estimate_number = f"{estimate_settings['estimate_prefix']}-{estimate_settings['next_estimate_number']:05d}"
    
    # Increment next estimate number
    await db.estimate_settings.update_one(
        {"id": estimate_settings["id"]},
        {"$inc": {"next_estimate_number": 1}, "$set": {"updated_at": datetime.utcnow()}}
    )
    
    # Calculate totals (rounded to 2 decimal places)
    subtotal = round(sum(item.quantity * item.unit_price for item in estimate_data.items), 2)
    
    # Get tax breakdown
    tax_breakdown = estimate_data.tax_breakdown
    gst_amount = round(subtotal * (tax_breakdown.gst_rate / 100), 2) if not tax_breakdown.gst_exempt else 0.0
    pst_amount = round(subtotal * (tax_breakdown.pst_rate / 100), 2) if not tax_breakdown.pst_exempt else 0.0
    total_tax_amount = round(gst_amount + pst_amount, 2)
    total_amount = round(subtotal + total_tax_amount, 2)
    
    # Update tax breakdown with calculated amounts
    tax_breakdown.gst_amount = gst_amount
    tax_breakdown.pst_amount = pst_amount
    tax_breakdown.total_tax_amount = total_tax_amount
    
    # Build client address
    client_address = ""
    if client:
        address_parts = []
        if client.get("address"):
            address_parts.append(client["address"])
        if client.get("city"):
            address_parts.append(client["city"])
        if client.get("province"):
            address_parts.append(client["province"])
        if client.get("postal_code"):
            address_parts.append(client["postal_code"])
        if client.get("country"):
            address_parts.append(client["country"])
        client_address = ", ".join(address_parts)
    
    # Create estimate
    estimate_dict = estimate_data.dict()
    
    # Auto-calculate expiry_date if not provided (default to issue_date + 30 days)
    if not estimate_dict.get("expiry_date"):
        issue_date_obj = estimate_dict["issue_date"]
        if isinstance(issue_date_obj, str):
            issue_date_obj = datetime.fromisoformat(issue_date_obj).date()
        estimate_dict["expiry_date"] = issue_date_obj + timedelta(days=estimate_settings.get("default_expiry_days", 30))
    
    estimate_dict.update({
        "estimate_number": estimate_number,
        "client_name": client["display_name"] if client.get("display_name") else f"{client.get('first_name', '')} {client.get('last_name', '')}".strip() or client.get("business_name", "Unknown"),
        "client_email": client.get("email", "") or "",
        "client_address": client_address,
        "subtotal": subtotal,
        "tax_breakdown": tax_breakdown.dict(),
        "total_amount": total_amount,
        "status": EstimateStatus.DRAFT,
        "issue_date": estimate_dict["issue_date"].isoformat() if hasattr(estimate_dict["issue_date"], 'isoformat') else str(estimate_dict["issue_date"]),
        "expiry_date": estimate_dict["expiry_date"].isoformat() if hasattr(estimate_dict["expiry_date"], 'isoformat') else str(estimate_dict["expiry_date"])
    })
    
    estimate_obj = Estimate(**estimate_dict)
    
    # Convert to dict for MongoDB, handling date fields
    estimate_doc = estimate_obj.dict()
    if hasattr(estimate_doc["issue_date"], 'isoformat'):
        estimate_doc["issue_date"] = estimate_doc["issue_date"].isoformat()
    if hasattr(estimate_doc["expiry_date"], 'isoformat'):
        estimate_doc["expiry_date"] = estimate_doc["expiry_date"].isoformat()
    if hasattr(estimate_doc["created_at"], 'isoformat'):
        estimate_doc["created_at"] = estimate_doc["created_at"].isoformat()
    if hasattr(estimate_doc["updated_at"], 'isoformat'):
        estimate_doc["updated_at"] = estimate_doc["updated_at"].isoformat()
    
    await db.estimates.insert_one(estimate_doc)
    return estimate_obj

@api_router.get("/estimates", response_model=List[Estimate])
async def get_estimates(
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    client_id: Optional[str] = None
):
    # Build filter query
    query = {}
    
    # Status filter
    if status and status != "all":
        query["status"] = status
    
    # Date range filter (by issue_date)
    if start_date or end_date:
        date_filter = {}
        if start_date:
            try:
                date_filter["$gte"] = start_date
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
        if end_date:
            try:
                date_filter["$lte"] = end_date
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
        query["issue_date"] = date_filter
    
    # Client filter
    if client_id:
        query["client_id"] = client_id
    
    estimates = await db.estimates.find(query).sort("created_at", -1).to_list(1000)
    return [Estimate(**estimate) for estimate in estimates]

@api_router.get("/estimates/{estimate_id}", response_model=Estimate)
async def get_estimate(estimate_id: str):
    estimate = await db.estimates.find_one({"id": estimate_id})
    if not estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    return Estimate(**estimate)

@api_router.put("/estimates/{estimate_id}", response_model=Estimate)
async def update_estimate(estimate_id: str, estimate_data: EstimateUpdate):
    # Get existing estimate
    existing_estimate = await db.estimates.find_one({"id": estimate_id})
    if not existing_estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    
    update_data = {"updated_at": datetime.utcnow()}
    
    # Update client if changed
    if estimate_data.client_id and estimate_data.client_id != existing_estimate["client_id"]:
        client = await db.clients.find_one({"id": estimate_data.client_id})
        if not client:
            raise HTTPException(status_code=404, detail="Client not found")
        
        # Build client address
        address_parts = []
        if client.get("address"):
            address_parts.append(client["address"])
        if client.get("city"):
            address_parts.append(client["city"])
        if client.get("province"):
            address_parts.append(client["province"])
        if client.get("postal_code"):
            address_parts.append(client["postal_code"])
        if client.get("country"):
            address_parts.append(client["country"])
        client_address = ", ".join(address_parts)
        
        update_data.update({
            "client_id": estimate_data.client_id,
            "client_name": client["display_name"] if client.get("display_name") else f"{client.get('first_name', '')} {client.get('last_name', '')}".strip() or client.get("business_name", "Unknown"),
            "client_email": client.get("email", "") or "",
            "client_address": client_address
        })
    
    # Update other fields
    if estimate_data.items is not None:
        update_data["items"] = [item.dict() for item in estimate_data.items]
    if estimate_data.issue_date is not None:
        update_data["issue_date"] = estimate_data.issue_date.isoformat() if hasattr(estimate_data.issue_date, 'isoformat') else str(estimate_data.issue_date)
    if estimate_data.expiry_date is not None:
        update_data["expiry_date"] = estimate_data.expiry_date.isoformat() if hasattr(estimate_data.expiry_date, 'isoformat') else str(estimate_data.expiry_date)
    if estimate_data.notes is not None:
        update_data["notes"] = estimate_data.notes
    if estimate_data.status is not None:
        update_data["status"] = estimate_data.status
    
    # Recalculate totals if items or tax changed
    if "items" in update_data or estimate_data.tax_breakdown:
        items = estimate_data.items if estimate_data.items else [InvoiceItem(**item) for item in existing_estimate["items"]]
        
        # Get tax breakdown
        if estimate_data.tax_breakdown:
            tax_breakdown = estimate_data.tax_breakdown
        else:
            tax_breakdown = TaxBreakdown(**existing_estimate.get("tax_breakdown", {}))
        
        subtotal = round(sum(item.quantity * item.unit_price for item in items), 2)
        
        # Calculate taxes (rounded to 2 decimal places)
        gst_amount = round(subtotal * (tax_breakdown.gst_rate / 100), 2) if not tax_breakdown.gst_exempt else 0.0
        pst_amount = round(subtotal * (tax_breakdown.pst_rate / 100), 2) if not tax_breakdown.pst_exempt else 0.0
        total_tax_amount = round(gst_amount + pst_amount, 2)
        total_amount = round(subtotal + total_tax_amount, 2)
        
        # Update tax breakdown with calculated amounts
        tax_breakdown.gst_amount = gst_amount
        tax_breakdown.pst_amount = pst_amount
        tax_breakdown.total_tax_amount = total_tax_amount
        
        update_data.update({
            "subtotal": subtotal,
            "tax_breakdown": tax_breakdown.dict(),
            "total_amount": total_amount
        })
    
    # Update estimate
    await db.estimates.update_one({"id": estimate_id}, {"$set": update_data})
    
    # Return updated estimate
    updated_estimate = await db.estimates.find_one({"id": estimate_id})
    return Estimate(**updated_estimate)

@api_router.put("/estimates/{estimate_id}/status")
async def update_estimate_status(estimate_id: str, status_update: EstimateStatusUpdate):
    # Get the estimate first to get its details
    estimate = await db.estimates.find_one({"id": estimate_id})
    if not estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    
    result = await db.estimates.update_one(
        {"id": estimate_id}, 
        {"$set": {"status": status_update.status, "updated_at": datetime.utcnow()}}
    )
    
    # If status is being changed to "sent", create a 30-day follow-up notification
    if status_update.status == EstimateStatus.SENT:
        trigger_date = datetime.utcnow() + timedelta(days=30)
        notification = Notification(
            type=NotificationType.ESTIMATE_FOLLOWUP,
            title="Estimate Follow-up Reminder",
            message=f"It's been 30 days since estimate {estimate.get('estimate_number', 'Unknown')} was sent to {estimate.get('client_name', 'client')}. Consider following up.",
            reference_id=estimate_id,
            reference_number=estimate.get('estimate_number', ''),
            reference_type="estimate",
            trigger_date=trigger_date
        )
        await db.notifications.insert_one(notification.dict())
    
    return {"message": "Estimate status updated successfully"}

@api_router.post("/estimates/{estimate_id}/convert-to-invoice", response_model=Invoice)
async def convert_estimate_to_invoice(estimate_id: str):
    # Get the estimate
    estimate = await db.estimates.find_one({"id": estimate_id})
    if not estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    
    # Check if already converted
    if estimate.get("converted_invoice_id"):
        raise HTTPException(status_code=400, detail="Estimate has already been converted to an invoice")
    
    # Get invoice settings or create default
    invoice_settings = await db.invoice_settings.find_one({})
    if not invoice_settings:
        invoice_settings = InvoiceSettings().dict()
        await db.invoice_settings.insert_one(invoice_settings)
    
    # Generate invoice number
    invoice_number = f"{invoice_settings['invoice_prefix']}-{invoice_settings['next_invoice_number']:05d}"
    
    # Increment next invoice number
    await db.invoice_settings.update_one(
        {"id": invoice_settings["id"]},
        {"$inc": {"next_invoice_number": 1}, "$set": {"updated_at": datetime.utcnow()}}
    )
    
    # Create invoice from estimate
    invoice_dict = {
        "id": str(uuid.uuid4()),
        "invoice_number": invoice_number,
        "client_id": estimate["client_id"],
        "client_name": estimate["client_name"],
        "client_email": estimate["client_email"],
        "client_address": estimate.get("client_address", ""),
        "items": estimate["items"],
        "subtotal": estimate["subtotal"],
        "tax_breakdown": estimate["tax_breakdown"],
        "total_amount": estimate["total_amount"],
        "status": PaymentStatus.DRAFT,
        "issue_date": estimate["issue_date"],
        "due_date": (datetime.fromisoformat(estimate["issue_date"]).date() + timedelta(days=30)).isoformat(),
        "notes": estimate.get("notes", ""),
        "created_at": datetime.utcnow().isoformat(),
        "updated_at": datetime.utcnow().isoformat()
    }
    
    # Save invoice
    await db.invoices.insert_one(invoice_dict)
    
    # Update estimate status to converted and link to invoice
    await db.estimates.update_one(
        {"id": estimate_id},
        {
            "$set": {
                "status": EstimateStatus.CONVERTED,
                "converted_invoice_id": invoice_dict["id"],
                "updated_at": datetime.utcnow()
            }
        }
    )
    
    return Invoice(**invoice_dict)

@api_router.delete("/estimates/{estimate_id}")
async def delete_estimate(estimate_id: str):
    result = await db.estimates.delete_one({"id": estimate_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Estimate not found")
    return {"message": "Estimate deleted successfully"}

@api_router.post("/estimates/{estimate_id}/generate")
async def generate_estimate_document(estimate_id: str, user_id: str = "default"):
    """Generate estimate document using docxtpl (Jinja2 template)"""
    from docxtpl import DocxTemplate
    
    print(f"Generating estimate document for: {estimate_id}")
    
    # Get estimate
    estimate = await db.estimates.find_one({"id": estimate_id})
    if not estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    
    # Get user settings
    settings = await db.user_settings.find_one({"user_id": user_id})
    if not settings:
        settings = UserSettings(user_id=user_id).dict()
    
    # Get template (or use default)
    template = await db.invoice_templates.find_one({"user_id": user_id})
    if not template:
        # Generate default template on the fly
        print("No custom template found, using default template")
        from io import BytesIO
        default_doc = await generate_default_template_doc()
        template_stream = BytesIO()
        default_doc.save(template_stream)
        template_stream.seek(0)
    else:
        # Decode custom template
        template_data = base64.b64decode(template['file_data'])
        template_stream = io.BytesIO(template_data)
    
    doc = DocxTemplate(template_stream)
    
    # Calculate labour and materials
    labour_hours = 0
    labour_amount = 0
    materials_amount = 0
    
    for item in estimate.get('items', []):
        product_name = item.get('product_name', '').lower()
        quantity = item.get('quantity', 0)
        unit_price = item.get('unit_price', 0)
        total = quantity * unit_price
        
        if 'journeyman' in product_name or 'labour' in product_name or 'labor' in product_name:
            labour_hours += quantity
            labour_amount += total
        else:
            materials_amount += total
    
    # Get client details for business name
    client_business_name = ''
    if estimate.get('client_id'):
        client = await db.clients.find_one({"id": estimate['client_id']})
        if client and client.get('business_name'):
            client_business_name = client['business_name']
    
    # Prepare context for Jinja2 template (using simple variable names)
    context = {
        # Company info
        'company_name': settings.get('business_name', ''),
        'Company_Name': settings.get('business_name', ''),
        'company_phone_number': settings.get('phone', ''),
        'mailing_address': settings.get('address', ''),
        'email_address': settings.get('email', ''),
        'Tax_information': settings.get('gst_registration', ''),
        
        # Estimate info (using invoice_number for template compatibility)
        'invoice_number': estimate['estimate_number'],
        'Invoice_number': estimate['estimate_number'],
        'Customer_Name': estimate['client_name'],
        'customer_business_name': client_business_name,
        'date_sent': estimate['issue_date'],
        'due_date': estimate.get('expiry_date', ''),
        
        # Financial info
        'subtotal': f"${estimate['subtotal']:.2f}",
        'GST_if_applied': f"${estimate['tax_breakdown']['gst_amount']:.2f}",
        'PST_if_applied': f"${estimate['tax_breakdown']['pst_amount']:.2f}",
        'total_owing': f"${estimate['total_amount']:.2f}",
        'amount_paid': "$0.00",
        'remaining_balance': f"${estimate['total_amount']:.2f}",
        
        # Labour and materials
        'labour_hours': str(labour_hours),
        'total_labour_hours': str(labour_hours),
        'labour_amount': f"${labour_amount:.2f}",
        'materials_amount': f"${materials_amount:.2f}",
        'remaining_total': f"${materials_amount:.2f}",
        
        # Notes
        'notes_described': estimate.get('notes', '')
    }
    
    print(f"Rendering estimate template with Labour: {labour_hours}hrs/${labour_amount:.2f}, Materials: ${materials_amount:.2f}")
    
    # Render the template
    doc.render(context)
    
    # Add logo to document if available
    if settings.get('logo'):
        try:
            from docx import Document as DocxDocument
            from docx.shared import Inches
            
            # Save rendered doc to temp stream
            temp_stream = io.BytesIO()
            doc.save(temp_stream)
            temp_stream.seek(0)
            
            # Reopen with python-docx to add logo
            doc_with_logo = DocxDocument(temp_stream)
            
            # Find [LOGO] placeholder in tables and replace with actual logo
            logo_data = base64.b64decode(settings['logo'])
            logo_stream = io.BytesIO(logo_data)
            
            logo_added = False
            for table in doc_with_logo.tables:
                for row in table.rows:
                    for cell in row.cells:
                        if '[LOGO]' in cell.text:
                            for i, para in enumerate(cell.paragraphs):
                                if '[LOGO]' in para.text:
                                    for run in para.runs:
                                        run.text = ''
                                    para.alignment = 2
                                    logo_run = para.add_run()
                                    logo_run.add_picture(logo_stream, width=Inches(settings.get('logo_size', 2.5)))
                                    logo_added = True
                                    print("✅ Logo added to estimate document")
                                    break
                            break
                    if logo_added:
                        break
                if logo_added:
                    break
            
            # Save with logo
            output_stream = io.BytesIO()
            doc_with_logo.save(output_stream)
            output_stream.seek(0)
            
        except Exception as e:
            print(f"Logo error: {e}")
            output_stream = io.BytesIO()
            doc.save(output_stream)
            output_stream.seek(0)
    else:
        output_stream = io.BytesIO()
        doc.save(output_stream)
        output_stream.seek(0)
    
    # Save to file
    filename = f"Estimate_{estimate['estimate_number']}_{estimate_id[:8]}.docx"
    file_path = DOWNLOADS_DIR / filename
    
    with open(file_path, 'wb') as f:
        f.write(output_stream.getvalue())
    
    print(f"Estimate document saved to: {file_path}")
    
    # Store in database for later download
    doc_record = {
        "id": str(uuid.uuid4()),
        "invoice_id": estimate_id,  # Using invoice_id field for compatibility
        "invoice_number": estimate['estimate_number'],
        "filename": filename,
        "file_data": base64.b64encode(output_stream.getvalue()).decode('utf-8'),
        "generated_at": datetime.utcnow()
    }
    
    # Remove old documents for this estimate
    await db.generated_documents.delete_many({"invoice_id": estimate_id})
    await db.generated_documents.insert_one(doc_record)
    
    return {
        "message": "Estimate document generated successfully",
        "filename": filename,
        "download_url": f"/download/{filename}",
        "file_size": file_path.stat().st_size
    }

@api_router.api_route("/estimates/{estimate_id}/download-latest", methods=["GET", "HEAD"])
async def download_latest_estimate_document(estimate_id: str):
    """Download the latest generated document for an estimate"""
    document = await db.generated_documents.find_one({"invoice_id": estimate_id})
    if not document:
        raise HTTPException(status_code=404, detail="No generated document found. Please generate a document first.")
    
    file_data = base64.b64decode(document['file_data'])
    
    return StreamingResponse(
        io.BytesIO(file_data),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={document['filename']}"}
    )

@api_router.get("/estimates/{estimate_id}/documents")
async def get_estimate_documents(estimate_id: str):
    """Get all generated documents for an estimate"""
    documents = await db.generated_documents.find({"invoice_id": estimate_id}).to_list(100)
    return [{
        "id": doc['id'],
        "filename": doc['filename'],
        "generated_at": doc['generated_at']
    } for doc in documents]

# Template generation endpoints
@api_router.get("/templates/customers")
async def generate_customers_template():
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Create template showing only Name is required, others optional
    template_data = {
        "Name": ["John Doe", "Jane Smith", "Bob Wilson"],
        "Company name": ["Doe Enterprises", "", "Wilson Corp"],
        "Street Address": ["123 Main Street", "", "789 Pine St"],
        "City": ["New York", "", "Chicago"],
        "Province": ["NY", "", "IL"],
        "Country": ["USA", "", "USA"],
        "Zip": ["10001", "", "60601"],
        "Phone": ["(555) 123-4567", "", "(555) 123-4569"],
        "Email": ["john.doe@example.com", "", "bob@wilson.com"]
    }
    
    df = pd.DataFrame(template_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Customers', index=False)
        
        # Add instructions sheet
        instructions = pd.DataFrame({
            "Instructions": [
                "REQUIRED FIELDS:",
                "- Name: Customer's full name (e.g., 'John Smith') - REQUIRED",
                "",
                "ALL OTHER FIELDS ARE OPTIONAL:",
                "- Email: Valid email address",
                "- Company name: Business/company name",
                "- Phone: Contact phone number", 
                "- Street Address: Street address",
                "- City: City name",
                "- Province: Province/State",
                "- Country: Country name",
                "- Zip: Postal/ZIP code",
                "",
                "NOTES:",
                "- ONLY Name is required - everything else is optional",
                "- Empty rows will be skipped automatically",
                "- You can upload customers with just names if needed",
                "- If email is provided, it must be valid format",
                "- Name will be automatically split into first/last name",
                "- Maximum flexibility for your data imports"
            ]
        })
        instructions.to_excel(writer, sheet_name='Instructions', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=customers_template.xlsx"}
    )

@api_router.get("/templates/products")
async def generate_products_template():
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Create template matching the upload validation structure
    template_data = {
        "Part Name": ["Widget A", "Service B"],
        "Description": ["High-quality widget", "Professional consulting"],
        "Cost": [25.00, 75.00],
        "Tax Code": ["GST", "GST"],
        "Type": ["product", "service"],
        "Unit": ["pcs", "hour"]
    }
    
    df = pd.DataFrame(template_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Products', index=False)
        
        # Add instructions sheet
        instructions = pd.DataFrame({
            "Instructions": [
                "REQUIRED FIELDS (must be filled for each row):",
                "- Part Name: Product or service name",
                "- Cost: Price (numeric value, e.g., 25.00)",
                "- Tax Code: Tax code (e.g., GST, PST, EXEMPT)",
                "",
                "OPTIONAL FIELDS:",
                "- Description: Product/service description",
                "- Type: 'product' or 'service' (default: product)",
                "- Unit: Unit of measure (e.g., pcs, hour, kg)",
                "",
                "NOTES:",
                "- Cost must be a valid number",
                "- Type must be either 'product' or 'service'",
                "- Empty rows will be skipped",
                "- Fill at least the required fields for each item"
            ]
        })
        instructions.to_excel(writer, sheet_name='Instructions', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=products_template.xlsx"}
    )

@api_router.api_route("/templates/income", methods=["GET", "HEAD"])
async def generate_income_template():
    from io import BytesIO
    import pandas as pd
    from fastapi.responses import StreamingResponse
    
    # Create template with proper headers based on your uploaded template
    template_data = {
        "Date": ["2024-01-15"],
        "Payment Type": ["Invoice Payment"],
        "Name": ["Customer Name"],
        "Ref": ["INV-001"],
        "Subtotal": [100.00],
        "GST": [5.00],
        "PST": [6.00],
        "Total": [111.00]
    }
    
    df = pd.DataFrame(template_data)
    
    # Create BytesIO object
    excel_buffer = BytesIO()
    
    # Write to Excel
    with pd.ExcelWriter(excel_buffer, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Income', index=False)
    
    excel_buffer.seek(0)
    
    return StreamingResponse(
        BytesIO(excel_buffer.read()),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=income_template.xlsx"}
    )

# Export existing data endpoints

# Notification endpoints
@api_router.get("/notifications")
async def get_notifications():
    """Get all active notifications that are due (trigger_date <= now)"""
    now = datetime.utcnow()
    notifications = await db.notifications.find({
        "trigger_date": {"$lte": now},
        "is_dismissed": False
    }).sort("trigger_date", -1).to_list(100)
    # Remove MongoDB _id field
    for notification in notifications:
        notification.pop("_id", None)
    return notifications

@api_router.get("/notifications/count")
async def get_notification_count():
    """Get count of unread notifications that are due"""
    now = datetime.utcnow()
    count = await db.notifications.count_documents({
        "trigger_date": {"$lte": now},
        "is_read": False,
        "is_dismissed": False
    })
    return {"count": count}

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str):
    """Mark a notification as read"""
    result = await db.notifications.update_one(
        {"id": notification_id},
        {"$set": {"is_read": True}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Notification marked as read"}

@api_router.put("/notifications/{notification_id}/dismiss")
async def dismiss_notification(notification_id: str):
    """Dismiss a notification (hide it permanently)"""
    result = await db.notifications.update_one(
        {"id": notification_id},
        {"$set": {"is_dismissed": True}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Notification dismissed"}

@api_router.put("/notifications/read-all")
async def mark_all_notifications_read():
    """Mark all notifications as read"""
    now = datetime.utcnow()
    await db.notifications.update_many(
        {"trigger_date": {"$lte": now}, "is_read": False},
        {"$set": {"is_read": True}}
    )
    return {"message": "All notifications marked as read"}

@api_router.post("/notifications/test")
async def create_test_notification():
    """Create a test notification that triggers immediately (for testing only)"""
    notification = Notification(
        type=NotificationType.ESTIMATE_FOLLOWUP,
        title="Test Follow-up Reminder",
        message="This is a test notification. In production, this would appear 30 days after an estimate is sent.",
        reference_id="test-123",
        reference_number="EST-TEST",
        reference_type="estimate",
        trigger_date=datetime.utcnow()  # Trigger immediately
    )
    await db.notifications.insert_one(notification.dict())
    return {"message": "Test notification created", "id": notification.id}

# Dashboard stats
@api_router.get("/dashboard/stats")
async def get_dashboard_stats():
    # Check and update overdue invoices
    await check_and_update_overdue_invoices()
    
    # Invoice statistics
    total_invoices = await db.invoices.count_documents({})
    total_clients = await db.clients.count_documents({})
    total_products = await db.products.count_documents({})
    
    # Revenue calculations - MONTHLY REVENUE (this month's paid invoices only)
    # Calculate start and end of current month
    from datetime import datetime
    today = datetime.now()
    first_day_of_month = today.replace(day=1).date().isoformat()
    # Get last day of current month
    if today.month == 12:
        last_day_of_month = today.replace(day=31).date().isoformat()
    else:
        last_day_of_month = today.replace(month=today.month + 1, day=1).date()
        last_day_of_month = (last_day_of_month - timedelta(days=1)).isoformat()
    
    # Get paid invoices for THIS MONTH based on paid_date
    paid_invoices = await db.invoices.find({
        "status": "paid",
        "paid_date": {
            "$gte": first_day_of_month,
            "$lte": last_day_of_month
        }
    }).to_list(1000)
    total_revenue = sum(invoice.get("total_amount", 0) for invoice in paid_invoices)
    
    pending_invoices = await db.invoices.find({"status": {"$in": ["sent", "draft"]}}).to_list(1000)
    pending_amount = sum(invoice.get("total_amount", 0) for invoice in pending_invoices)
    
    overdue_invoices = await db.invoices.find({"status": "overdue"}).to_list(1000)
    overdue_amount = sum(invoice.get("total_amount", 0) for invoice in overdue_invoices)
    
    # Estimate statistics
    total_estimates = await db.estimates.count_documents({})
    
    draft_estimates = await db.estimates.find({"status": "draft"}).to_list(1000)
    draft_estimates_amount = sum(estimate.get("total_amount", 0) for estimate in draft_estimates)
    
    sent_estimates = await db.estimates.find({"status": "sent"}).to_list(1000)
    sent_estimates_amount = sum(estimate.get("total_amount", 0) for estimate in sent_estimates)
    
    accepted_estimates = await db.estimates.find({"status": "accepted"}).to_list(1000)
    accepted_estimates_amount = sum(estimate.get("total_amount", 0) for estimate in accepted_estimates)
    
    converted_estimates = await db.estimates.find({"status": "converted"}).to_list(1000)
    converted_estimates_count = len(converted_estimates)
    
    # Get estimates with explicit expired status
    expired_estimates = await db.estimates.find({"status": "expired"}).to_list(1000)
    expired_estimates_count = len(expired_estimates)
    
    # Get declined estimates
    declined_estimates = await db.estimates.find({"status": "declined"}).to_list(1000)
    declined_estimates_count = len(declined_estimates)
    
    return {
        "total_invoices": total_invoices,
        "total_clients": total_clients,
        "total_products": total_products,
        "total_revenue": total_revenue,
        "pending_amount": pending_amount,
        "overdue_amount": overdue_amount,
        "paid_invoices_count": len(paid_invoices),
        "pending_invoices_count": len(pending_invoices),
        "overdue_invoices_count": len(overdue_invoices),
        
        # Estimate statistics
        "total_estimates": total_estimates,
        "draft_estimates_count": len(draft_estimates),
        "draft_estimates_amount": draft_estimates_amount,
        "sent_estimates_count": len(sent_estimates),
        "sent_estimates_amount": sent_estimates_amount,
        "accepted_estimates_count": len(accepted_estimates),
        "accepted_estimates_amount": accepted_estimates_amount,
        "converted_estimates_count": converted_estimates_count,
        "declined_estimates_count": declined_estimates_count,
        "expired_estimates_count": expired_estimates_count
    }

# User Settings endpoints
@api_router.get("/settings", response_model=UserSettings)
async def get_settings(user_id: str = "default"):
    """Get user settings"""
    settings = await db.user_settings.find_one({"user_id": user_id})
    if not settings:
        # Create default settings
        default_settings = UserSettings(user_id=user_id)
        await db.user_settings.insert_one(default_settings.dict())
        return default_settings
    return UserSettings(**settings)

@api_router.post("/settings", response_model=UserSettings)
async def create_or_update_settings(settings: UserSettingsUpdate, user_id: str = "default"):
    """Create or update user settings"""
    existing = await db.user_settings.find_one({"user_id": user_id})
    
    if existing:
        # Update existing
        update_data = settings.dict(exclude_unset=True)
        update_data["updated_at"] = datetime.utcnow()
        await db.user_settings.update_one(
            {"user_id": user_id},
            {"$set": update_data}
        )
        updated = await db.user_settings.find_one({"user_id": user_id})
        return UserSettings(**updated)
    else:
        # Create new
        new_settings = UserSettings(user_id=user_id, **settings.dict(exclude_unset=True))
        await db.user_settings.insert_one(new_settings.dict())
        return new_settings

@api_router.post("/settings/upload-logo")
async def upload_logo(file: UploadFile = File(...), user_id: str = "default"):
    """Upload company logo"""
    # Check file type
    allowed_types = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif']
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Only PNG, JPEG, and GIF images are supported")
    
    # Read and encode file
    content = await file.read()
    logo_base64 = base64.b64encode(content).decode('utf-8')
    
    # Update settings with logo
    existing = await db.user_settings.find_one({"user_id": user_id})
    
    if existing:
        await db.user_settings.update_one(
            {"user_id": user_id},
            {"$set": {"logo": logo_base64, "updated_at": datetime.utcnow()}}
        )
    else:
        # Create new settings with logo
        new_settings = UserSettings(user_id=user_id, logo=logo_base64)
        await db.user_settings.insert_one(new_settings.dict())
    
    return {"message": "Logo uploaded successfully", "filename": file.filename}

# Invoice Template endpoints
@api_router.post("/templates/upload")
async def upload_template(file: UploadFile = File(...), user_id: str = "default"):
    """Upload invoice template"""
    if not file.filename.endswith('.docx'):
        raise HTTPException(status_code=400, detail="Only .docx files are supported")
    
    # Read file content
    content = await file.read()
    file_data_base64 = base64.b64encode(content).decode('utf-8')
    
    # Delete existing template for this user
    await db.invoice_templates.delete_many({"user_id": user_id})
    
    # Save new template
    template = InvoiceTemplate(
        user_id=user_id,
        filename=file.filename,
        file_data=file_data_base64
    )
    await db.invoice_templates.insert_one(template.dict())
    
    return {"message": "Template uploaded successfully", "filename": file.filename}

@api_router.api_route("/templates/download", methods=["GET", "HEAD"])
async def download_current_template(user_id: str = "default"):
    """Download current user's template"""
    template = await db.invoice_templates.find_one({"user_id": user_id})
    if not template:
        raise HTTPException(status_code=404, detail="No template found. Please upload a template first.")
    
    # Decode base64
    file_data = base64.b64decode(template['file_data'])
    
    return StreamingResponse(
        io.BytesIO(file_data),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={template['filename']}"}
    )

async def generate_default_template_doc():
    """Generate the default invoice template document"""
    doc = Document()
    
    # Set tight margins
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(0.4)
        section.bottom_margin = Inches(0.4)
        section.left_margin = Inches(0.6)
        section.right_margin = Inches(0.6)
    
    # Header table: Company info on left, Logo + Invoice details on right
    header_table = doc.add_table(rows=1, cols=2)
    header_table.autofit = False
    header_table.allow_autofit = False
    
    # Left column: Company info
    left_cell = header_table.rows[0].cells[0]
    left_cell.width = Inches(3.5)
    p = left_cell.paragraphs[0]
    p.text = "{{ company_name }}\n{{ company_phone_number }}\n{{ mailing_address }}\n{{ email_address }}\nGST Registration No.: {{ Tax_information }}"
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(0)
    
    # Right column: Logo placeholder + Invoice details
    right_cell = header_table.rows[0].cells[1]
    right_cell.width = Inches(3.0)
    
    # Logo placeholder in right cell
    p = right_cell.paragraphs[0]
    p.text = "[LOGO]"
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(6)
    
    # Invoice details below logo (right-aligned)
    p = right_cell.add_paragraph()
    p.text = "INVOICE {{ invoice_number }}\nDATE: {{ date_sent }}\nDUE: {{ due_date }}"
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.runs[0].font.size = Pt(9)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(0)
    
    # Remove table borders
    for row in header_table.rows:
        for cell in row.cells:
            cell._element.get_or_add_tcPr().append(parse_xml(r'<w:tcBorders xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>'))
    
    # Add spacing after header table
    doc.add_paragraph()
    
    # Customer line (below header table)
    p = doc.add_paragraph("INVOICE TO")
    p.runs[0].font.size = Pt(10)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(0)
    
    p = doc.add_paragraph("{{ Customer_Name }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(2)
    
    p = doc.add_paragraph("{% if customer_business_name %}{{ customer_business_name }}{% endif %}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(12)
    
    # Notes section (if present)
    p = doc.add_paragraph("{% if notes_described %}{{ notes_described }}{% endif %}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(12)
    
    # Activity header
    p = doc.add_paragraph("ACTIVITY                                   QTY          TAX          AMOUNT")
    p.runs[0].font.size = Pt(9)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(4)
    
    # Labour line
    p = doc.add_paragraph("Labour                                     {{ labour_hours }}          GST+PST      {{ labour_amount }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(2)
    
    # Material line
    p = doc.add_paragraph("Material                                                    GST+PST      {{ materials_amount }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(12)
    
    # Divider
    doc.add_paragraph("_" * 80)
    
    # Subtotal
    p = doc.add_paragraph("SUBTOTAL                                                                 {{ subtotal }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(2)
    
    # GST
    p = doc.add_paragraph("GST @ 5%                                                                 {{ GST_if_applied }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(2)
    
    # PST
    p = doc.add_paragraph("PST @ 6%                                                                 {{ PST_if_applied }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(12)
    
    # Total Due
    p = doc.add_paragraph("TOTAL DUE                                                                {{ total_owing }}")
    p.runs[0].font.size = Pt(10)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(12)
    
    # Divider
    doc.add_paragraph("_" * 80)
    
    # Payment Information section
    p = doc.add_paragraph("PAYMENT INFORMATION")
    p.runs[0].font.size = Pt(9)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(4)
    
    # Amount Paid
    p = doc.add_paragraph("AMOUNT PAID                                                              {{ amount_paid }}")
    p.runs[0].font.size = Pt(9)
    p.paragraph_format.space_after = Pt(2)
    
    # Remaining Balance
    p = doc.add_paragraph("REMAINING BALANCE                                                        {{ remaining_balance }}")
    p.runs[0].font.size = Pt(10)
    p.runs[0].bold = True
    p.paragraph_format.space_after = Pt(0)
    
    return doc

@api_router.api_route("/templates/default", methods=["GET", "HEAD"])
async def download_default_template():
    """Download blank default template - new layout with logo and invoice details on right"""
    doc = await generate_default_template_doc()
    
    # Save to bytes
    file_stream = io.BytesIO()
    doc.save(file_stream)
    file_stream.seek(0)
    
    return StreamingResponse(
        file_stream,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": "attachment; filename=invoice_template_blank.docx"}
    )

# Document Generation endpoint
import os
import tempfile
from pathlib import Path

# Create downloads directory if it doesn't exist
DOWNLOADS_DIR = Path("/tmp/swift_invoice_downloads")
DOWNLOADS_DIR.mkdir(exist_ok=True)

@api_router.post("/invoices/{invoice_id}/generate")
async def generate_invoice_document(invoice_id: str, user_id: str = "default"):
    """Generate invoice document using docxtpl (Jinja2 template)"""
    from docxtpl import DocxTemplate
    
    print(f"Generating invoice document for: {invoice_id}")
    
    # Get invoice
    invoice = await db.invoices.find_one({"id": invoice_id})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    
    # Get user settings
    settings = await db.user_settings.find_one({"user_id": user_id})
    if not settings:
        settings = UserSettings(user_id=user_id).dict()
    
    # Get template (or use default)
    template = await db.invoice_templates.find_one({"user_id": user_id})
    if not template:
        # Generate default template on the fly
        print("No custom template found, using default template")
        from io import BytesIO
        default_doc = await generate_default_template_doc()
        template_stream = BytesIO()
        default_doc.save(template_stream)
        template_stream.seek(0)
    else:
        # Decode custom template
        template_data = base64.b64decode(template['file_data'])
        template_stream = io.BytesIO(template_data)
    
    doc = DocxTemplate(template_stream)
    
    # Calculate labour and materials
    labour_hours = 0
    labour_amount = 0
    materials_amount = 0
    
    for item in invoice.get('items', []):
        product_name = item.get('product_name', '').lower()
        quantity = item.get('quantity', 0)
        unit_price = item.get('unit_price', 0)
        total = quantity * unit_price
        
        if 'journeyman' in product_name or 'labour' in product_name or 'labor' in product_name:
            labour_hours += quantity
            labour_amount += total
        else:
            materials_amount += total
    
    # Get client details for business name
    client_business_name = ''
    if invoice.get('client_id'):
        client = await db.clients.find_one({"id": invoice['client_id']})
        if client and client.get('business_name'):
            client_business_name = client['business_name']
    
    # Prepare context for Jinja2 template (using simple variable names)
    context = {
        # Company info
        'company_name': settings.get('business_name', ''),
        'Company_Name': settings.get('business_name', ''),  # Alternative capitalization
        'company_phone_number': settings.get('phone', ''),
        'mailing_address': settings.get('address', ''),
        'email_address': settings.get('email', ''),  # Changed from E-mail_address
        'Tax_information': settings.get('gst_registration', ''),
        
        # Invoice info
        'invoice_number': invoice['invoice_number'],
        'Invoice_number': invoice['invoice_number'],  # Alternative capitalization
        'Customer_Name': invoice['client_name'],
        'customer_business_name': client_business_name,  # Customer's company name
        'date_sent': invoice['issue_date'],  # Changed from date-sent
        'due_date': invoice.get('due_date', ''),  # Due date for invoice
        
        # Financial info (with and without $ signs)
        'subtotal': f"${invoice['subtotal']:.2f}",
        'GST_if_applied': f"${invoice['tax_breakdown']['gst_amount']:.2f}",
        'PST_if_applied': f"${invoice['tax_breakdown']['pst_amount']:.2f}",
        'total_owing': f"${invoice['total_amount']:.2f}",
        'amount_paid': f"${invoice.get('amount_paid', 0) + invoice.get('credit_applied', 0):.2f}",  # Combined payments
        'remaining_balance': f"${invoice.get('remaining_balance', invoice['total_amount']):.2f}",
        
        # Labour and materials
        'labour_hours': str(labour_hours),
        'total_labour_hours': str(labour_hours),
        'labour_amount': f"${labour_amount:.2f}",
        'materials_amount': f"${materials_amount:.2f}",
        'remaining_total': f"${materials_amount:.2f}",
        
        # Notes
        'notes_described': invoice.get('notes', '')
    }
    
    print(f"Rendering template with Labour: {labour_hours}hrs/${labour_amount:.2f}, Materials: ${materials_amount:.2f}")
    
    # Render the template
    doc.render(context)
    
    # Add logo to document if available
    if settings.get('logo'):
        try:
            from docx import Document as DocxDocument
            from docx.shared import Inches
            
            # Save rendered doc to temp stream
            temp_stream = io.BytesIO()
            doc.save(temp_stream)
            temp_stream.seek(0)
            
            # Reopen with python-docx to add logo
            doc_with_logo = DocxDocument(temp_stream)
            
            # Find [LOGO] placeholder in tables and replace with actual logo
            logo_data = base64.b64decode(settings['logo'])
            logo_stream = io.BytesIO(logo_data)
            
            logo_added = False
            for table in doc_with_logo.tables:
                for row in table.rows:
                    for cell in row.cells:
                        if '[LOGO]' in cell.text:
                            # Find and replace only the [LOGO] paragraph
                            for i, para in enumerate(cell.paragraphs):
                                if '[LOGO]' in para.text:
                                    # Clear only this paragraph
                                    for run in para.runs:
                                        run.text = ''
                                    
                                    # Add logo to this paragraph
                                    para.alignment = 2  # Right align within cell
                                    logo_run = para.add_run()
                                    logo_run.add_picture(logo_stream, width=Inches(settings.get('logo_size', 2.5)))
                                    logo_added = True
                                    print("✅ Logo added to document body (right side)")
                                    break
                            break
                    if logo_added:
                        break
                if logo_added:
                    break
            
            # Save with logo
            output_stream = io.BytesIO()
            doc_with_logo.save(output_stream)
            output_stream.seek(0)
            
        except Exception as e:
            print(f"Logo error: {e}")
            # If logo fails, continue without it
            output_stream = io.BytesIO()
            doc.save(output_stream)
            output_stream.seek(0)
    else:
        # Save to BytesIO
        output_stream = io.BytesIO()
        doc.save(output_stream)
        output_stream.seek(0)
    
    # Save to file
    filename = f"Invoice_{invoice['invoice_number']}_{invoice_id[:8]}.docx"
    file_path = DOWNLOADS_DIR / filename
    
    with open(file_path, 'wb') as f:
        f.write(output_stream.getvalue())
    
    print(f"Document saved to: {file_path}")
    
    # Return download info
    return {
        "message": "Document generated successfully",
        "filename": filename,
        "download_url": f"/download/{filename}",
        "file_size": file_path.stat().st_size
    }

@api_router.get("/download/{filename}")
async def download_file(filename: str):
    """Download a generated document file"""
    file_path = DOWNLOADS_DIR / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        path=str(file_path),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@api_router.api_route("/invoices/{invoice_id}/download-latest", methods=["GET", "HEAD"])
async def download_latest_invoice_document(invoice_id: str):
    """Download the latest generated document for an invoice"""
    # Get the latest document for this invoice
    document = await db.generated_documents.find_one({"invoice_id": invoice_id})
    if not document:
        raise HTTPException(status_code=404, detail="No generated document found. Please generate a document first.")
    
    file_data = base64.b64decode(document['file_data'])
    
    return StreamingResponse(
        io.BytesIO(file_data),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={document['filename']}"}
    )

@api_router.get("/invoices/{invoice_id}/documents")
async def get_invoice_documents(invoice_id: str):
    """Get all generated documents for an invoice"""
    documents = await db.generated_documents.find({"invoice_id": invoice_id}).to_list(100)
    return [{
        "id": doc['id'],
        "filename": doc['filename'],
        "generated_at": doc['generated_at']
    } for doc in documents]

@api_router.api_route("/documents/{doc_id}/download", methods=["GET", "HEAD"])
async def download_generated_document(doc_id: str):
    """Download a generated document"""
    document = await db.generated_documents.find_one({"id": doc_id})
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    file_data = base64.b64decode(document['file_data'])
    
    return StreamingResponse(
        io.BytesIO(file_data),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={document['filename']}"}
    )

@api_router.post("/invoices/generate-bulk")
async def generate_bulk_invoices(invoice_ids: List[str], user_id: str = "default"):
    """Generate documents for multiple invoices"""
    results = []
    errors = []
    
    for invoice_id in invoice_ids:
        try:
            # Generate document for each invoice
            invoice = await db.invoices.find_one({"id": invoice_id})
            if not invoice:
                errors.append({"invoice_id": invoice_id, "error": "Invoice not found"})
                continue
            
            # Call the generate function logic here (simplified)
            settings = await db.user_settings.find_one({"user_id": user_id})
            template = await db.invoice_templates.find_one({"user_id": user_id})
            
            if not template:
                errors.append({"invoice_id": invoice_id, "error": "No template found"})
                continue
            
            # Generate (reusing logic from single generate)
            template_data = base64.b64decode(template['file_data'])
            doc = Document(io.BytesIO(template_data))
            
            # Calculate labour and parts
            labour_hours = 0
            labour_total = 0
            parts_total = 0
            
            for item in invoice['items']:
                item_name_lower = item['product_name'].lower()
                if any(word in item_name_lower for word in ['journeyman', 'labour', 'labor', 'hour']):
                    labour_hours += item['quantity']
                    labour_total += item['total']
                else:
                    parts_total += item['total']
            
            # Create replacement dictionary
            replacements = {
                "(Company Name)": settings.get('business_name', '') if settings else "",
                "(company phone number)": settings.get('phone', '') if settings else "",
                "(mailing address)": settings.get('address', '') if settings else "",
                "(E-mail address)": settings.get('email', '') if settings else "",
                "(#)": invoice['invoice_number'],
                "(date sent)": invoice['issue_date'] if isinstance(invoice['issue_date'], str) else invoice['issue_date'].strftime('%Y-%m-%d'),
                "(Customer Name)": invoice['client_name'],
                "(Billing information)": invoice.get('client_address', '') or '',
                "(Tax information)": settings.get('gst_registration', '') if settings else '',
                "(Note from invoice applied to here)": invoice.get('notes', ''),
                "(total labour hours)": f"{labour_hours:.1f}",
                "($ total)": f"${labour_total:.2f}",
                "(remaining total $)": f"${parts_total:.2f}",
                "($ subtotal)": f"${invoice['subtotal']:.2f}",
                "(GST if applied)": f"${invoice['tax_breakdown']['gst_amount']:.2f}",
                "(PST if applied)": f"${invoice['tax_breakdown']['pst_amount']:.2f}",
                "($ total owing)": f"${invoice['total_amount']:.2f}",
            }
            
            # Function to replace text preserving formatting
            def replace_text_in_runs(paragraph, replacements):
                full_text = ''.join(run.text for run in paragraph.runs)
                for old_text, new_text in replacements.items():
                    if old_text in full_text:
                        full_text = full_text.replace(old_text, new_text)
                if paragraph.runs:
                    first_run = paragraph.runs[0]
                    for run in paragraph.runs[1:]:
                        run.text = ''
                    first_run.text = full_text
            
            # Replace in paragraphs
            for paragraph in doc.paragraphs:
                replace_text_in_runs(paragraph, replacements)
            
            # Replace in tables
            for table in doc.tables:
                for row in table.rows:
                    for cell in row.cells:
                        for paragraph in cell.paragraphs:
                            replace_text_in_runs(paragraph, replacements)
            
            # Replace in headers/footers
            for section in doc.sections:
                for paragraph in section.header.paragraphs:
                    replace_text_in_runs(paragraph, replacements)
                for paragraph in section.footer.paragraphs:
                    replace_text_in_runs(paragraph, replacements)
            
            output = io.BytesIO()
            doc.save(output)
            
            generated_doc = GeneratedDocument(
                invoice_id=invoice_id,
                invoice_number=invoice['invoice_number'],
                filename=f"Invoice_{invoice['invoice_number']}.docx",
                file_data=base64.b64encode(output.getvalue()).decode('utf-8')
            )
            await db.generated_documents.insert_one(generated_doc.dict())
            
            results.append({"invoice_id": invoice_id, "invoice_number": invoice['invoice_number'], "status": "success"})
        except Exception as e:
            errors.append({"invoice_id": invoice_id, "error": str(e)})
    
    return {
        "generated": len(results),
        "failed": len(errors),
        "results": results,
        "errors": errors
    }

# Include the router in the main app
app.include_router(api_router)

# Startup event to verify database connection
@app.on_event("startup")
async def startup_db_client():
    """Verify database connection on startup"""
    try:
        # Test database connection
        await db.command('ping')
        logger.info("✅ Successfully connected to MongoDB")
    except Exception as e:
        logger.warning(f"⚠️ MongoDB connection warning on startup: {e}")
        logger.info("Application will continue, but database operations may fail")

# Health check endpoint for Kubernetes deployment
@app.get("/health")
async def health_check():
    """Health check endpoint for Kubernetes liveness and readiness probes"""
    return {
        "status": "healthy",
        "service": "swift-invoice-api",
        "timestamp": datetime.utcnow().isoformat()
    }

# Readiness check with database connectivity verification
@app.get("/ready")
async def readiness_check():
    """Readiness check endpoint that verifies database connectivity"""
    try:
        # Test database connection with timeout
        await db.command('ping')
        return {
            "status": "ready",
            "service": "swift-invoice-api",
            "database": "connected",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Database readiness check failed: {e}")
        raise HTTPException(
            status_code=503,
            detail={
                "status": "not_ready",
                "service": "swift-invoice-api",
                "database": "disconnected",
                "error": str(e)
            }
        )

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
