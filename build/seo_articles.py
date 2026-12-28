"""Blog articles: practical how-to guides for online sellers. Dates are the publish date."""

D = "2026-11-25"

def _profit_body():
    import profit_ref as p
    x = p.calc(C=150, P=249, S=55, K=6, A=0, g=5, r=15)
    price = p.price_for_margin(15, C=150, S=55, K=6, A=0, g=5, r=15)
    m = lambda v: f"\u20b9{v:,.2f}"
    return f"""<p>Selling price minus buying price is not your profit. On a marketplace, GST, shipping, packaging, ads and returned orders all take a share. This guide shows how to count each of them, with one worked example. You can follow along with the <a href="meesho-profit-calculator.html">Meesho profit calculator</a>.</p>
<h2>The costs you need to count</h2>
<ul><li><b>Product cost.</b> What you pay for the item, including GST if you pay it.</li><li><b>Shipping fee.</b> The charge for sending the parcel to the customer.</li><li><b>Packaging.</b> Bag, tape, label and anything else that goes with the parcel.</li><li><b>Ads.</b> What you spend on ads for each order.</li><li><b>Meesho fee.</b> Enter the percentage in your account, if there is one.</li><li><b>Returns.</b> Orders that come back cost you shipping both ways and more.</li></ul>
<h2>Step 1: Take the GST out of the price</h2>
<p>If you are GST registered, the selling price includes GST. For a 5% product sold at \u20b9249, the GST in the price is about {m(x["out_gst"])}, so your sale without GST is {m(x["net"])}. You also get credit for GST you paid on the product and on shipping, so those costs are counted without GST too. If you are not registered, skip this step and use the full prices.</p>
<h2>Step 2: Profit on a delivered order</h2>
<p>Take the sale without GST and subtract the product cost, the shipping fee, packaging, ads and any Meesho fee, all without GST. In our example (product \u20b9150, shipping \u20b955, packaging \u20b96) a delivered order earns about <b>{m(x["delivered"])}</b>.</p>
<h2>Step 3: Count the cost of returns</h2>
<p>A returned order earns nothing, and you still pay shipping to send it and to get it back, plus packaging and ads. In the example a returned order loses about <b>{m(x["returned_loss"])}</b>. If some returned items are damaged and cannot be resold, add the product cost for that share too.</p>
<h2>Step 4: Mix them by your return rate</h2>
<p>If 15 in every 100 orders come back, your average profit per order is 85% of the delivered profit minus 15% of the returned loss. That gives <b>{m(x["profit"])}</b> per order, a margin of <b>{x["margin"]:.1f}%</b> on the selling price.</p>
<h2>The break-even return rate</h2>
<p>There is a return rate where your average profit is exactly zero. In this example it is about <b>{x["breakeven_returns"]:.1f}%</b>. If your returns go above that, you lose money on every order on average, even though each delivered order looks profitable.</p>
<h2>Step 5: Set a price for the margin you want</h2>
<p>Decide the margin you need, for example 15%. For this example, the selling price would need to be about <b>{m(price)}</b>. The calculator works this out for you under <i>Price for the margin you want</i>.</p>
<h2>Check your numbers</h2>
<p>Fees, shipping charges and tax rules change. Use these figures as an estimate and compare them with your Meesho payout statement. This is not tax advice, so ask your accountant if you are unsure.</p>"""


GST_CHECKED = "2026-12-28"  # the day the GST facts below were last checked against these pages
GST_SOURCES = [
    ("GST portal: how to fill GSTR-1", "https://tutorial.gst.gov.in/userguide/returns/Creation_of_Outward_Supplies_Return_in_GSTR-1.htm"),
    ("GST portal: GSTR-1 questions and due dates", "https://tutorial.gst.gov.in/userguide/returns/GSTR_1.htm"),
    ("GST portal: GSTR-3B questions and due dates", "https://tutorial.gst.gov.in/userguide/returns/GSTR3B.htm"),
    ("GST portal: TDS and TCS credit received", "https://tutorial.gst.gov.in/userguide/inputtaxcredit/manual_tds_and_tcs_credit_received.htm"),
    ("GST notice on Table 3.2 of GSTR-3B, 5 December 2025 (PDF)", "https://www.mahagst.gov.in/public/uploads/gstnadvisory/1768891338_386%20Advisory%20on%20reporting%20values%20in%20Table%203.2%20of%20GSTR-3B.pdf"),
]


