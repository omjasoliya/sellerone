# Legal / company pages. Imported by build.py. Plain text, written to match what the site actually does.
import os
UPDATED = "25 November 2026"
SITE = "SellerOne"
CONTACT_EMAIL = os.environ.get("CONTACT_EMAIL", "teamsellerone@gmail.com").strip()   # shown on the public Contact page

def L(title, intro, *secs):
    body = "".join(f"<h2>{h}</h2>{t}" for h, t in secs)
    return title, f'<section class="legal"><div class="wrap legal-wrap"><p class="upd">Last updated: {UPDATED}</p><p class="intro">{intro}</p>{body}</div></section>'

PRIVACY = L("Privacy Policy",
 f"This policy explains what {SITE} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) collects when you use this website, why, and the choices you have. Please read it together with our <a href=\"terms.html\">Terms of Service</a>.",
 ("What we collect", """<ul>
<li><b>PDF files you add to the Label tools.</b> When you add a PDF (for example a Meesho shipping-label sheet), trimming and sorting happen in your browser. We also store a copy of the original file in private cloud storage. These files can contain personal data about your customers, such as names, addresses and phone numbers.</li>
<li><b>Upload details.</b> For each stored file we keep its name, size, which tool you used, the time, and a random identifier generated in your browser. The identifier is not linked to your name or email.</li>
<li><b>Technical data.</b> Our hosting provider receives standard request data such as your IP address, browser type and the pages you open, in server logs.</li>
<li><b>Courier tracking numbers.</b> If you use the courier tracking page, the numbers you enter are sent through our server to the courier (Delhivery, Valmo, Shadowfax or Shiprocket), or for India Post to a third-party tracking service, to get the status. We do not store them.</li>
<li><b>Google sign-in.</b> To use the AI assistant you sign in with your Google account. We receive your name, email address, profile photo and a unique account ID from Google, handled by our sign-in provider Supabase. The Google sign-in button and its script are loaded from Google (accounts.google.com), which may set its own cookies under Google&rsquo;s privacy policy. We use them only to let you in, keep the assistant free of spam and, later, to apply fair daily usage limits. We never see your Google password and we do not sell this information. You can sign out at any time, and you can ask us to delete your account details using the <a href="contact.html">Contact page</a>.</li>
<li><b>Sales files in the assistant.</b> If you add a CSV, Excel or JSON file with the + button, the file is opened on your own device and is never uploaded or stored by us. Your device works out totals such as sales, returns and top products, and only that short summary of numbers is sent through our server to an AI provider so it can write advice. Columns that look like customer names, phone numbers, emails or addresses are skipped and not read. We count how many files you analyse each month (up to 10) so the service stays fair.</li>
<li><b>AI assistant messages.</b> If you use the AI assistant, the messages you type and any parcel details it looks up are sent through our server to an AI provider so it can write an answer. We do not store them. Your conversation is kept only on your own device, and you can clear it at any time. Please do not type customers' phone numbers, addresses or payment details.</li>
<li><b>Messages you send us.</b> If you contact us, we keep your message and email address so we can reply.</li></ul>"""),
 ("What we do not collect", "<p>We do not ask you to create an account, and we do not collect payment details. We do not sell your files or personal data.</p>"),
 ("Why we use it", """<ul><li>To run, secure and improve the Label tools.</li><li>To investigate problems and prevent abuse.</li><li>To answer your messages.</li><li>To show advertising, if and when we turn it on (see &ldquo;Advertising&rdquo; below).</li></ul>"""),
 ("Who can see your files", "<p>Your uploaded files are stored privately. They are not shown to other visitors and are not publicly accessible. Only the site operator can access them, and only for the purposes above. Our service providers (for example our hosting and cloud-storage providers) process data on our behalf under their own security commitments.</p>"),
 ("Customer data in your labels", "<p>If your files contain information about your own customers, you are responsible for having a lawful basis to handle it. Please upload only files you are entitled to use. If you would rather we do not keep a copy of your files, contact us and we will delete them.</p>"),
 ("How long we keep data", "<p>We keep uploaded files and their details for as long as needed for the purposes above, and delete them when you ask us to. To request deletion, use the details on our <a href=\"contact.html\">Contact</a> page and include the file name and approximate upload date.</p>"),
 ("Cookies and local storage", "<p>The site stores a random identifier in your browser&rsquo;s local storage so that files from one visit can be grouped together. You can clear it at any time in your browser settings. We do not use other cookies for tracking at this time.</p>"),
 ("Advertising", """<p>We may show ads served by Google AdSense or similar partners. Third-party vendors, including Google, use cookies to serve ads based on your previous visits to this and other websites. Google&rsquo;s use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and other sites on the internet. You can opt out of personalised advertising by visiting <a href="https://www.google.com/settings/ads" rel="noopener" target="_blank">Google Ads Settings</a>, or opt out of some third-party vendors&rsquo; use of cookies at <a href="https://www.aboutads.info" rel="noopener" target="_blank">aboutads.info</a>. Where the law requires it, we ask for your consent before using advertising cookies.</p>"""),
 ("Your rights", "<p>Depending on where you live, you may have the right to access, correct or delete your personal data, to object to or restrict certain uses, and to withdraw consent. Contact us to exercise these rights and we will respond within a reasonable time.</p>"),
 ("Children", "<p>This site is for business use and is not directed to children under 18. We do not knowingly collect their data.</p>"),
 ("International processing", "<p>Our providers may process data in countries other than your own. We choose providers that apply appropriate safeguards.</p>"),
 ("Changes to this policy", "<p>We may update this policy. The date at the top shows when it last changed; continuing to use the site means you accept the updated version.</p>"),
 ("Contact", "<p>Questions about privacy? Please use our <a href=\"contact.html\">Contact</a> page.</p>"))

