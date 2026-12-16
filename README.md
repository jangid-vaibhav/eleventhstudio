# Bahi, by Eleventh Studio

**Bahi** (from *bahi-khata*, the traditional Indian account book) is simple billing for design studios, made by **Eleventh Studio** (architecture & interior design). It replaces Tally for our needs:
GST invoices and payment requests, payments, who-owes-what, GST report for the CA, and all old bills and project papers in one searchable place.

Each business that signs in answers three short setup questions (name, GST, invoice numbering) and then sees only its own details and data.
The app's name lives in one place: `src/lib/brand.js` (plus the `<title>` in `index.html` and `public/manifest.webmanifest`).

- Runs in the browser (phone or computer) and works **offline**: after one visit the app opens without internet (with your PIN), and changes are saved to Drive when you're back online.
- Data lives in **your own Google Drive**, in a folder called **Bahi** (a folder from an earlier version, *Folio* or *11 Studio Billing*, is renamed automatically).
- Light and dark themes (sun/moon button at the top), or follow the device.
- The website is hosted free on **GitHub Pages**. The repository holds **only code, never business data**.

---

## Where is the data stored?

| What | Where |
|---|---|
| Clients, projects, bills, payments, old-record notes, settings | `Bahi/data.json` in your Google Drive |
| Invoice PDFs | `Bahi/Invoices/<year>/<month>/` |
| Uploaded originals (old invoices, handover papers…) | `Bahi/Imports/` |
| Weekly safety copies | `Bahi/Backups/` |
| Working copy for offline use | The browser on each device (IndexedDB) |

**Why Google Drive and not GitHub?** A GitHub Pages site must come from a *public* repository on the free plan, so client names, GSTINs and amounts must never go there. Writing to GitHub from a browser would also need a secret token stored in the browser. Google Drive is private to you, free up to 15 GB, and simple to back up.
Size: the data file grows about 1 MB per few thousand bills, and a PDF is about 50–100 KB. Even hundreds of bills a year use only a few hundred MB over many years.

The app uses the `drive.file` permission only, so it can see **only the files it created**. Nothing else in your Drive is visible to it.

## Who can open it?

The link can be public. The data is still private:

1. The app opens with **Sign in with Google**.
2. Only the emails in the `ALLOWED_EMAILS` GitHub secret get past the lock. Only a SHA-256 hash of each email is built into the site, never the email itself.
3. Even without that list, another Google account would see only its *own* empty Drive, never yours.
4. Optional **PIN** (Settings → Lock) to open the app on your own device when offline.

**Letting other businesses use Bahi:** each Google account gets its own folder in its own Drive, so businesses never see each other's data.
To open the app to people outside the list, delete the `ALLOWED_EMAILS` secret and re-run the deploy, and in Google Cloud click **Publish app**
(otherwise only the *Test users* listed there can sign in).

---

## Setup (one time, about 20 minutes)

### 1. Google Cloud: get an OAuth Client ID

1. Go to <https://console.cloud.google.com/> and create a project, e.g. **Bahi**.
2. **APIs & Services → Library**: search for **Google Drive API** and click **Enable**.
3. **APIs & Services → OAuth consent screen** (also called *Google Auth Platform → Branding / Audience*):
   - User type: **External**. App name: *Bahi*. Add your email as support and developer contact.
   - **Data access / Scopes**: add `.../auth/drive.file` (*See, edit, create and delete only the specific Google Drive files you use with this app*).
   - **Audience → Test users**: add your own Gmail address (and anyone else allowed). In *Testing* mode only test users can sign in. That is fine for a private tool, but Google asks testers to sign in again every 7 days. To avoid that, click **Publish app**. `drive.file` is a non-sensitive scope, so no Google review is needed.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Web application**
   - **Authorised JavaScript origins**:
     - `https://<your-github-username>.github.io`
     - `http://localhost:5173` (only if you run it on your computer)
   - No redirect URIs are needed.
5. Copy the **Client ID** (looks like `1234-abc.apps.googleusercontent.com`). It is a public value, not a password. **Never create or paste a client *secret* anywhere in this project.**

### 2. GitHub: publish the site

1. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **Settings → Secrets and variables → Actions**:
   - **Variables** tab → *New repository variable* → `GOOGLE_CLIENT_ID` = the Client ID from step 1.
   - **Secrets** tab → *New repository secret* → `ALLOWED_EMAILS` = `you@gmail.com` (comma-separate several).
3. Push to `main` (or **Actions → Deploy to GitHub Pages → Run workflow**). After about a minute the site is at
   `https://<your-github-username>.github.io/<repository-name>/`. For this repository that is
   **https://jangid-vaibhav.github.io/eleventhstudio/**.

> On a free GitHub plan, Pages works only for a **public** repository. That is fine because the repository contains only code. All data stays in Google Drive.

### 3. First use

1. Open the site → **Sign in with Google** → allow access.
2. **Settings**: address, GSTIN (the state fills in by itself), PAN, *GST registered from* date, bank details and UPI ID (bills then carry a *Scan to pay* QR code for the amount due).
   Upload the stamp and signature: photograph them on white paper and the background is removed automatically. If marks remain, pick **Strong**.
   Upload your logo during setup or in Settings.
   > Never add the stamp or signature to this repository. They are uploaded in Settings and kept only in your Drive.
3. Add clients → make your first bill.

---

## Daily use

The app has five places: **Home**, **Bills**, **Clients**, **Reports**, **Settings**.

