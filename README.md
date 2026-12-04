# Accufix Auto website

The website for **Accufix Auto LLC**: mobile auto body, mechanical and maintenance service in Jacksonville, FL.

It is one plain HTML page with no build step. Open `index.html` in a browser to see it.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole site: layout, styles and the small script |
| `assets/` | Images. The header uses a text logo ("ACCUFIX AUTO") until a new logo is made. The old logo says "Auto Works", so it no longer matches the business name. |

## Quick edits

Most content lives in one block near the bottom of `index.html`, between the `Edit services here` and the dashed comment lines:

- `groups`: the three service types (Body, Mechanical, Regular maintenance) and the services listed under each. The request form's dropdown is built from this list.
- `towns`: the service-area chips.
- `hrs`: business hours. `1` is Monday and `6` is Saturday, and hours use a 24-hour clock, so `[8,18]` means 8 am to 6 pm. Leave a day out to show it as Closed.
- `phoneText`: the number shown in a finished request.

The phone number also appears in the page text and `tel:` links. Search for `555-0142` and replace every match.

To swap in a logo image later, replace the `<span class="txt">` inside `<a class="logo">` with `<img src="assets/logo.png" alt="Accufix Auto">`.

## Still to do

- [ ] Real phone number, hours, service area and service list (everything marked as sample)
- [ ] New logo that says "Accufix Auto"
- [ ] Decide where requests go: the form currently builds a text message to copy. Options: a form service (Formspree, Netlify Forms) or a booking tool
- [ ] Domain: the current domain is accufixautoworks.com. Decide whether to keep it or register one that matches the name.

## Publishing

The old site runs on WordPress + WooCommerce. Two ways to switch over:

1. **GitHub Pages (free):** Settings → Pages → deploy from the `main` branch. Then add a `CNAME` file containing the domain and point the domain's DNS at GitHub Pages.
2. **Keep the current host:** upload `index.html` and `assets/` to the hosting account's web root, replacing the WordPress front page.

Don't change DNS until the real contact details are in.