TERMS = L("Terms of Service",
 f"By using {SITE} you agree to these terms. If you do not agree, please do not use the site.",
 ("The service", f"<p>{SITE} provides online tools for e-commerce sellers, including tools that trim and sort shipping-label PDFs. We may change, suspend or remove any part of the service at any time.</p>"),
 ("Your files and responsibilities", """<ul><li>You must have the right to upload and process any file you add.</li><li>You are responsible for the content of your files, including any customer data inside them, and for complying with the laws that apply to it.</li><li>Do not upload unlawful, harmful or infringing material, and do not try to disrupt, overload or break into the service.</li><li>You allow us to store and process your files as described in our <a href="privacy.html">Privacy Policy</a> to provide and secure the service.</li></ul>"""),
 ("Check before you print or ship", "<p>Trimming and sorting are automatic. Labels come in different layouts, so results can occasionally be wrong or incomplete. <b>Always check the output before printing, handing parcels to couriers or shipping orders.</b> We are not responsible for mis-sorted, cropped or missing information.</p>"),
 ("Intellectual property", f"<p>The site, its design and code belong to {SITE} or its licensors. Your files remain yours. Third-party names and marks (including Meesho and courier names) belong to their owners and are used only to describe compatibility.</p>"),
 ("No warranty", "<p>The service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind, whether express or implied, including fitness for a particular purpose, accuracy and uninterrupted availability.</p>"),
 ("Limitation of liability", "<p>To the fullest extent permitted by law, we are not liable for any indirect, incidental or consequential loss, or for loss of profits, orders, data or goodwill, arising from your use of the service. Our total liability for any claim is limited to the amount you paid us for the service in the previous 12 months, which for free use is zero.</p>"),
 ("Third-party links and ads", "<p>The site may link to or display third-party websites and advertisements. We do not control them and are not responsible for their content or practices.</p>"),
 ("Termination", "<p>We may restrict or end access at any time, for example for misuse. You can stop using the service at any time and ask us to delete your files.</p>"),
 ("Governing law", "<p>These terms are governed by the laws of India. Courts in India will have jurisdiction, subject to any mandatory rights you have under the law of your country.</p>"),
 ("Changes", "<p>We may update these terms. Continuing to use the site after a change means you accept the new terms.</p>"),
 ("Contact", "<p>Questions about these terms? Please use our <a href=\"contact.html\">Contact</a> page.</p>"))

