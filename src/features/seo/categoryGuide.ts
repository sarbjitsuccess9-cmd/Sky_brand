// Buying and selling guidance for each marketplace category (shown on /shop/category/<id-slug>). General advice written for this site:
// no prices, no stock claims, no statements about other companies. Categories not listed here get a generic guide built from the
// category's own description (see guideFor).
export type CategoryGuide = { intro: string; lookFor: string[]; sellerTip: string; faqs: { q: string; a: string }[] };

const G: Record<string, CategoryGuide> = {
  "health & wellness": {
    intro: "Supplements, superfoods and daily wellness items are a trust purchase: you want to know what is inside, who made it and how it is stored. Read labels carefully and buy from sellers who show batch, expiry and ingredient details.",
    lookFor: ["A full ingredient list and the manufacturer's name and address", "Expiry or best-before date and batch number on the pack", "Food-safety licence details for edible products", "Clear usage instructions; ask a doctor if you have a health condition", "Honest claims: nothing here replaces medical advice"],
    sellerTip: "Show the label, the licence number where required and the pack size in photos. Avoid medical claims you cannot support.",
    faqs: [{ q: "How do I check a health product is genuine?", a: "Check the label for the manufacturer, batch and expiry, look for the licence details required for the product type, and buy from sellers who answer questions clearly. Report anything that looks wrong from the product page." }, { q: "Can supplements replace medicine?", a: "No. Supplements are not a substitute for medical treatment. Talk to a doctor before starting anything, especially if you take medicines or have a condition." }],
  },
  "fashion & clothing": {
    intro: "Fit and fabric decide whether clothes get worn. Use the size chart rather than guessing, read the fabric and care details, and check the return window before you buy.",
    lookFor: ["A size chart with measurements in centimetres or inches", "Fabric composition and care instructions", "Photos that show the garment on a person and flat", "Return and exchange terms for size issues", "Colour notes: screens vary slightly"],
    sellerTip: "Add measurements for every size, photograph in daylight and say how much the colour may differ on screen. It cuts returns.",
    faqs: [{ q: "How do I choose the right size online?", a: "Measure a garment that fits you well and compare it with the size chart on the product page. If you are between sizes, check the fit notes and the return window." }, { q: "What if the colour looks different?", a: "Screens vary. Read the colour description and customer photos, and use the return option if the item is not as described." }],
  },
  "beauty & personal care": {
    intro: "Skincare, fragrance and grooming are personal, so check ingredients, skin-type notes and expiry before buying, and patch-test new products.",
    lookFor: ["Full ingredient list (INCI) and skin or hair type guidance", "Manufacturing and expiry dates", "Pack size and price per unit", "Brand or authorised seller information", "Allergy warnings and patch-test advice"],
    sellerTip: "List ingredients and shelf life, say who the product suits and who should avoid it, and store stock away from heat and sun.",
    faqs: [{ q: "How do I know a cosmetic is original?", a: "Buy from sellers who show brand authorisation or sourcing details, check batch and expiry on the pack, and compare the pack with the brand's own description." }, { q: "Should I patch-test new products?", a: "Yes. Try a small amount on your inner arm first, and stop using it if you notice irritation." }],
  },
  "home & living": {
    intro: "Lighting, furniture and decor look different in a room than in a photo. Check dimensions, materials, assembly needs and delivery terms before you order.",
    lookFor: ["Exact dimensions and weight, so you can check the fit", "Material and finish details", "Whether assembly is needed and who does it", "Packaging and damage policy for bulky items", "Warranty terms for lamps, fittings and furniture"],
    sellerTip: "Photograph the item with a known object for scale and state the dimensions in the title or first line of the description.",
    faqs: [{ q: "How do I check if furniture will fit my room?", a: "Compare the product's length, width and height with your space, including doorways and lifts. Allow room to open doors or drawers." }, { q: "What if a bulky item arrives damaged?", a: "Take photos of the parcel and item and contact the seller or support within the time stated in the return policy." }],
  },
  "electronics & gadgets": {
    intro: "For phones, laptops, audio and wearables, specifications and warranty matter more than the brand name alone. Compare specs, check what is in the box and read the warranty terms.",
    lookFor: ["Model number and key specifications", "Warranty length and who services the product", "What is in the box: charger, cable, manual", "GST invoice for warranty claims", "Return window for faulty items"],
    sellerTip: "Publish the exact model number, a spec table and the warranty terms. Buyers compare these before they compare price.",
    faqs: [{ q: "Do I get a GST invoice for electronics?", a: "Sellers issue invoices for taxable sales. Keep it, because warranty claims and returns usually need it." }, { q: "How do I compare two similar gadgets?", a: "Line up the specifications you care about, such as battery, memory and warranty, and read reviews from verified buyers." }],
  },
  "ev & mobility": {
    intro: "Electric scooters, e-bikes and EV bookings involve safety, range and service. Check the battery specification, range claims under what conditions, charging details and where service is available.",
    lookFor: ["Battery capacity, charging time and stated range, and the conditions of the test", "Motor power and top speed within legal limits", "Warranty on the battery and motor", "Service and spare-parts availability in your area", "Registration and licence requirements for the model"],
    sellerTip: "State range under normal riding conditions, the warranty on the battery and your service arrangements clearly.",
    faqs: [{ q: "Do electric scooters need registration or a licence?", a: "It depends on the model's power and speed and on current rules. Check the specification and ask the seller or your local transport office before you buy." }, { q: "How is range measured?", a: "Stated range is usually from a test in set conditions. Real range varies with load, speed, terrain and battery age." }],
  },
  "green energy & solar": {
    intro: "Solar kits, inverters and energy-saving products save money only when sized properly. Match capacity to your load, check certifications and understand installation and warranty.",
    lookFor: ["Rated capacity and what load it can run", "Standards and certifications for the product", "Installation requirements and who does it", "Warranty periods for panels, inverters and batteries", "Any subsidy or net-metering rules that apply in your state"],
    sellerTip: "Explain sizing with an example, list certifications and describe installation and service clearly.",
    faqs: [{ q: "How do I choose the size of a solar system?", a: "Add up the power of the appliances you want to run and how long you use them, then compare with the system's rated output. An installer can confirm sizing for your site." }, { q: "Are there subsidies for solar?", a: "Schemes vary by state and change over time. Check your state's current rules or ask an installer." }],
  },
  "real estate": {
    intro: "Property is the largest purchase most people make, so verify everything. Check title, approvals and registration, and visit before you pay anything.",
    lookFor: ["Clear title and the seller's identity", "Approvals and registration status for the project or plot", "Exact area and what it includes", "Payment schedule and agreement terms", "A site visit before any payment"],
    sellerTip: "Show approvals, area details and a map, and be transparent about the status of the project.",
    faqs: [{ q: "Is it safe to book a property online?", a: "Treat an online booking as the start, not the end. Verify documents, visit the site and use a lawyer before making payments." }, { q: "What documents should I check?", a: "Title documents, approvals, encumbrance status and the sale agreement. A property lawyer can review them for you." }],
  },
  "business services": {
    intro: "GST, trademark, incorporation and CA services are best bought from a provider who explains scope, timeline and fees up front. Ask what is included and what you must provide.",
    lookFor: ["A clear scope and list of documents needed", "Timeline and what happens if the authority raises queries", "Total fees, including government charges", "Who does the work: a qualified professional or an agent", "How you will receive acknowledgements and certificates"],
    sellerTip: "Publish a document checklist and a clear scope; buyers trust providers who say what is not included.",
    faqs: [{ q: "What is usually included in a GST registration service?", a: "The provider prepares and files the application with your documents. Scope, fees and timeline vary, so ask for them in writing." }, { q: "Do I need a CA for company registration?", a: "A professional is not always mandatory, but many founders use one to avoid mistakes. Choose a provider who explains each step." }],
  },
  "tech & hosting": {
    intro: "Websites, hosting, cloud and software are bought on reliability and support. Compare resources, uptime commitments, backups and how to get help.",
    lookFor: ["Resources included: storage, bandwidth, memory", "Backups and security features", "Support hours and response channels", "Renewal terms and how to move away", "Whether you own your domain and data"],
    sellerTip: "Be specific about resources and support. Publish response times you can keep.",
    faqs: [{ q: "What should I look for in web hosting?", a: "Resources that fit your site, backups, security, reliable support and clear renewal terms. Check you can export your data." }, { q: "Do I own my domain name?", a: "You should be listed as the registrant. Check this with whoever registers it for you." }],
  },
  pharmacy: {
    intro: "Medicines and healthcare essentials need extra care. Buy only from licensed sellers, follow your doctor's prescription and check expiry and packaging.",
    lookFor: ["Seller's drug licence details where required", "A valid prescription for prescription medicines", "Batch number and expiry on the pack", "Sealed, undamaged packaging", "Storage instructions"],
    sellerTip: "Show licence details, accept prescriptions only as the law requires and keep products stored as directed.",
    faqs: [{ q: "Can I buy prescription medicines online?", a: "Only from licensed sellers and with a valid prescription as required by law. If a seller does not ask for one, be cautious." }, { q: "How do I check a medicine is not expired?", a: "Check the expiry date and batch on the pack when it arrives, and do not use anything damaged or past its date." }],
  },
  "outdoor & travel": {
    intro: "Backpacks, tents and gear are bought on capacity, weight and durability. Compare dimensions, materials and weather ratings against your trips.",
    lookFor: ["Capacity in litres or the number of people a tent sleeps", "Weight and packed size", "Material and waterproof rating", "Zips, seams and stitching quality in photos", "Return terms in case of defects"],
    sellerTip: "State capacity and weight clearly and show the product in use; it answers most pre-sale questions.",
    faqs: [{ q: "How do I choose a backpack size?", a: "Pick by trip length: smaller packs for day trips, larger for multi-day. Check the torso-length fit notes and the weight when empty." }, { q: "What does a waterproof rating mean?", a: "It describes how much water pressure the fabric resists. Higher ratings suit heavier rain; check seams and zips too." }],
  },
  "kitchen & dining": {
    intro: "Coffee machines, cookware and pantry items work best when they suit how you cook. Check the material, capacity, power and cleaning needs.",
    lookFor: ["Capacity and dimensions", "Material, including whether it is food-grade", "Power rating and compatibility with your cooktop", "Cleaning and care instructions", "Warranty on appliances"],
    sellerTip: "Mention compatible cooktops, capacity in litres and care steps; show the product in use.",
    faqs: [{ q: "Is this cookware induction compatible?", a: "Check the product page for induction compatibility. If it is not stated, ask the seller before ordering." }, { q: "How do I look after non-stick cookware?", a: "Use soft utensils, avoid high empty heat and hand-wash as the care guide advises." }],
  },
  "sports & fitness": {
    intro: "Training gear, yoga and running essentials should match your level and space. Check sizing, material and safety guidance, and start gently.",
    lookFor: ["Size or weight range and the load rating", "Material and grip", "Space needed to use or store it", "Safety guidance and instructions", "Warranty or return terms"],
    sellerTip: "State weight limits and sizes plainly, and add basic safety guidance.",
    faqs: [{ q: "How do I choose running shoes?", a: "Look at cushioning, fit and the surface you run on. Try them at the end of the day when feet are slightly larger and check the return policy." }, { q: "Do I need a doctor's advice before a new routine?", a: "If you have a health condition or have been inactive for long, speak to a doctor before starting an intense routine." }],
  },
  "jewellery & watches": {
    intro: "Jewellery and watches are bought on materials, purity and trust. Check the metal, stone details, hallmark and certificate, and the seller's return policy.",
    lookFor: ["Metal and purity, with hallmark details where applicable", "Stone type and certification for gemstones", "Weight and dimensions", "Warranty for watches and service centre information", "Insured, tracked delivery and a clear return window"],
    sellerTip: "Show hallmarks and certificates, and state weight and purity precisely.",
    faqs: [{ q: "What is a hallmark?", a: "A mark that indicates the purity of precious metal, applied under the rules that cover it. Check the product page and your invoice for the details." }, { q: "How do I keep a watch warranty valid?", a: "Keep the invoice and warranty card, and have repairs done at authorised service centres." }],
  },
  "books & education": {
    intro: "Books, courses and learning kits are best chosen by level and goal. Check the edition, language, level and what is included before ordering.",
    lookFor: ["Edition, author and language", "Level and syllabus match", "What is included: workbook, access, supplements", "Format and delivery: printed or digital", "Return terms for printed items"],
    sellerTip: "State the edition, language and level clearly, and add the contents page photo.",
    faqs: [{ q: "How do I choose the right edition?", a: "Check the edition and year against your syllabus or course. If you are unsure, ask the seller before buying." }, { q: "Can I learn business skills on Sky Brand?", a: "Yes. Sky Academy has courses and degrees on starting and running a business." }],
  },
};

/** Guide for a category; unknown categories get a generic one built from their description. */
export function guideFor(name: string, description?: string | null): CategoryGuide {
  const g = G[name.trim().toLowerCase()];
  if (g) return g;
  const d = (description ?? "").trim();
  return {
    intro: `${d ? `${d.replace(/\.$/, "")}. ` : ""}Compare specifications and photos, read the seller's policies and check delivery and return terms before you order in ${name}.`,
    lookFor: ["Clear photos and an honest description", "Seller name, location and contact options", "Price, GST and delivery charges shown before checkout", "Return and warranty terms", "Reviews from verified buyers"],
    sellerTip: "Use your own photos, state every specification and keep your stock count accurate.",
    faqs: [{ q: `How do I buy ${name.toLowerCase()} safely?`, a: "Read the product page and seller policies, check delivery and return terms, and use the chat or contact options if anything is unclear." }],
  };
}
