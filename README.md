# Accufix Auto Works website

The new site for **accufixautoworks.com**: mobile auto body, mechanical and maintenance service in Jacksonville, FL.

It is one plain HTML page with no build step. Open `index.html` in a browser to see it.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole site: layout, styles and the small script |
| `assets/logo.png` | The Accufix logo (copy it from the old WordPress site's media library: `wp-content/uploads/2025/02/accufix-1.png`). Until it's added, the header shows a text logo. |

## Quick edits

Most content lives in one block near the bottom of `index.html`, between the `Edit services here` and the dashed comment lines:

- `groups`: the three service types (Body, Mechanical, Regular maintenance) and the services listed under each. The request form's dropdown is built from this list.
- `towns`: the service-area chips.
- `hrs`: business hours. `1` is Monday and `6` is Saturday, and hours use a 24-hour clock, so `[8,18]` means 8 am to 6 pm. Leave a day out to show it as Closed.
- `phoneText`: the number shown in a finished request.

The phone number also appears in the page text and `tel:` links. Search for `555-0142` and replace every match.

## Still to do

- [ ] Real phone number, hours, service area and service list (everything marked as sample)
- [ ] Add `assets/logo.png`
- [ ] Decide where requests go: the form currently builds a text message to copy. Options: a form service (Formspree, Netlify Forms) or the WooCommerce booking on the old site
- [ ] Point accufixautoworks.com at the new site (see below)

## Publishing

The old site runs on WordPress + WooCommerce. Two ways to switch over:

1. **GitHub Pages (free):** Settings → Pages → deploy from the `main` branch. Then add a `CNAME` file containing `accufixautoworks.com` and point the domain's DNS at GitHub Pages.
2. **Keep the current host:** upload `index.html` and `assets/` to the hosting account's web root, replacing the WordPress front page.

Don't change DNS until the real contact details are in.