DISCLAIMER = L("Disclaimer",
 "Please read this notice about what this website is, and what it is not.",
 ("Not affiliated with Meesho or any courier", f"<p>{SITE} is an independent website. It is <b>not affiliated with, endorsed by, sponsored by or connected to</b> Meesho, Fashnear Technologies, Delhivery, Valmo, Shadowfax, Shiprocket, India Post, or any courier or logistics company. Meesho and all courier names and logos, including those of Delhivery, Valmo, Shadowfax, Shiprocket and India Post, are trademarks of their respective owners. They are shown only to identify the courier a tool works with, and do not mean any partnership or endorsement.</p>"),
 ("General information only", "<p>Everything on this site is provided for general information and convenience. It is not legal, tax, financial or business advice.</p>"),
 ("Accuracy of results", "<p>Label trimming and sorting are done automatically from the text and layout of the files you upload. We try to make them accurate but cannot guarantee that every label will be read, cropped or ordered correctly. Check the output before you use it.</p>"),
 ("AI assistant", "<p>The AI assistant is a computer program. Its answers can be wrong or out of date, and are not legal, tax or accounting advice. Parcel details come from the couriers, and profit and price figures are estimates based on what you enter. Always check anything important.</p>"),
 ("Courier tracking information", "<p>Tracking details shown on our tracking page come from the courier or, for India Post, from a third-party tracking service. They can be delayed, incomplete or different from what the courier's own app shows. Always confirm important deliveries with the courier.</p>"),
 ("Competitor and price information", "<p>Where a tool shows product, price, rating or review information from public marketplace pages, that data belongs to its original source, may be incomplete or out of date, and is shown without any guarantee. Make your own decisions and follow the marketplace&rsquo;s own rules.</p>"),
 ("External links and advertising", "<p>The site may contain links and advertisements from third parties. We do not endorse them and are not responsible for their content, products or services. Some links or ads may earn us revenue.</p>"),
 ("Use at your own risk", "<p>You use this website and its tools at your own risk. We are not liable for any loss or damage resulting from their use or from relying on their output. See our <a href=\"terms.html\">Terms of Service</a>.</p>"))

ABOUT = L("About SellerOne",
 f"{SITE} makes small, practical tools for online sellers in India, starting with Meesho shipping labels.",
 ("Why we built it", "<p>Packing day is full of repetitive work: cutting blank space off label sheets, putting parcels in courier order, finding the right SKU. We built tools that do these jobs in a few clicks.</p>"),
 ("What you can do today", """<ul><li><b>Label Trimmer.</b> Remove the empty space under each label and invoice.</li><li><b>Pickup Sorting.</b> Group labels by courier partner, then by SKU, and download a PDF per courier.</li><li><b>SKU Sorting.</b> Put all labels in SKU order, keeping variants of one product together.</li></ul><p>Trimming and sorting run in your browser, so results are quick even for large files.</p>"""),
 ("Independent and sensible", "<p>We are an independent project and are not affiliated with Meesho or any courier. Read our <a href=\"disclaimer.html\">Disclaimer</a>, <a href=\"privacy.html\">Privacy Policy</a> and <a href=\"terms.html\">Terms</a> to see how it all works.</p>"),
 ("Get in touch", "<p>We would love your feedback and ideas. Visit our <a href=\"contact.html\">Contact</a> page.</p>"))

def contact_page():
    if CONTACT_EMAIL:
        mail = f'<p class="mail"><a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a></p>'
    else:
        mail = '<p class="mail">Email address coming soon.</p>'
    return "Contact", f'''<section class="legal"><div class="wrap legal-wrap"><p class="intro">Questions, feedback, a problem with a file, or a request to delete your data? Send us a message and we will get back to you.</p>
<h2>Email</h2>{mail}
<h2>What to include</h2><ul><li>What you were trying to do and what happened.</li><li>For deletion requests: the file name and roughly when you uploaded it.</li></ul>
<p>We usually reply within a few working days. Please do not email us customer addresses or other personal data.</p></div></section>'''


