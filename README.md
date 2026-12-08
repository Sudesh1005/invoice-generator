# Invoice Generator

A web app (PWA) for making invoices on a phone or computer and downloading them as PDF.

**Live app:** https://sudesh1005.github.io/invoice-generator/

## Features

- **Template, set up once:** logo, address, phone, GSTIN, bank details, payment QR (made from a UPI ID with the invoice amount, or an uploaded QR image), signature, terms, theme color. More than one template is supported.
- **Invoices:** customer, products with quantity and price, optional GST per invoice (CGST + SGST or IGST), discount in % or ₹, round off, amount in words.
- **Preview and PDF:** A4 preview, PDF download (real text, so it can be selected and searched; English and Tamil), share on mobile.
- **History:** search, edit, duplicate and delete saved invoices.
- **Products:** save products once (name, price, GST %, HSN) in the Products tab. On an invoice, tap the product box to pick from a dropdown (most used first), or type any name. New names are saved automatically.
- **Customers:** saved customers fill in as you type.
- **Storage:** shows how much space the app uses, and asks the browser not to delete the data.
- **Backup and restore:** export all data as one JSON file and restore it on any device.

All data stays in the browser on your device (IndexedDB). There is no server and no login. Currency is INR (₹) only.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages

```bash
npm run deploy
```

This builds the app for `/invoice-generator/` and pushes `dist` to the `gh-pages` branch.

## Built with

React, Vite, Tailwind CSS, vite-plugin-pwa, @react-pdf/renderer, qrcode, idb-keyval.

PDFs are real text (selectable and searchable). Fonts: Noto Sans and Noto Sans Tamil, SIL Open Font License (`src/assets/fonts/OFL.txt`), cut down to Latin, ₹ and Tamil.
