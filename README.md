# CHONDE MEDICAL STORE

A pharmacy and medical-store management dashboard built with React and Vite.

## Current features
- Medicine inventory with batch, supplier, quantity, reorder level, expiry date and unit price.
- Add medicine records.
- Low-stock alerts and expiry monitoring.
- Basic dispensing that reduces stock and records transactions.
- Overview dashboard, supplier summary and basic reports.
- Browser local storage for demonstration data.

## Run locally
```bash
npm install
npm run dev
```

## Important limitations
This is an early demonstration, not a production pharmacy system. Data is stored only in the current browser. It does not yet provide authentication, a secure shared database, role permissions, audit trails, validated prescription workflows, controlled-medicine controls, backups or regulatory compliance. Do not use it to manage real patient records or real dispensing decisions.

## Planned next steps
1. Add a secure backend database and authentication.
2. Add supplier contacts and purchase orders.
3. Add batch-level stock receiving, adjustments and returns.
4. Add user roles, audit logs and reporting exports.
5. Add automated tests and deployment configuration.