def credits_page():
    R = [
     ("credit-vercel.png","Vercel","Hosting","Vercel runs this website and the small server functions behind the courier tracker and the AI assistant.","https://vercel.com"),
     ("credit-tokenharbor.png","TokenHarbor","AI models","TokenHarbor provides the AI models that power the SellerOne assistant.","https://tokenharbor.ai"),
     ("credit-groq.png","Groq","AI backup","Groq gives the assistant a fast backup, so answers keep coming even when the main models are busy.","https://groq.com"),
     ("credit-supabase.png","Supabase","Database and storage","Supabase keeps the private copy of uploaded label files in secure storage that is never shown to other visitors.","https://supabase.com"),
     ("credit-lightpanda.png","Lightpanda","Analytics tool","Lightpanda is the lightweight headless browser behind our competitor price analytics.","https://lightpanda.io"),
     ("credit-oracle.svg","Oracle Cloud","Cloud platform","Oracle Cloud&rsquo;s Free Tier helps us offer the competitor price analytics at no cost to sellers.","https://www.oracle.com/cloud/free/"),
     ("seller-cut-1.webp","Pexels","Photography","The seller photos on our home page and sign-in window come from Pexels and are used under the free Pexels licence: &ldquo;Woman Smiling while Holding the Package&rdquo; by Kampus Production, and photos of sellers carrying parcels. The home page versions have the background removed.","https://www.pexels.com/photo/woman-smiling-while-holding-the-package-7289733/"),
     ("credit-dribbble.svg","Dribbble","Design inspiration","The look of this site was inspired by the &ldquo;Calendar Scheduling Software website&rdquo; shot on Dribbble. Thank you to the designer for the idea.","https://dribbble.com/shots/26788665-Calendar-Scheduling-Software-website"),
    ]
    cards = "".join(f'<a class="cr-card" href="{u}" target="_blank" rel="noopener noreferrer"><img src="{i}" width="56" height="56" alt="{n} logo" loading="lazy"><span class="cr-tx"><small>{k}</small><b>{n}</b><span>{d}</span><em>{u.replace("https://","")}<i aria-hidden="true"> &#8599;</i></em></span></a>' for i,n,k,d,u in R)
    more = """<p><b>India Post</b> has no public tracking feed, so we look up India Post parcels through a third-party tracking service. Thank you to <a href="https://www.indiaposttrack.com" target="_blank" rel="noopener noreferrer">indiaposttrack.com</a>.</p>"""
    C = [("courier-delhivery.png","Delhivery","https://www.delhivery.com"),("courier-valmo.svg","Valmo","https://valmo.in"),("courier-shadowfax.png","Shadowfax","https://www.shadowfax.in"),
         ("courier-shiprocket.png","Shiprocket","https://www.shiprocket.in"),("courier-indiapost.png","India Post","https://www.indiapost.gov.in")]
    cour = "".join(f'<a class="cr-mini" href="{u}" target="_blank" rel="noopener noreferrer"><img src="{i}" width="36" height="36" alt="{n} logo" loading="lazy"><span><b>{n}</b><em>{u.replace("https://www.","").replace("https://","")}<i aria-hidden="true"> &#8599;</i></em></span></a>' for i,n,u in C)
    lic = """<p>These free, open-source tools run inside your browser on the label pages. Thank you to the people who build and share them.</p><ul>
<li><a href="https://mozilla.github.io/pdf.js/" target="_blank" rel="noopener noreferrer"><b>PDF.js</b></a>, reads your label PDFs, &copy; Mozilla Foundation, <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache License 2.0</a>.</li>
<li><a href="https://pdf-lib.js.org" target="_blank" rel="noopener noreferrer"><b>pdf-lib</b></a>, builds the trimmed and sorted PDFs, &copy; Andrew Dillon and contributors, <a href="https://github.com/Hopding/pdf-lib/blob/master/LICENSE.md" target="_blank" rel="noopener noreferrer">MIT License</a>.</li>
<li><a href="https://supabase.com" target="_blank" rel="noopener noreferrer"><b>Supabase JavaScript library</b></a>, &copy; Supabase, <a href="https://github.com/supabase/supabase-js/blob/master/LICENSE" target="_blank" rel="noopener noreferrer">MIT License</a>.</li>
<li><a href="https://fonts.google.com/specimen/Plus+Jakarta+Sans" target="_blank" rel="noopener noreferrer"><b>Plus Jakarta Sans</b></a> typeface from Google Fonts, &copy; The Plus Jakarta Sans Project Authors, <a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.</li>
</ul><p>Each licence allows free use. The full licence text is available at the links above.</p>"""
    title = "Credits and thanks"
    body = f'<section class="legal"><div class="wrap legal-wrap cr-wrap"><p class="intro">SellerOne is built on the work of many people and teams. Thank you to everyone below. Each card opens their website in a new tab, so you can try them too.</p><div class="cr-grid">{cards}</div><h2>Where tracking information comes from</h2><p>When you track a parcel, the status comes straight from the courier. Thank you to these couriers for making tracking available. You can visit their websites for official support.</p><div class="cr-mini-grid">{cour}</div><h2>Third-party tracking service</h2>{more}<h2>Open-source licences</h2>{lic}<h2>Pictures</h2><p>The seller on our page-not-found page is an AI-generated picture, not a real person.</p><h2>A note on names and logos</h2><p>All names, logos and trademarks belong to their owners and are shown only to say thank you. SellerOne is independent and is not affiliated with, or endorsed by, any of them. Courier, marketplace and brand names used on this site are covered in our <a href="disclaimer.html">Disclaimer</a>.</p></div></section>'
    return title, body

PAGES = [("privacy.html",) + PRIVACY, ("terms.html",) + TERMS, ("disclaimer.html",) + DISCLAIMER, ("about.html",) + ABOUT, ("contact.html",) + contact_page(), ("credits.html",) + credits_page()]
