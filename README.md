# Accufix Auto website

The website for **Accufix Auto LLC**: mobile auto body, mechanical and maintenance service in Jacksonville, FL.

It is one plain HTML page with no build step. Open `index.html` in a browser to see it.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole site: layout, styles and the small script |
| `admin/` | The staff admin at `/admin`: requests, jobs, estimates, invoices, payments, schedule, customers, vehicles, parts, labor guide, trouble codes, reminders, reports, settings |
| `firebase-config.js` | Firebase keys and the list of admin Google accounts. Empty = demo mode. |
| `sign/` | The page customers open from a texted link to review and sign an estimate on their own phone |
| `firestore.rules` | Database security rules to paste into Firebase |
| `assets/` | Images. The header uses a text logo ("ACCUFIX AUTO") until a new logo is made. The old logo says "Auto Works", so it no longer matches the business name. |

## Quick edits

Most content lives in one block near the bottom of `index.html`, between the `Edit services here` and the dashed comment lines:

- `groups`: the three service types (Body, Mechanical, Regular maintenance) and the services listed under each. The request form's dropdown is built from this list.
- `towns`: the service-area chips.
- `hrs`: business hours. `1` is Monday and `6` is Saturday, and hours use a 24-hour clock, so `[8,18]` means 8 am to 6 pm. Leave a day out to show it as Closed.
- `phoneText`: the number shown in a finished request.

The phone number also appears in the page text and `tel:` links. Search for `333-6070` and replace every match.

To swap in a logo image later, replace the `<span class="txt">` inside `<a class="logo">` with `<img src="assets/logo.png" alt="Accufix Auto">`.

## Admin (`/admin`)

Open `admin/` in the browser. Until Firebase is set up it runs in **demo mode** with sample data, saved only in that browser. Nothing in demo mode is shared or backed up.

What's in it:

- **Job board (main screen):** big tap-friendly cards for Today, Coming up, Needs a date and Waiting on payment, showing progress, approval, parts status and what's owed
- **Job overview:** one screen with progress and next steps, call/text/directions, vehicle, notes and codes, estimate or invoice totals, the signed estimate, and recent photos
- **Work tracker:** phases that change with the job type (body, mechanical or maintenance) and with the job's own labor lines and trouble codes. Check steps off, add your own, and it moves the job to In progress and Done.
- **Photos and notes:** take photos from the phone (parts as they come off, damage, receipts) and note where each goes, sorted by phase
- **Signed estimate:** the customer signs on the phone. It records their Florida Motor Vehicle Repair Act choice (written estimate, a not-to-exceed amount, or none) and warns when a job runs past what they approved.
- **Remote signing:** text the customer a link (good for 14 days). They review the estimate and sign on their own phone, and it lands on the job automatically.
- **Pay links:** add your card link, Cash App, Venmo, PayPal or Zelle in Settings. "Copy payment request" texts the balance with links (amount filled in where the app allows) and printed invoices list them.
- **Phone alerts:** new website requests and signed estimates send a push notification through the free ntfy app. Subscribe to the topic shown in Settings. Alerts never include customer names or numbers.
- **Parts run:** every part on open jobs, from Need to order to Ordered, Ready for pickup and In the van, grouped by store, with a copy-for-the-counter list including VIN and engine
- **Dashboard:** today's jobs, new requests, open jobs, unpaid invoices, money collected, job pipeline, low stock, vehicles due for service
- **Requests:** everything sent from the website's Request service form, plus calls you log. One click makes a request into a job and creates the customer and vehicle.
- **Jobs (repair orders):** body, mechanical or regular maintenance; status from Estimate to Paid; date, time and service location; concern, cause and correction; trouble codes with descriptions; parts, labor and fee lines; labor-guide and inventory pickers; approval tracking; recommendations
- **Estimates and invoices:** print or save as PDF, copy a text version to send the customer, invoice numbering, payments (card, cash, Zelle, Cash App, check), balances, aging (0-30, 31-60, 61-90, 90+ days), CSV export
- **Florida sales tax:** 7.5% Duval rate by default; with the Florida rule, the whole invoice is taxed when parts are supplied and labor-only work isn't. Reports show taxable sales and tax collected for the DR-15 return. Confirm with an accountant.
- **Schedule:** week view plus open jobs with no date
- **Customers and vehicles:** contact info, vehicles, history, balances; VIN decode, recalls and owner complaints from NHTSA (free government data); maintenance due per vehicle
- **Parts:** van and garage stock, costs, prices, margins, reorder points; invoicing a job takes stocked parts out of inventory
- **Labor guide:** your common jobs with hours and parts, added to a ticket in one click (starter times are placeholders)
- **Trouble codes:** generic OBD-II library with what to test first
- **Reminders:** vehicles due for oil, filters, fluids and more, with a ready-to-send text
- **Reports:** sales, collections, average ticket, labor hours, effective labor rate, parts profit, sales by service type, top customers
- **Settings:** business info, labor rates (Body $75/hr, Mechanical $90/hr, Maintenance $90/hr), tax, numbering, maintenance intervals, backup download and restore

What it doesn't have: factory repair procedures, wiring diagrams, torque specs and TSBs. Those come from licensed services like ALLDATA, Mitchell or the manufacturers' service sites.

## Turning on real logins (Firebase, free tier)

1. Create a project at console.firebase.google.com and add a **Web app**. Copy its config into `firebase-config.js`.
2. **Authentication** → Sign-in method → turn on **Google**. Under Settings → Authorized domains, add the site's domain (and `dvnley.github.io` while testing on GitHub Pages).
3. **Firestore Database** → Create database (production mode). In the **Rules** tab, paste `firestore.rules` with your admin emails in place of the examples, then Publish.
4. Put the same emails in `ACCUFIX_ADMINS` in `firebase-config.js`, commit, and push.
5. Sign in at `/admin`. To bring demo data over: download a backup in demo mode, then load it in Settings after signing in.

## Still to do

- [ ] Real phone number, hours, service area and service list (everything marked as sample)
- [ ] New logo that says "Accufix Auto"
- [ ] Set up Firebase (above) so requests land in the admin and logins work
- [ ] Fill in Settings: FDACS motor vehicle repair registration number, guarantee wording, suppliers
- [ ] Replace the starter labor guide times and prices with real ones
- [ ] Domain: the current domain is accufixautoworks.com. Decide whether to keep it or register one that matches the name.

## Publishing

The old site runs on WordPress + WooCommerce. Two ways to switch over:

1. **GitHub Pages (free):** Settings → Pages → deploy from the `main` branch. Then add a `CNAME` file containing the domain and point the domain's DNS at GitHub Pages.
2. **Keep the current host:** upload `index.html` and `assets/` to the hosting account's web root, replacing the WordPress front page.

Don't change DNS until the real contact details are in.
