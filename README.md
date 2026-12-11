# Invoice Generator

A web app (PWA) for making invoices on a phone or computer and downloading them as PDF.

**Live app:** https://sudesh1005.github.io/invoice-generator/

## Features

- **Template, set up once:** logo, address, phone, GSTIN, bank details, payment QR (made from a UPI ID with the invoice amount, or an uploaded QR image), signature, terms, theme color. More than one template is supported.
- **Invoices:** customer, products with quantity, unit (Pcs, Kg, Litre, Box and more, or any typed unit) and price, optional GST per invoice (CGST + SGST or IGST; with more than one GST rate, a small rate-wise "Tax summary" table keeps the totals short; "Reverse Charge: No"), discount in % or ₹, round off, amount in words.
- **Invoice numbers:** set by the app, in order with no gaps and never repeated, e.g. `INV-0001/26-27`. Numbering starts again each financial year (1 April); this can be turned off in Settings.
- **Quotations:** switch between Invoice and Quotation on the New Invoice page. Quotations have their own numbers (e.g. `QT-0001/26-27`, prefix set in Settings), a "Valid until" date (15 days by default), GST only when turned on, and no payment QR. Mark them Accepted or Rejected (past the valid date they show as Expired), and turn one into an invoice in one tap: the invoice is filled in and shows "Quotation Ref".
- **Payments:** when making an invoice, choose Full, Part (amount, date, mode) or Credit (nothing paid yet). Add more payments later on the invoice page; each is listed with its date, and the balance updates. Invoices show Paid, Part paid, Unpaid or Overdue; the PDF shows Paid and Balance Due. History filters Unpaid / Paid and shows the pending total, and the Dues tab lists what each customer still owes, with their unpaid invoices and payments by date. Invoices made before payments were tracked can be marked paid in one go. A WhatsApp icon (Dues list, customer page, invoice page) opens WhatsApp with a ready message such as "Hi, Ravi Stores, INV-0001 (05 Dec) balance ₹2,000 pending." to the customer's number; you tap Send, and the app notes when each customer was last reminded. History and Dues show it on every unpaid row (red "Not reminded yet", amber when the last reminder is 7 or more days old, grey otherwise; the days can be changed in Settings), and Dues lists the customers to remind first.
- **Preview and PDF:** A4 preview, PDF download (real text, so it can be selected and searched; English and Tamil), share on mobile.
- **History:** separate Invoices and Quotations tabs; search, edit and duplicate. A quotation that was not turned into an invoice can be deleted. An invoice is never deleted: it is cancelled instead (kept, stamped CANCELLED, number not reused, left out of totals).
- **Products:** save products once (name, price, unit, GST %, HSN) in the Products tab. On an invoice, tap the product box to pick from a dropdown (most used first), or type any name. New names are saved automatically.
- **Customers:** saved customers fill in as you type.
- **Storage:** shows how much space the app uses, and asks the browser not to delete the data.
- **Backup and restore:** export all data (invoices, quotations, payments, templates, products, customers) as one JSON file and restore it on any device.
- **Google Drive backup:** each user connects their own Google account. Data is saved automatically to an "Invoice Generator" folder in their Drive: one compressed main file, plus small files in a "changes" folder holding only what changed in each save (folded into the main file once a day), and one copy per day kept for 10 days, and comes back on any phone signed in to the same account. No server: the browser talks to Google directly, with the `drive.file` permission only.

All data stays in the browser on your device (IndexedDB). There is no server and no login. Currency is INR (₹) only.

## Run locally

```bash
npm install
npm run dev
```

## Google Drive setup

The OAuth client ID is in `src/lib/drive.js`. In Google Cloud (Google Auth Platform):

- Data access: scope `https://www.googleapis.com/auth/drive.file`.
- Audience: while the app is in **Testing**, only the emails listed under Test users can connect (up to 100).
- Clients: a Web application client with these JavaScript origins: `https://sudesh1005.github.io` and `http://localhost:5173`.
- Google Drive API enabled.

## Deploy to GitHub Pages

```bash
npm run deploy
```

This builds the app for `/invoice-generator/` and pushes `dist` to the `gh-pages` branch.

## Built with

React, Vite, Tailwind CSS, vite-plugin-pwa, @react-pdf/renderer, qrcode, idb-keyval.

PDFs are real text (selectable and searchable). Fonts: Noto Sans and Noto Sans Tamil, SIL Open Font License (`src/assets/fonts/OFL.txt`), cut down to Latin, ₹ and Tamil.