def gst_sources():
    return "<ul>" + "".join(f'<li><a href="{u}" target="_blank" rel="noopener noreferrer">{t}</a></li>' for t, u in GST_SOURCES) + "</ul>"


ARTICLES = [
 dict(
  slug="how-to-file-gstr-1-for-meesho-sales",
  title="How to File GSTR-1 for Meesho Sales (Tables 7, 12, 14)",
  desc="Step by step GSTR-1 guide for Meesho sellers: download the GST report, take off returns, and fill Tables 7, 12, 13 and 14. With due dates and TCS credit.",
  h1="How to file GSTR-1 for Meesho sales",
  excerpt="Which Meesho numbers go in Tables 7, 12, 13 and 14, how to handle returns, and how to use the tax Meesho held back.",
  date="2026-12-28", read=4, related=["how-to-calculate-profit-on-meesho","packing-day-checklist-for-online-sellers","sort-meesho-labels-by-courier"],
  cta=("Get the totals without the adding up", "Add your Meesho GST files and see each total next to its table. Free, no sign-in, and your files stay on your device.", "Open the GST return helper", "meesho-gst-return.html"),
  body="""<p>To file GSTR-1 for Meesho sales, download the monthly GST report from the Meesho Supplier Panel, take returns off sales, and enter the totals on the GST portal. Sales by customer state go in Table 7, sales by product code in Table 12 and your total through Meesho in Table 14. Table 13 needs your invoice numbers.</p>
<div class="glance"><table><thead><tr><th scope="col">GSTR-1 table</th><th scope="col">What goes in</th><th scope="col">Where to find it</th></tr></thead><tbody>
<tr><th scope="row">Table 7</th><td>Sales to customers, by state and GST rate, after returns</td><td>Meesho GST report</td></tr>
<tr><th scope="row">Table 12</th><td>The same sales by product code (HSN)</td><td>Meesho GST report</td></tr>
<tr><th scope="row">Table 13</th><td>First and last invoice number, and how many were cancelled</td><td>Your invoices</td></tr>
<tr><th scope="row">Table 14</th><td>Total sold through Meesho, with Meesho's GSTIN</td><td>Meesho GST report</td></tr></tbody></table></div>
<h2>Step 1: Download the Meesho GST report</h2>
<p>In the Meesho Supplier Panel, open <b>Payments</b>, then <b>Download</b>, then <b>GST Report</b>, then pick the year and tick one month. The year box starts on 2022, so change it first. The report is usually ready by the 8th of the next month. A <a href="meesho-gst-return.html#files">short video</a> shows each click. You get a .zip with two Excel files: <b>tcs_sales.xlsx</b> for sales and <b>tcs_sales_return.xlsx</b> for returns.</p>
<h2>Step 2: Take returns off sales</h2>
<p>Add up the taxable value and tax in the sales file, then subtract the returns file. Do this for each customer state and GST rate, because Table 7 asks for them that way. A return counts in the month it came back, even if you sold the item earlier.</p>
<h2>Step 3: Fill Table 7 with sales by state</h2>
<p>Table 7 is called <b>B2C (Others)</b> on the portal. Enter one line for each state and GST rate. Orders to your own state have CGST and SGST. Orders to other states have IGST. If one order to another state has an invoice above ₹1 lakh, it goes in Table 5 instead.</p>
<h2>Step 4: Fill Table 12 with product codes</h2>
<p>Open the <b>B2C</b> tab and enter the quantity, taxable value and tax for each HSN code and rate. Use 4 digits if your yearly turnover is up to ₹5 crore, and 6 digits if it is more. You pick the code from the list on the portal.</p>
<h2>Step 5: Fill Table 13 with invoice numbers</h2>
<p>Enter your first and last invoice number for the month and how many were cancelled. The two files in the Meesho GST report do not have these, so note them from your invoices.</p>
<h2>Step 6: Fill Table 14 with your Meesho total</h2>
<p>Open <b>Supplies made through e-commerce operators</b> and choose the TCS (section 52) tab. Enter Meesho's GSTIN, which is in your sales file, and your total after returns.</p>
<h2>Are Meesho sales taxed twice in Table 7 and Table 14?</h2>
<p>No. Table 14 shows the same sales again so the department can match them with what Meesho reports. The portal does not add Table 14 to your total tax.</p>
<h2>Step 7: Check GSTR-3B before you file it</h2>
<p>The portal fills the sales part of GSTR-3B from your GSTR-1. Since the November 2025 return, Table 3.2 (sales to customers in other states) cannot be edited in GSTR-3B. If a number is wrong, correct it with GSTR-1A before you file GSTR-3B, or in a later GSTR-1.</p>
<h2>How do I claim the TCS that Meesho deducted?</h2>
<p>Meesho pays 0.5% of your net sales to the government as TCS. On the GST portal, open <b>Services</b>, then <b>Returns</b>, then <b>TDS and TCS credit received</b>. Accept the record and file it. The amount then goes to your cash ledger and you can use it to pay GST.</p>
<h2>When are GSTR-1 and GSTR-3B due?</h2>
<div class="glance"><table><thead><tr><th scope="col">Return</th><th scope="col">If you file monthly</th><th scope="col">If you file quarterly</th></tr></thead><tbody>
<tr><th scope="row">GSTR-1</th><td>11th of the next month</td><td>13th after the quarter ends</td></tr>
<tr><th scope="row">GSTR-3B</th><td>20th of the next month</td><td>22nd or 24th after the quarter ends, depending on your state</td></tr></tbody></table></div>
<p>The government sometimes extends these dates, so check the portal.</p>
<h2>Mistakes to look for</h2>
<ul><li><b>Sales without returns.</b> If you enter sales before returns, you pay GST on orders that came back.</li><li><b>A wrong GST rate.</b> Many rates changed on 22 September 2025. Check that the rate on each product matches its HSN code.</li><li><b>Mixed months.</b> Check that the sales and returns files are for the same month.</li><li><b>Other sales left out.</b> Your Flipkart, Amazon and shop sales go in the same return.</li></ul>
<h2>Sources</h2>
<p>Checked on 28 December 2026.</p>""" + gst_sources() + """
<p>This guide is general information, not tax advice. Rules change, so confirm your numbers with your CA or on the GST portal.</p>"""),

 dict(
  slug="how-to-crop-meesho-labels",
  title="How to Crop Meesho Labels (Step by Step) | SellerOne",
  desc="A simple guide to cropping Meesho shipping labels: remove the empty space under the label and invoice, keep barcodes sharp, and print faster.",
  h1="How to crop Meesho labels, step by step",
  excerpt="Remove the blank space under every Meesho label and invoice in a few clicks, without breaking the barcode.",
  date=D, read=4, related=["sort-meesho-labels-by-courier","meesho-label-crop","thermal-printer-label-size-4x6"],
  body="""<p>When you download shipping labels from Meesho, each page has the courier label and the tax invoice at the top and a large blank area below. If you print as it is, you use a whole sheet for something that fills half of it. Cropping the blank space makes every page the size of its content. Here is how to do it in a minute.</p>
<h2>What you need</h2>
<ul><li>Your Meesho label PDF (one file with many labels is fine).</li><li>A computer or phone with a modern browser. Nothing to install.</li></ul>
<h2>Step 1: Download your labels</h2>
<p>Download the label PDF for your orders from your Meesho supplier account. Keep the file as downloaded; do not screenshot or print to PDF, because that can blur barcodes.</p>
<h2>Step 2: Open the label cropper</h2>
<p>Go to the <a href="labels.html">SellerOne label tools</a> and drop the PDF into the box, or press <b>choose files</b>.</p>
<h2>Step 3: Choose how much to crop</h2>
<p>Keep <b>Remove empty space</b> selected. Then pick one of two options:</p>
<ul><li><b>Bottom space</b> removes only the empty area under the last line of the label and invoice. Top and side margins stay as Meesho made them. This is the safe default.</li><li><b>All margins</b> also trims the empty space at the top and on both sides, for the tightest page.</li></ul>
<h2>Step 4: Check the preview</h2>
<p>The result shows the first page before and after, with the kept area outlined. It also says how many pages were trimmed and how much space was removed. If a page was already tight, it is left alone.</p>
<h2>Step 5: Download and print</h2>
<p>Press <b>Download PDF</b>. The file keeps your original name with <i>-trimmed</i> added at the end.</p>
<h2>Will the barcode still scan?</h2>
<p>Yes. The tool does not redraw, resize or compress anything. It only changes where each page ends, so the barcode and QR code are exactly as Meesho created them.</p>
<h2>What if my label has a footer?</h2>
<p>Anything printed at the very bottom of a page counts as content, so the bottom space cannot be removed above it. In that case use <b>All margins</b>, or leave that page alone.</p>
<h2>Next: sort before you pack</h2>
<p>Once your labels are cropped, you can also group them by courier and SKU so packing and pickup are faster. Read <a href="sort-meesho-labels-by-courier.html">how to sort Meesho labels by courier</a>.</p>"""),

 dict(
  slug="sort-meesho-labels-by-courier",
  title="How to Sort Meesho Labels by Courier for Pickup | SellerOne",
  desc="Group Meesho labels by courier partner, then by SKU, and download one PDF per courier. A faster way to prepare parcels for pickup.",
  h1="How to sort Meesho labels by courier for pickup",
  excerpt="Pickup sorting groups your labels by courier partner and gives you one PDF per courier, ready for handover.",
  date=D, read=4, related=["sort-labels-by-sku","how-to-crop-meesho-labels","packing-day-checklist-for-online-sellers"],
  body="""<p>On a busy day you may pack dozens or hundreds of Meesho parcels for several courier partners. If the labels are in random order, you end up searching through the pile for each courier's pickup. Sorting the labels by courier first solves that.</p>
<h2>Why sort by courier?</h2>
<ul><li>Each courier picks up their own parcels, so you can hand over one neat stack.</li><li>You can count parcels per courier before the pickup person arrives.</li><li>Mistakes drop, because a parcel in the wrong stack is easy to see.</li></ul>
<h2>How to do it with SellerOne</h2>
<ol><li>Open the <a href="labels.html">label tools</a> and drop in your Meesho label PDF (or several).</li><li>Under <b>What do you need?</b>, choose <b>Pickup sorting</b>.</li><li>Wait a moment while the labels are read. The page shows each courier with its number of labels.</li><li>Press a courier's button to download a PDF with only that courier's labels, or download everything as one sorted PDF.</li><li>Open <b>Print order</b> to check the full list before you print.</li></ol>
<h2>How the order is decided</h2>
<p>Labels are grouped by courier partner in A to Z order. Inside each courier, they are ordered by SKU from Z to A. If a label has no courier name, it goes to the end and the page tells you how many were affected.</p>
<h2>Courier names we recognise</h2>
<p>The courier is read straight from the label, so any courier name that Meesho prints is picked up, for example Delhivery, Shadowfax, Xpress Bees, Ecom Express and Valmo. You do not need to set anything up.</p>
<h2>Crop and sort in one go</h2>
<p>By default the sorted PDF also has the empty space under each label removed. Untick that option if you want the original page size.</p>
<h2>Keep variants together</h2>
<p>If you sell the same product in several variants, see <a href="sort-labels-by-sku.html">how to sort labels by SKU</a> so that variants stay side by side.</p>"""),

 dict(
  slug="sort-labels-by-sku",
  title="How to Sort Labels by SKU, Variants Together | SellerOne",
  desc="Sort shipping labels by SKU from Z to A, keep variants like 1S and 1A together, and put the bigger quantity first. A practical packing guide.",
  h1="How to sort labels by SKU and keep variants together",
  excerpt="Put every label in SKU order so you can pick, pack and print one product at a time.",
  date=D, read=4, related=["sort-meesho-labels-by-courier","packing-day-checklist-for-online-sellers","how-to-crop-meesho-labels"],
  body="""<p>When your labels are in the order of the SKU, you can pick one product from the shelf, pack all its orders together, and move on. You walk less and mix up fewer parcels. Here is how SKU sorting works and how to use it.</p>
<h2>Why sort by SKU?</h2>
<ul><li>You pick all orders for one product in a single trip to the shelf.</li><li>Identical parcels are packed in a row, which is quicker and cleaner.</li><li>It is easier to spot a missing item when like items are together.</li></ul>
<h2>Sort in three steps</h2>
<ol><li>Open the <a href="labels.html">label tools</a> and add your Meesho label PDF.</li><li>Choose <b>SKU sorting</b>.</li><li>Check <b>Print order</b>, then press <b>Download sorted PDF</b>.</li></ol>
<h2>How variants are handled</h2>
<p>Many sellers name variants of one product almost the same, for example <i>SUHANA WATCH 1S</i> and <i>SUHANA WATCH 1A</i>. These are the same product family with different variants, so they should sit next to each other. SellerOne treats a trailing letter after a number as a variant and keeps the whole family together.</p>
<h2>Which variant comes first?</h2>
<p>Inside a family, the SKU with the larger total quantity comes first. If 1A has 15 orders and 1S has 14, then 1A is listed before 1S. That way the biggest batch of a product is packed first. Families themselves are listed from Z to A.</p>
<h2>What if the SKU ends with a number?</h2>
<p>SKUs such as <i>ZARNA KURTI 22</i> and <i>ZARNA KURTI 12</i> are read correctly. The size, quantity and colour are taken from their own columns, so the number at the end of the SKU is not mistaken for a quantity.</p>
<h2>Check before you print</h2>
<p>The <b>Print order</b> table lists the SKU, size, colour, quantity and the total for that SKU on every row, with a line between product families. Scan it once before printing. If you also need to split by courier, use <a href="sort-meesho-labels-by-courier.html">pickup sorting</a>.</p>"""),

 dict(
  slug="how-to-crop-flipkart-labels-for-thermal-printer",
  title="How to Crop Flipkart Labels for a Thermal Printer | SellerOne",
  desc="Crop Flipkart shipping label PDFs so they print cleanly on a thermal or label printer. Remove blank space, keep barcodes sharp, many pages at once.",
  h1="How to crop Flipkart labels for a thermal printer",
  excerpt="Trim blank space from Flipkart label PDFs before you send them to a thermal printer.",
  date=D, read=5, related=["thermal-printer-label-size-4x6","flipkart-label-crop","packing-day-checklist-for-online-sellers"],
  body="""<p>Thermal label printers work best when the page is the same size as the label. Many shipping label PDFs, however, place the label on a larger page with empty space around it. If you send that file straight to a thermal printer, you can end up with the label shrunk, shifted, or printed with a blank leader. Cropping the PDF first fixes most of these problems.</p>
<h2>Before you start</h2>
<ul><li>Your Flipkart label PDF, as downloaded.</li><li>The label size your printer uses. 4 x 6 inches (about 100 x 150 mm) is very common, but check your printer's manual.</li></ul>
<h2>Step 1: Crop the PDF</h2>
<p>Open the <a href="labels.html">label cropper</a>, add the file and keep <b>Remove empty space</b> selected. Try <b>Bottom space</b> first. If the page also has wide empty margins on the sides, switch to <b>All margins</b>.</p>
<h2>Step 2: Check the preview</h2>
<p>The preview shows the first page before and after, with the kept area outlined in red. Make sure the full label and all barcodes are inside it.</p>
<h2>Step 3: Print with the right settings</h2>
<p>Cropping removes empty space but does not resize the label. In the print dialog:</p>
<ul><li>Choose your label printer and the matching paper size.</li><li>Set scaling to <b>Fit</b> or <b>Fit to page</b>, not <b>Actual size</b>, if the cropped page is a different size from the label stock.</li><li>Turn off any option that adds margins or headers.</li></ul>
<h2>If the label still prints small</h2>
<p>Printing from a browser can add its own margins. Try downloading the cropped PDF and printing it from a PDF app instead, and set margins to none.</p>
<h2>Test one label first</h2>
<p>Print one label and scan its barcode before you run a batch. A small test saves a whole roll of labels if a setting is wrong.</p>
<p>For more on sizes, read <a href="thermal-printer-label-size-4x6.html">thermal printer label size explained</a>.</p>"""),

 dict(
  slug="how-to-crop-amazon-shipping-labels",
  title="How to Crop Amazon Shipping Labels in a PDF | SellerOne",
  desc="Crop Amazon shipping label PDFs online. Handle mixed page sizes, keep the page order and barcode quality, and download a cleaner file to print.",
  h1="How to crop Amazon shipping labels in a PDF",
  excerpt="A quick way to remove blank space from Amazon label PDFs, even when pages have different sizes.",
  date=D, read=4, related=["amazon-label-crop","thermal-printer-label-size-4x6","label-cropper"],
  body="""<p>An Amazon label download can have many pages, and not every page has to be the same size. Editing each page by hand in a PDF editor is slow. An automatic label cropper checks every page and crops it to its own content.</p>
<h2>Step 1: Download the label PDF</h2>
<p>Download your shipping labels from your Amazon seller account and keep the original PDF.</p>
<h2>Step 2: Add it to the cropper</h2>
<p>Open the <a href="labels.html">label tools</a> and drop the PDF in. You can add several files at once.</p>
<h2>Step 3: Choose the crop</h2>
<ul><li><b>Bottom space</b> removes the empty area under the last printed line on each page.</li><li><b>All margins</b> also removes empty space at the top and on both sides. Choose this when the label is printed in the middle of the page.</li></ul>
<h2>Step 4: Check and download</h2>
<p>Look at the before and after preview. The summary tells you how many pages were cropped and how much space was removed. Then download the file.</p>
<h2>Mixed sizes and rotated pages</h2>
<p>Because each page is measured separately, a file that mixes portrait and landscape pages is handled correctly. Rotated pages are cropped from the correct side.</p>
<h2>What stays the same</h2>
<ul><li>The order of the pages.</li><li>The text, lines and barcodes. Nothing is redrawn or compressed.</li></ul>
<h2>When a page is left alone</h2>
<p>If a page is already tight, so that cropping would save less than two percent of its area, the tool does not change it. This avoids pointless edits.</p>
<p>Read the overview of <a href="amazon-label-crop.html">Amazon label crop</a> or the general <a href="label-cropper.html">label cropper</a> page for more.</p>"""),

 dict(
  slug="thermal-printer-label-size-4x6",
  title="Thermal Printer Label Size: 4x6 Inch Explained | SellerOne",
  desc="What is a 4x6 inch thermal label, how big is it in mm, and how do you print a shipping label PDF at the right size? A short, practical guide.",
  h1="Thermal printer label size: 4x6 inch explained",
  excerpt="4x6 inches is the most common shipping label size. Here is what it means and how to print to it.",
  date=D, read=4, related=["how-to-crop-flipkart-labels-for-thermal-printer","label-cropper","packing-day-checklist-for-online-sellers"],
  body="""<p>If you buy a thermal label printer, you will see the sizes 4 x 6 inch, 100 x 150 mm and sometimes 3 x 2 inch. Here is what they mean for shipping labels.</p>
<h2>What is a 4x6 label?</h2>
<p>A 4 x 6 inch label is 4 inches wide and 6 inches tall, which is about 102 x 152 mm. Many shipping carriers and marketplaces design their labels to fit this size, which is why it is so common. Some printers and rolls use 100 x 150 mm, which is almost the same.</p>
<h2>Why not just print on A4?</h2>
<p>A4 is 210 x 297 mm. Printing one label on a whole A4 sheet wastes paper. Some sellers print on A4 and cut the labels out; others use a thermal printer so each label comes out the right size, without ink.</p>
<h2>Does the PDF size matter?</h2>
<p>Yes. If your PDF page is A4 but your label stock is 4 x 6 inch, the printer or viewer has to shrink the page, and the label becomes small. Cropping the PDF first, so the page is only as large as the label and its content, gives a better result.</p>
<h2>How to get a clean thermal print</h2>
<ol><li>Crop the empty space with a <a href="label-cropper.html">label cropper</a>.</li><li>In the print dialog, choose your label printer and the matching paper size.</li><li>Choose <b>Fit to page</b> and turn off extra margins and headers.</li><li>Print one label and scan its barcode.</li></ol>
<h2>Common problems</h2>
<ul><li><b>Label prints tiny:</b> the page is much larger than the stock. Crop the PDF and use <b>Fit</b>.</li><li><b>Label is cut off:</b> margins or <b>Actual size</b> are on. Turn margins off and use <b>Fit</b>.</li><li><b>Barcode will not scan:</b> the print is too light or blurry. Raise the darkness or slow the print speed in the printer settings.</li></ul>
<p>See also: <a href="how-to-crop-flipkart-labels-for-thermal-printer.html">how to crop Flipkart labels for a thermal printer</a>.</p>"""),

 dict(
  slug="packing-day-checklist-for-online-sellers",
  title="Packing Day Checklist for Online Sellers | SellerOne",
  desc="A simple packing day checklist for Meesho, Flipkart and Amazon sellers: prepare labels, sort orders, pack and hand over to couriers with fewer mistakes.",
  h1="A packing day checklist for online sellers",
  excerpt="A simple routine to pack orders faster, with fewer wrong parcels and fewer missed pickups.",
  date=D, read=5, related=["sort-labels-by-sku","sort-meesho-labels-by-courier","how-to-crop-meesho-labels"],
  body="""<p>A good packing day is mostly preparation. Small steps before you touch a parcel can save hours later. Use this checklist and adjust it to your business.</p>
<h2>1. Prepare the labels</h2>
<ul><li>Download all of today's label PDFs in one go.</li><li>Crop the blank space so pages are tidy. See <a href="how-to-crop-meesho-labels.html">how to crop Meesho labels</a>.</li><li>Sort by <a href="sort-labels-by-sku.html">SKU</a> to pack one product at a time, or by <a href="sort-meesho-labels-by-courier.html">courier</a> to prepare pickup stacks.</li></ul>
<h2>2. Check stock before you pack</h2>
<ul><li>Count how many pieces of each SKU and size you need.</li><li>Compare with what is on the shelf, and set aside anything that is short.</li></ul>
<h2>3. Set up your packing station</h2>
<ul><li>Keep packaging, tape, labels and a marker within reach.</li><li>Pick products in the label order, so the parcels end up in order too.</li></ul>
<h2>4. Pack and label</h2>
<ul><li>Match each label to its product before you seal the parcel.</li><li>Stick the label flat, with the barcode fully visible and not folded over an edge.</li></ul>
<h2>5. Sort parcels by courier</h2>
<ul><li>Place parcels in one stack per courier partner.</li><li>Count each stack and write the number down for pickup.</li></ul>
<h2>6. Handover</h2>
<ul><li>Give the courier only their own stack and check the count with them.</li><li>Keep a note of the date and the number of parcels handed over.</li></ul>
<h2>7. End of day</h2>
<ul><li>Look for orders that were not shipped and note why.</li><li>Restock and tidy up for tomorrow.</li></ul>
<p>Want to save the most time on step 1? Try the <a href="labels.html">label tools</a>.</p>"""),
 dict(
  slug="how-to-calculate-profit-on-meesho",
  title="How to Calculate Profit on Meesho (GST, Shipping, Returns)",
  desc="Work out your real profit on a Meesho order: GST, shipping, packaging, ads and returns, with a worked example and a free calculator.",
  h1="How to calculate profit on Meesho: GST, shipping and returns",
  excerpt="A simple method to find your real profit per order, with a worked example and the break-even return rate.",
  date=D, read=5, related=["how-to-file-gstr-1-for-meesho-sales","packing-day-checklist-for-online-sellers","sort-labels-by-sku"],
  body=_profit_body()),
]
