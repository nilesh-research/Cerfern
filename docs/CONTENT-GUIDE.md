# Content guide (for editors)

Sign in at **/admin**. The first time, you'll be asked to replace your temporary password. Please turn on two-factor
authentication under _Account & security_ - it takes a minute with any authenticator app.

## Roles

- **Editor** - edit pages, lists (services, FAQs, jobs, …), the media library and the inbox.
- **Admin** - everything an editor can do, plus deleting, site settings, redirects, users, the audit log, backups and
  data-subject requests.

## Finding your way

- The sidebar groups sections into _Inbox_, _Website_, _Company_ and _System_. Press **Ctrl K / ⌘ K** to jump anywhere or find a
  lead, applicant or job by name.
- Every list supports search, sorting (click a column header), filters, page sizes and bulk actions (tick rows; "Select all N
  matching" appears when a whole page is ticked). The address bar keeps your view, so you can bookmark or share it.
- Lists that appear on the site in a set order have a **Reorder** button: drag rows or use the arrow buttons (keyboard users:
  focus the handle, press Space, use the arrow keys, press Space again), then _Save order_.
- **Live / Hidden** badges toggle visibility instantly without deleting anything.

## Pages

_Website → Pages_ edits headings, text and images on each page. _Page visibility_ hides a whole page (it disappears from the
menu, footer and sitemap and returns "Page not found"); its content is kept. Careers starts hidden - publish a job first.

Each page has a **Search & social** panel:

- **SEO title** - about 60 characters; the counter turns red when search engines may cut it off.
- **Meta description** - about 160 characters; a short, specific summary of the page.
- **Social share image** - leave blank to use a generated card with the page title.
- **noindex** - only for pages that must not appear in search results.

## Images

Use **Choose image** to open the media library or upload. Uploads are converted to fast WebP files and location data is
removed. Images can be up to 4 MB (export large photos at about 2000 px wide first). **Every image needs alt text** describing what it shows ("Two engineers reviewing a design on a laptop"); tick
_Decorative_ only for purely visual images. Logos: use the company name as alt text.

## Text formatting (Markdown)

Long text fields support Markdown - use _Preview_ to check:

```
**bold**, *italic*, [a link](https://example.com)
- a bullet point
### A sub-heading
```

Raw HTML is removed for safety. In FAQ answers and policies, `{email}` and `{privacyEmail}` are replaced with the addresses
from Settings.

## Portfolio

_Website → Portfolio projects_ holds the projects on **/portfolio**. Each has a start date (shown as “From: Month Year”), a
short summary for the card, full details in Markdown (key features, tech stack), tags, cost range, duration and up to 12
screenshots - the first screenshot is the cover. Each project gets its own section on the page: the card plus a strip of its
screenshots (visitors click one to show it on the card; from the seventh screenshot on, a “+N” tile opens the full gallery).
Tick _Show first_ to put a project at the top. _View project details_ opens the project in a popup, and the address bar
updates so you can share a link straight to it.

_Website → Client reviews_ holds the reviews. **Only publish genuine reviews**, copied exactly as the client wrote them, with
their permission. Add _Link to the original review_ (Fiverr, Upwork, Google…) wherever one exists so visitors can verify it, and
keep the client's name as it appears there. You can add a short _Our response_. The “Helpful?” buttons are counted in the
_Helpful_ column (one vote per review per visitor per day). The sample reviews seeded at set-up must be replaced or hidden
before launch. The whole page can be hidden under _Pages → Page visibility_.

## Invoices & quotations (admins)

_Sales → Invoices & quotations_ lists every document with its number, client, date, status and total. The cards at the top
show what is outstanding, what was paid this year and which quotations are waiting for an answer.

- **New quotation / New invoice** opens the studio. Fill in the details strip first: number (leave it blank and the next one -
  `QT-2026-0001`, `INV-2026-0001` - is given when you save), status, client, date and due date / valid-until date. The
  header and the client card show these automatically (blue on the page).
- **Edit the page directly**: click any text on the A4 preview and type. Click the logo or a signature box to upload an image.
  The left panel has the same content as forms, plus sections you can add, hide, reorder or delete, and a _Style_ tab for
  colour themes, corner roundness, text size and font. _Undo_ steps back through your changes; **Ctrl S / ⌘ S** saves.
- **Total**: in the _Totals_ section choose **Add up the items** or **Enter the amount myself**. With a typed amount, item
  prices are optional - leave Rate and Amount empty (or hide the Amount column) when you only want to list the work. In both
  modes you choose which rows show (Sub total, Discount, Tax, Total, Amount in words) and can rename them; discount, tax and
  extra lines apply to the typed amount when shown, and with them hidden the typed amount is the total. Click the amount on
  the page to change it.
- **Items**: Amount is Qty × Rate unless you type an amount yourself (a number, or text such as "Included"). Totals, discount,
  tax, extra lines (shipping, advance paid as a negative number) and the amount in words update as you type.
- **PDF / Word** save first and then download the document exactly as it looks. Text in the PDF can be selected and copied.
- **⋯ menu**: _Convert to invoice_ (quotations - creates the invoice with its own number and marks the quotation accepted),
  _Duplicate_, **_Save as defaults_** (your logo, business details, bank box, currency and style become the starting point for
  every new document - do this once with your real bank details), _Download / Import JSON_ (also opens files saved from the
  original Invoice Studio), and _Delete_.
- Statuses: invoices are _Draft, Sent, Paid, Overdue, Cancelled_ (a sent invoice past its due date is shown as overdue);
  quotations are _Draft, Sent, Accepted, Declined, Expired_. Tick rows in the list to change status or delete in bulk.

## Jobs

Status **Draft** keeps a job off the site, **Open** publishes it (and tells search engines it's hiring), **Closed** keeps the page
but stops applications. Changing a job's URL slug automatically redirects the old link. Set _Closes on_ for fixed deadlines.

## Inbox

- **Leads** come from the contact form; **Applications** from job pages. Open one to change its status, add internal notes or
  reply by email. _Export CSV_ respects the current filters.
- CVs open through a link that works for 60 seconds; every download is recorded in the audit log.
- Applications marked _Rejected_ or _Withdrawn_ are deleted automatically after 12 months; for _Hired_, enter the date
  employment ended and the record is deleted 12 months later - this is what the Recruitment Privacy Notice promises.

## Redirects (admins)

Use _System → Redirects_ when you rename or remove a page: "From" is the old path (`/old-page`), "To" is the new path or a full
URL. Untick _Permanent_ only for temporary moves.

## Unsaved changes

If you try to leave a form with unsaved edits you'll be asked to confirm. Save often; changes go live on the site within a
second or two of saving.