- **New bill → Invoice**: a GST tax invoice. If the date is before your GST registration it becomes an invoice without GST by itself.
- **New bill → Payment request** (a *proforma invoice*): asks for money first. GST is shown but is due only once you're paid. When the money arrives, tap **Payment received**: it becomes a tax invoice with the next number, dated on the payment day.
- **Bills** lists everything (new bills, payment requests and old imported bills) with three filters: **All**, **Paid**, **Not paid**.
- **Payment received**: from Home or any client. If the client kept back TDS, enter it. TDS counts as paid.
- **On a bill**: Download PDF, **Share** (WhatsApp, mail… from your phone's share sheet), and in the ••• menu: edit, **make a copy** (for the next stage of the same project), send a **WhatsApp reminder** with your bank and UPI details, cancel or delete.
- **Clients** hold everything about a client: their **projects** (fee, billed, received), bills, payments and **documents** (agreements, handover and completion papers). Money is tracked per client.
- **Reports**: GST files (GSTR-1 style CSVs) for the CA, income summary per financial year, client statements as PDF.
- **Search** (top bar): clients, bills, amounts, GSTINs, and words *inside* documents.

### Moving old data in

- **Bills → Import old bills**: drop PDFs, photos or an Excel/CSV register. The app reads client, date, invoice number, amounts and GSTIN. **You check every row** before saving. They then show under **Bills** like any other bill, with their original number, marked *Old bill*, and **Original bill** opens the original file (kept in `Drive/Bahi/Imports`).
- **Documents** (on a client's page): for papers that are not bills (handover and completion papers, agreements, notes). Photos and scanned PDFs are read with OCR so their text is searchable. Word `.docx`, Excel and text files are read too.
- Files on SharePoint/OneDrive: open the folder → **Download** (it comes as a zip) → unzip → drag the bills into *Import old bills* and the rest into a client's *Documents*.
- Old `.xls` files: open in Excel and *Save As* `.xlsx` first.

---

## How the GST maths works

All money is stored in **whole paise** (integers), so there are no floating-point errors.

- Line amount = qty × rate, rounded to the paisa.
- Tax is worked out on the total taxable value.
- **Same state** (your state = place of supply): CGST = SGST = half the rate each, **each rounded separately** (so CGST+SGST can differ from IGST by 1 paisa, which is correct).
- **Other state**: IGST at the full rate.
- Rounding is half-up to the paisa. The grand total is rounded to the nearest rupee (50 paise goes up) and the difference shows as *Round off*. This can be turned off in Settings.
- **Place of supply** defaults to the project's *site state* if set, otherwise the client's state. For work on immovable property, GST law usually treats the site's location as the place of supply. Check with your CA for unusual cases.
- Numbers look like `PREFIX/25-26/001` and start again at 001 every April. Payment requests (proformas) use `PI/25-26/001`.
- Amount in words uses the Indian system (lakh, crore).

These rules are covered by automated tests in `tests/` (`npm test`).

---

## Developing

```bash
npm install
cp .env.example .env.local   # put your Client ID in it
npm run dev                  # http://localhost:5173
npm test                     # invoice maths, reports, import, sync tests
npm run build
```

### File structure

```
.github/workflows/deploy.yml   Build, test and publish to GitHub Pages on push to main
index.html, public/            Page shell, app manifest
sw-template.js                 Offline support: saves the app's own files on the device (never data)
src/
  main.jsx, App.jsx            Start-up, routes, navigation, lock
  styles.css                   Tailwind v4 theme: colours from the logo (graphite #36383C, marigold #F7941D),
                               light (default) and dark
  components/ui/               shadcn/ui-style building blocks (Radix UI + Tailwind): button, input,
                               card, badge, dialog (bottom sheet on phones), tabs, dropdown menu
  components/ui.jsx            The app's kit built on them: Page, fields, money input, lists, sheets
                               Icons: lucide-react. Toasts: sonner. Fonts: Mulish (text) and Anek Latin
                               (headings, figures); the PDFs use the same two from public/fonts (SIL OFL).
  pages/                       One file per screen (Home, Bills, BillEdit, BillView, Clients,
                               ClientView, ProjectView, Payments, Reports, Import, Records,
                               RecordView, Settings, Search, Lock)
  lib/
    money.js                   Paise maths, ₹1,23,456.00 format, amount in words
    gst.js                     State codes, GSTIN check, CGST/SGST/IGST calculation
    fy.js                      Financial year (Apr–Mar), dates, invoice numbering
    model.js                   Data shape, balances, dashboard, proforma → tax invoice
    reports.js                 GSTR-1 tables, income summary, client statement
    pdfDocs.js                 Invoice and statement PDF layouts
    importParse.js             Reads invoice details out of text / spreadsheet rows
    extract.js                 PDF text, OCR for photos, Excel/CSV/Word reading (in the browser)
    search.js                  Search across everything
    merge.js                   Combines offline changes with the Drive copy
    store.jsx                  Local storage + Google Drive sync + upload queue
    drive.js                   Google sign-in and Drive calls
    lock.js                    Email allow-list and PIN
    images.js                  Removes the paper background from stamp/signature (colour to alpha)
tests/                         Automated tests with sample data
```

### Data model (`data.json`)

```js
{
  schemaVersion: 1,
  business: { name, tagline, address, stateCode, gstin, pan, phone, email, website,
              gstRegisteredFrom, defaultSac: "998391", defaultGstRate: 18,
              invoicePrefix: "11S", proformaPrefix: "PI", roundToRupee: true, terms,
              bank: { accountName, accountNumber, ifsc, bankName, branch, upi },
              logo, stamp, signature /* PNG data URLs */, updatedAt },
  clients:  [{ id, name, gstin, stateCode, address, contactPerson, phone, email, notes, createdAt, updatedAt }],
  projects: [{ id, clientId, name, location, siteStateCode, fee /* paise before GST, or null */,
               status, startDate, notes, ... }],
  invoices: [{ id, billType: "proforma" | "tax" | "nongst", number, date, clientId, projectId,
               placeOfSupply, gstRate, taxType: "intra" | "inter" | "none",
               items: [{ description, sac, qty, rate, amount }],
               totals: { taxable, cgst, sgst, igst, tax, roundOff, total },   // all paise
               notes, reference, cancelled, convertedTo /* proforma → invoice id */,
               fromProforma, imported, fixedTotals, sourceRecordId, pdfFileId, ... }],
  payments: [{ id, date, amount, tds, mode, reference, notes, clientId, projectId, invoiceId, ... }],
  records:  [{ id, title, kind, year, clientId, projectId, tags, notes,
               text /* words found in the files, for search */,
               files: [{ key, name, size, type, driveId }], ... }]
}
```

Every record has `createdAt` and `updatedAt`. A deleted record stays as `{ id, deleted: true, updatedAt }` so the deletion reaches other devices. When two devices change data offline, the newer version of each record wins.

### Privacy rules for this repository

- No client data, backups, invoices or `.env` files are committed (see `.gitignore`).
- No API keys or client secrets anywhere. The only Google value is the public OAuth Client ID, passed in at build time.
- Uploaded files are read **inside the browser**. They are sent only to your Google Drive. Photo text recognition (OCR) downloads its English language file once from a public CDN. Your images are not uploaded anywhere.
