# Swift Invoice - Product Requirements Document

## Original Problem Statement
Swift Invoice is a full-stack invoicing application for managing estimates and invoices. The application allows users to create, view, edit, and manage estimates and invoices with features like document generation, payment tracking, and status management.

## Core Requirements

### Estimates Management
1. Create, edit, and delete estimates
2. View estimate details with correct labels (Expiry Date, Estimate Summary, Cancel Estimate)
3. Generate & Download estimate documents (.docx format)
4. Status management (Draft, Sent, Accepted, Declined, Expired, Converted)
5. Notes section for additional information

### Invoices Management
1. Create, edit, and delete invoices
2. View invoice details with correct labels (Due Date, Payment Summary, Cancel Invoice)
3. Generate & Download invoice documents (.docx format)
4. Payment tracking (partial payments, overpayments, credit management)
5. Status management (Draft, Sent, Partially Paid, Paid, Overpaid, Overdue, Cancelled)

### Document Generation
- Uses python-docx-template for .docx generation
- Template-based generation with company info, client details, items, and totals
- Download ready section appears after generation

## Tech Stack
- **Frontend:** React with Tailwind CSS, Shadcn UI components
- **Backend:** FastAPI (Python)
- **Database:** MongoDB
- **Document Generation:** python-docx-template (requires setuptools==58.2.0)

## What's Been Implemented

### December 2025
- Created dedicated `EstimateViewPage.jsx` to mirror `InvoiceViewPage.jsx` with estimate-specific naming
- Fixed "Generate & Download" feature for estimates that wasn't working from UI
- Correct labels: "Expiry Date" instead of "Due Date", "Estimate Summary" instead of "Payment Summary", "Cancel Estimate" instead of "Cancel Invoice"
- Added `/api/estimates/{estimate_id}/documents` backend endpoint
- Added accessibility improvements to delete confirmation dialog
- In-app notification system for estimate reminders (30 days after marked "sent")
- Delete estimate functionality with confirmation dialog
- Added dedicated "Notes / Work Provided" card section on CreateEstimatePage (matching invoice layout)
- Notes section now displays prominently on EstimateViewPage when notes exist
- Fixed download functionality to use direct `<a>` link for reliable browser downloads (two-step: Generate → Download)

## Architecture

```
/app/
├── backend/
│   ├── server.py       # FastAPI app, all API endpoints
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── EstimateViewPage.jsx  # Dedicated estimate view
│   │   │   ├── InvoiceViewPage.jsx   # Invoice view
│   │   │   ├── EstimatesPage.jsx     # Estimates list
│   │   │   ├── CreateEstimatePage.jsx
│   │   │   ├── InvoicesPage.jsx      # Invoices list
│   │   │   ├── CreateInvoicePage.jsx
│   │   │   └── Navbar.jsx
│   │   └── App.js       # Main React router
│   └── package.json
└── memory/
    └── PRD.md
```

## Key API Endpoints

### Estimates
- `GET /api/estimates` - List all estimates
- `GET /api/estimates/{id}` - Get estimate details
- `POST /api/estimates` - Create estimate
- `PUT /api/estimates/{id}` - Update estimate
- `DELETE /api/estimates/{id}` - Delete estimate
- `PUT /api/estimates/{id}/status` - Update estimate status
- `POST /api/estimates/{id}/generate` - Generate estimate document
- `GET /api/estimates/{id}/documents` - Get generated documents list

### Invoices
- `GET /api/invoices` - List all invoices
- `GET /api/invoices/{id}` - Get invoice details
- `POST /api/invoices` - Create invoice
- `PUT /api/invoices/{id}` - Update invoice
- `DELETE /api/invoices/{id}` - Delete invoice
- `PUT /api/invoices/{id}/status` - Update invoice status
- `POST /api/invoices/{id}/generate` - Generate invoice document
- `GET /api/invoices/{id}/documents` - Get generated documents list

## Database Collections
- `estimates` - Estimate records
- `invoices` - Invoice records
- `clients` - Client information
- `products` - Products/services
- `generated_documents` - Generated .docx files (base64 encoded)
- `notifications` - In-app notifications

## Backlog / Future Tasks
- None currently pending

## Known Issues
- None currently

## Critical Dependencies
- `setuptools==58.2.0` - Required for document generation (DO NOT upgrade)
