// Twelve clearly-labelled SAMPLE brands (db seed 136). They show what a Sky storefront looks like. They are not real businesses, have no
// customers, orders or reviews, and every product is browse-only (status = 2, is_sample = 1). Image keys → public/media/samples/<key>.jpg.
// product: [name, headline, price, regularPrice (0 = none), image, description, tags, packName, packInfo, categoryName]
const P = (name, headline, price, reg, image, description, tags, pack = "1 unit", info = "Sample listing", cat = null) => ({ name, headline, price, reg, image, description, tags, pack, info, cat });
const S = (k) => `/media/samples/${k}.jpg`;
export const BRANDS = [
  {
    key: "hearth-and-hue", name: "Hearth & Hue Living", owner: "Sample owner", city: "Pune", state: "Maharashtra", sector: "retail", category: "home-d-cor-brand", template: "nordic",
    tagline: "calm rooms, made to last.", headline: "Furniture and decor for slower evenings.", intro: "A sample storefront for a home-decor and furniture label: big photography, clear prices, and a story section. Everything here is illustrative.",
    banner: S("hh-living"), hero: S("hh-living"), logo: "/media/samples/logos/hearth-and-hue.svg", gst: 18,
    products: [
      P("Emerald Velvet 3-Seater Sofa", "Deep green velvet on a solid-wood frame", 38900, 44900, S("hh-emerald-sofa"), "A three-seater with high-density foam cushions, a solid-wood frame and removable cushion covers. Shown at 210 cm wide.", "sofa,living room,velvet", "1 sofa", "Assembly included", "Home & Living"),
      P("Stone-Grey Tufted Sofa", "Button-tufted back with deep seats", 42500, 0, S("hh-grey-sofa"), "A tufted sofa in a soft woven grey, finished with two accent cushions. Designed for lounging as much as for guests.", "sofa,grey,tufted", "1 sofa", "Cushions included", "Home & Living"),
      P("Tan Leather 3-Seater", "Full-grain look with a warm patina", 56000, 62000, S("hh-tan-sofa"), "A low-profile three-seater in tan leather-look upholstery on slim wooden legs. Wipes clean and softens with use.", "sofa,leather,tan", "1 sofa", "Wooden legs", "Home & Living"),
      P("Ash-Wood Bar Stool", "Light, stackable, easy to move", 3400, 3900, S("hh-stool"), "A simple stool in pale ash-finish wood with a footrest. Works at a counter, a desk or as extra seating.", "stool,bar,wood", "1 stool", "Height 65 cm", "Home & Living"),
      P("Matte Ceramic Vase Trio", "Three shapes, one quiet palette", 1850, 0, S("hh-vases"), "Three hand-finished matte ceramic vases in complementary heights. Pair with dried stems for a long-lasting display.", "vase,ceramic,decor", "Set of 3", "Matte glaze", "Home & Living"),
      P("Blue-Glaze Dinner Plate Set", "Stoneware with a reactive glaze", 4200, 4800, S("hh-plates"), "Six stoneware dinner plates with a reactive blue glaze, so no two look exactly alike. Dishwasher and microwave safe.", "dinnerware,plates,stoneware", "Set of 6", "Dishwasher safe", "Kitchen & Dining"),
      P("Upholstered Dining Chair", "Curved back, beech legs", 6900, 7900, S("hh-chair"), "A supportive dining chair with a curved back, soft seat and beech-wood legs. Sold singly or in pairs.", "chair,dining,upholstered", "1 chair", "Seat height 46 cm", "Home & Living"),
      P("Soy Wax Candle in Glass", "Slow-burning, warm and woody", 749, 0, S("hh-candle"), "A soy-wax candle in a reusable glass jar with a cotton wick and a soft woody fragrance. Burns for about 40 hours.", "candle,soy,fragrance", "200 g", "Cotton wick", "Home & Living")
    ]
  },
  {
    key: "roast-and-ritual", name: "Roast & Ritual Coffee", owner: "Sample owner", city: "Chikmagalur", state: "Karnataka", sector: "food", category: "tea-and-coffee-brand", template: "kraft",
    tagline: "small-batch coffee, slow mornings.", headline: "Coffee roasted in small batches.", intro: "A sample storefront for a coffee roaster. It shows how bags, brewing gear and a tasting pass look side by side.",
    banner: S("rr-cup"), hero: S("rr-cheers"), logo: "/media/samples/logos/roast-and-ritual.svg", gst: 5,
    products: [
      P("Single-Estate Filter Coffee 250 g", "Medium roast, chocolate and caramel notes", 520, 560, S("rr-bag"), "Whole-bean medium roast from a single estate, packed in a resealable bag with a one-way valve. Grind to order.", "coffee,single estate,filter", "250 g", "Roast date on bag", "Kitchen & Dining"),
      P("Dark Roast Whole Beans 1 kg", "Bold and smoky for espresso", 1450, 0, S("rr-beans"), "A dark roast for espresso and moka pots. Packed in a one-kilo bag for households and small offices.", "coffee,dark roast,espresso", "1 kg", "Whole beans", "Kitchen & Dining"),
      P("Latte Cup Set of 2", "Wide-rim ceramic cups with saucers", 890, 1090, S("rr-latte"), "Two ceramic cups with saucers sized for a flat white or latte. Hand-wash recommended.", "cups,latte,ceramic", "Set of 2", "Ceramic", "Kitchen & Dining"),
      P("Pour-Over Sampler Box", "Three roasts to find your favourite", 799, 0, S("rr-cup"), "Three 100 g bags in light, medium and dark roast, with brewing notes for pour-over and French press.", "sampler,pour over,coffee", "3 x 100 g", "Brew guide included", "Kitchen & Dining"),
      P("Café Tasting Pass (2 people)", "A guided cupping at our roastery", 1200, 0, S("rr-cheers"), "Two seats at a guided tasting where you compare three coffees side by side. An example of a service sold as a product.", "experience,tasting,coffee", "2 seats", "Duration 90 minutes", "Kitchen & Dining")
    ]
  },
  {
    key: "spice-route-pantry", name: "Spice Route Pantry", owner: "Sample owner", city: "Kochi", state: "Kerala", sector: "food", category: "spices-and-masala-brand", template: "saffron",
    tagline: "whole spices, honest blends.", headline: "Spices and teas from the source.", intro: "A sample storefront for a spice and tea brand, showing gift boxes, blends and pantry staples.",
    banner: S("sp-spices"), hero: S("sp-spices"), logo: "/media/samples/logos/spice-route-pantry.svg", gst: 5,
    products: [
      P("Whole Spice Gift Box", "Twelve jars for a well-stocked kitchen", 1299, 1499, S("sp-spices"), "Twelve small jars of whole spices in a gift box, with a card of simple cooking ideas. Ideal as a housewarming gift.", "spices,gift,whole spices", "12 jars", "Gift box", "Kitchen & Dining"),
      P("Masala Chai Blend 250 g", "Cardamom, ginger and cinnamon", 349, 0, S("sp-chai"), "A strong CTC tea blended with cardamom, ginger and cinnamon for a proper cup of masala chai.", "tea,masala chai,blend", "250 g", "Resealable pouch", "Kitchen & Dining"),
      P("Wild Forest Honey 500 g", "Raw, unheated and unblended", 640, 0, "/media/products/p-honey.jpg", "Raw honey from forest-edge hives, filtered but not heated. Crystallisation is natural.", "honey,raw,natural", "500 g", "Glass jar", "Kitchen & Dining"),
      P("Darjeeling First Flush 100 g", "Light, floral and bright", 590, 650, "/media/products/p-tea.jpg", "A light first-flush black tea with a floral finish. Brew at 90 degrees for three minutes.", "tea,darjeeling,first flush", "100 g", "Tin", "Kitchen & Dining"),
      P("Ceramic Spice Cup Set", "Stoneware cups for the masala dabba", 999, 0, S("sp-cups"), "Four speckled stoneware cups that double as small bowls for dry spices or chutneys.", "stoneware,cups,kitchen", "Set of 4", "Speckled glaze", "Kitchen & Dining")
    ]
  },
  {
    key: "kora-weaves", name: "Kora Weaves", owner: "Sample owner", city: "Varanasi", state: "Uttar Pradesh", sector: "fashion", category: "ethnic-wear-label", template: "luxe",
    tagline: "handloom, worn well.", headline: "Weaves, festive wear and finishing touches.", intro: "A sample storefront for an ethnic-wear label with sarees, festive sets and accessories.",
    banner: S("kw-saree"), hero: S("kw-saree"), logo: "/media/samples/logos/kora-weaves.svg", gst: 5,
    products: [
      P("Banarasi-Style Silk Saree", "Zari border in a rich aubergine", 14500, 16500, S("kw-saree"), "A silk-blend saree with a woven zari border and a matching blouse piece. Dry-clean only.", "saree,silk,festive", "1 saree", "Blouse piece included", "Fashion & Clothing"),
      P("Chikankari Anarkali Set", "Soft white with fine hand embroidery", 5900, 0, S("kw-anarkali"), "A three-piece anarkali set with chikankari-style embroidery in breathable cotton. True-to-size chart on the page.", "anarkali,chikankari,festive", "Set of 3", "Cotton", "Fashion & Clothing"),
      P("Handloom Cotton Kurta", "Everyday cotton in earthy tones", 1899, 2199, "/media/products/p-kurta.jpg", "A handloom cotton kurta with a relaxed fit and side slits. Gets softer with every wash.", "kurta,handloom,cotton", "1 piece", "Machine-wash cold", "Fashion & Clothing"),
      P("Basket-Weave Handbag", "Structured tan bag with a top handle", 3200, 0, S("kw-bag-tan"), "A structured handbag with a woven body, leather-look trim and a magnetic closure. Fits a small tablet.", "handbag,woven,tan", "1 bag", "Inner pocket", "Fashion & Clothing"),
      P("Structured Red Handbag", "A bold work-to-evening bag", 4800, 5400, S("kw-bag-red"), "A compact structured bag in a glossy red finish with a turn-lock and a detachable strap.", "handbag,red,structured", "1 bag", "Detachable strap", "Fashion & Clothing"),
      P("Freshwater Pearl Strand", "A classic strand with a silver clasp", 2750, 0, S("kw-pearls"), "A single strand of freshwater pearls with a sterling-silver clasp, in a gift box.", "pearls,necklace,jewellery", "45 cm", "Gift box", "Jewellery & Watches"),
      P("Silver Halo Ring", "92.5 sterling silver with cubic zirconia", 6400, 7200, S("kw-ring"), "A halo-style ring in 92.5 sterling silver set with cubic zirconia stones. Sizes on request.", "ring,silver,jewellery", "1 ring", "92.5 silver", "Jewellery & Watches")
    ]
  },
  {
    key: "pixel-forge-studio", name: "Pixel Forge Studio", owner: "Sample owner", city: "Bengaluru", state: "Karnataka", sector: "services", category: "website-development-agency", template: "cloudline",
    tagline: "websites that work while you sleep.", headline: "Websites, brand and growth for small businesses.", intro: "A sample storefront for a digital agency. Service packages are listed like products so customers can compare scope and timelines.",
    banner: S("pf-studio"), hero: S("pf-desk"), logo: "/media/samples/logos/pixel-forge-studio.svg", gst: 18,
    products: [
      P("Starter Website (5 pages)", "A fast, mobile-first business site", 24999, 29999, S("pf-code"), "A five-page responsive website with contact form, Google Maps and basic on-page SEO. Delivered in two weeks after content is shared.", "website,design,service", "1 project", "2-week delivery", "Business Services"),
      P("Online Store Build", "Catalogue, checkout and order emails", 59999, 0, S("pf-dash"), "A store with up to 50 products, payment gateway set-up, shipping rules and a training session for your team.", "ecommerce,store,service", "1 project", "4-week delivery", "Business Services"),
      P("Brand Identity Kit", "Logo, colours, type and templates", 19999, 0, S("pf-desk"), "A logo suite, colour palette, type pairing and social templates, delivered as an editable brand guide.", "branding,logo,service", "1 project", "10-day delivery", "Business Services"),
      P("Monthly Social Media Care", "12 posts, 4 reels, monthly report", 14999, 0, S("pf-team"), "A monthly plan covering planning, design, scheduling and a simple performance report. Billed monthly, cancel any time.", "social media,marketing,service", "Per month", "Monthly", "Business Services")
    ]
  },
  {
    key: "green-acre-organics", name: "Green Acre Organics", owner: "Sample owner", city: "Nashik", state: "Maharashtra", sector: "agri", category: "farm-to-home-vegetable-delivery", template: "verde",
    tagline: "from our rows to your kitchen.", headline: "Seasonal produce, delivered the week it is picked.", intro: "A sample storefront for a farm-to-home brand with weekly boxes and subscription-style orders.",
    banner: S("ga-field"), hero: S("ga-veg1"), logo: "/media/samples/logos/green-acre-organics.svg", gst: 0,
    products: [
      P("Seasonal Vegetable Box 5 kg", "A mix of what is in season", 699, 0, S("ga-veg1"), "A mixed box of seasonal vegetables packed on the morning of dispatch. Contents change weekly.", "vegetables,box,seasonal", "5 kg", "Weekly delivery", "Health & Wellness"),
      P("Fresh Greens & Herbs Box", "Leafy greens for the week", 449, 0, S("ga-veg2"), "A crate of leafy greens and fresh herbs, washed and packed in breathable bags.", "greens,herbs,fresh", "2 kg", "Washed", "Health & Wellness"),
      P("Farmers' Market Basket", "A bigger box for families", 1199, 1349, S("ga-veg3"), "A larger box mixing vegetables, fruit and pantry staples from the farm and nearby growers.", "basket,family,farm", "8 kg", "Weekly delivery", "Health & Wellness"),
      P("Gourds & Carrots Combo", "Everyday cooking vegetables", 349, 0, S("ga-veg4"), "A practical combo of bottle gourd, ridge gourd, carrots and green chillies for everyday cooking.", "vegetables,combo,everyday", "3 kg", "Fresh", "Health & Wellness")
    ]
  },
  {
    key: "solarnest-energy", name: "SolarNest Energy", owner: "Sample owner", city: "Jaipur", state: "Rajasthan", sector: "energy", category: "rooftop-solar-installer", template: "volt",
    tagline: "power your home from the sun.", headline: "Rooftop solar and electric mobility.", intro: "A sample storefront for a clean-energy installer, showing equipment, services and electric two-wheelers.",
    banner: S("sn-wind"), hero: S("sn-solar"), logo: "/media/samples/logos/solarnest-energy.svg", gst: 12,
    products: [
      P("Home Solar Starter Kit", "Panels, inverter and mounting hardware", 185000, 198000, "/media/products/p-solar-kit.jpg", "A residential rooftop kit with panels, an inverter and mounting structure. Site survey and net-metering help are separate services.", "solar,kit,rooftop", "1 kit", "Installation extra", "Green Energy & Solar"),
      P("Rooftop Solar Site Survey", "Roof check, sizing and a written quote", 1499, 0, S("sn-solar"), "An on-site survey with shadow analysis, load review and a written quote. Refundable against a full installation.", "solar,survey,service", "1 visit", "Service", "Green Energy & Solar"),
      P("Home EV Charger 7.4 kW", "Wall-mounted AC charger with cable", 32000, 0, S("sn-charger"), "A wall-mounted AC charger with a five-metre cable and a weather-resistant enclosure. Installation by a qualified electrician.", "ev,charger,home", "1 unit", "Installation extra", "EV & Mobility"),
      P("Electric Scooter", "City range, removable battery", 89990, 94990, "/media/products/p-electric-scooter.jpg", "A city scooter with a removable battery and a digital display. Range varies with load and riding style.", "scooter,electric,ev", "1 vehicle", "Registration extra", "EV & Mobility"),
      P("Folding Electric Bike", "Pedal-assist commuter", 54990, 0, "/media/products/p-e-bike.jpg", "A pedal-assist electric bike with a folding frame for apartment living and last-mile commuting.", "e-bike,folding,commuter", "1 vehicle", "Battery included", "EV & Mobility")
    ]
  },
  {
    key: "flow-fitness", name: "Flow Fitness & Yoga", owner: "Sample owner", city: "Bengaluru", state: "Karnataka", sector: "fitness", category: "yoga-studio", template: "pastel",
    tagline: "move well, feel well.", headline: "Classes, programmes and gear for everyday movement.", intro: "A sample storefront for a yoga and fitness studio selling memberships, programmes and equipment.",
    banner: S("ff-beach"), hero: S("ff-yoga"), logo: "/media/samples/logos/flow-fitness.svg", gst: 18,
    products: [
      P("Online Yoga Membership - 3 Months", "Live and recorded classes", 2999, 3499, S("ff-yoga"), "Three months of live evening classes and a library of recordings, for all levels. Switch to a studio plan any time.", "yoga,membership,online", "3 months", "Digital access", "Sports & Fitness"),
      P("Group Class Pass - 10 Sessions", "Flexible, valid for three months", 1999, 0, S("ff-beach"), "Ten drop-in group sessions you can use across morning and evening batches. Bookable through the studio.", "yoga,pass,class", "10 sessions", "Valid 3 months", "Sports & Fitness"),
      P("Strength Foundations Programme", "Six weeks, three sessions a week", 3499, 0, S("ff-strength"), "A coached six-week strength programme with a written plan, form videos and weekly check-ins.", "strength,programme,training", "6 weeks", "Coached", "Sports & Fitness"),
      P("Core Workout Series", "Short sessions for busy days", 1299, 0, S("ff-core"), "A series of short core sessions you can do at home with a mat. Includes a printable weekly schedule.", "core,home workout,series", "4 weeks", "Digital access", "Sports & Fitness"),
      P("Non-Slip Yoga Mat", "6 mm cushioning with a grippy finish", 1499, 1799, "/media/products/p-yoga-mat.jpg", "A 6 mm mat with a textured non-slip surface and a carry strap. Easy to wipe clean.", "yoga mat,fitness,gear", "1 mat", "6 mm", "Sports & Fitness"),
      P("Hex Dumbbell Pair", "Rubber-coated, home-gym friendly", 4999, 0, "/media/products/p-dumbbells.jpg", "A pair of rubber-coated hex dumbbells that will not roll away. Choose your weight on the product page.", "dumbbells,strength,gear", "Pair", "Rubber coated", "Sports & Fitness")
    ]
  },
  {
    key: "page-turner-books", name: "Page Turner Books & Learning", owner: "Sample owner", city: "Chennai", state: "Tamil Nadu", sector: "education", category: "gift-and-hamper-store", template: "editorial",
    tagline: "stories, study and quiet corners.", headline: "Books and study essentials, curated.", intro: "A sample storefront for an independent bookseller and learning-supplies shop.",
    banner: S("pt-library"), hero: S("pt-nook"), logo: "/media/samples/logos/page-turner-books.svg", gst: 12,
    products: [
      P("Study Planner & Notebook Set", "Weekly planner with ruled notebooks", 649, 0, S("pt-journal"), "A weekly planner and two ruled notebooks in a matching colour, with thick paper that handles fountain pens.", "planner,notebook,stationery", "Set of 3", "A5", "Books & Education"),
      P("Reading Nook Starter Kit", "A book, a candle and a bookmark", 1299, 0, S("pt-nook"), "A curated gift set with a paperback of your choice, a small candle and a leather bookmark.", "gift,reading,books", "1 set", "Choose your book", "Books & Education"),
      P("Classic Hardcover Collection", "Twelve timeless hardcovers", 3499, 3999, S("pt-spines"), "Twelve classic hardcovers in matching bindings. Titles are chosen from public-domain classics.", "books,classics,hardcover", "12 books", "Hardcover", "Books & Education"),
      P("School Library Bundle", "Starter library for a classroom", 24999, 0, S("pt-library"), "A bulk bundle of 150 age-appropriate titles for a school or community library, with shelf labels and a lending register.", "school,library,bulk", "150 books", "Bulk order", "Books & Education"),
      P("Exam Season Stationery Combo", "Everything but the motivation", 499, 0, S("pt-apple"), "A combo of pens, highlighters, sticky notes and a geometry set. Easy gift for exam season.", "stationery,exam,combo", "Combo", "Sample listing", "Books & Education")
    ]
  },
  {
    key: "forgeworks-components", name: "ForgeWorks Components", owner: "Sample owner", city: "Coimbatore", state: "Tamil Nadu", sector: "b2b", category: "contract-manufacturer", template: "forge",
    tagline: "precision parts, delivered in bulk.", headline: "Components and fabrication for businesses.", intro: "A sample B2B storefront. Bulk items list a minimum order quantity and are quoted per order.",
    banner: S("fw-aisle"), hero: S("fw-robotics"), logo: "/media/samples/logos/forgeworks-components.svg", gst: 18,
    products: [
      P("Custom Metal Fabrication", "Cut, bend and weld to your drawing", 4500, 0, S("fw-sparks"), "Sheet and structural fabrication to your drawing. Price shown is a per-job starting rate; the final quote depends on material and quantity.", "fabrication,metal,b2b,wholesale", "Per job", "MOQ 1 job", "Business Services"),
      P("PCB Assembly - 100 Units", "SMT assembly with functional test", 38000, 0, S("fw-pcb"), "Surface-mount assembly of 100 boards with a functional test report. You supply the files and parts, or we source them.", "pcb,electronics,b2b,wholesale", "100 units", "MOQ 100", "Electronics & Gadgets"),
      P("Embedded Circuit Modules", "Pre-tested modules for product makers", 12500, 0, S("fw-circuit"), "A pack of pre-tested modules for prototyping and small production runs, with datasheets.", "modules,electronics,b2b,wholesale", "Pack of 50", "MOQ 1 pack", "Electronics & Gadgets"),
      P("Pallet Racking Package", "Selective racking for a small warehouse", 96000, 0, S("fw-racks"), "A selective pallet racking package with uprights, beams and safety pins. Layout and installation quoted separately.", "racking,warehouse,b2b,wholesale", "1 bay set", "MOQ 1 set", "Business Services"),
      P("Industrial Automation Starter Cell", "Compact cell for pilot lines", 245000, 0, S("fw-robotics"), "A compact automation cell with controller and safety guarding, intended for pilot lines and training. Commissioning included.", "automation,industrial,b2b,wholesale", "1 cell", "MOQ 1", "Business Services")
    ]
  },
  {
    key: "skin-and-soil", name: "Skin & Soil Botanicals", owner: "Sample owner", city: "Mumbai", state: "Maharashtra", sector: "beauty", category: "skincare-brand", template: "apothecary",
    tagline: "plant-led care, plainly made.", headline: "Skincare and rituals with short ingredient lists.", intro: "A sample storefront for a skincare brand, showing ingredient-led product pages and gift sets.",
    banner: S("ss-flatlay"), hero: S("ss-flatlay"), logo: "/media/samples/logos/skin-and-soil.svg", gst: 18,
    products: [
      P("Botanical Face Oil Set", "Oil, balm and a roller for evenings", 2499, 2899, S("ss-flatlay"), "A three-piece evening set with a facial oil, a balm and a stone roller. Patch-test before first use.", "skincare,face oil,set", "Set of 3", "Patch test advised", "Beauty & Personal Care"),
      P("Everyday Glow Makeup Edit", "A small edit of lips, cheeks and eyes", 1899, 0, S("ss-makeup"), "A compact edit of lip, cheek and eye products in wearable shades, in a travel pouch.", "makeup,edit,gift", "Set of 6", "Travel pouch", "Beauty & Personal Care"),
      P("Silk Hair Ritual Kit", "Shampoo, mask and a hair oil", 1699, 0, S("ss-hair"), "A three-step hair kit for shine and manageability. Suitable for most hair types.", "hair care,kit,shampoo", "Set of 3", "All hair types", "Beauty & Personal Care"),
      P("Spa-at-Home Foot Ritual", "Soak, scrub and moisturiser", 1299, 0, S("ss-spa"), "A foot-care set with a mineral soak, a gentle scrub and a rich moisturiser for a ten-minute weekly ritual.", "spa,foot care,gift", "Set of 3", "For weekly use", "Beauty & Personal Care"),
      P("Brightening Serum 30 ml", "A light daily serum", 1299, 1499, "/media/products/p-skincare-serum.jpg", "A lightweight daily serum in a dropper bottle. Use with sunscreen in the morning.", "serum,skincare,daily", "30 ml", "Dropper bottle", "Beauty & Personal Care")
    ]
  },
  {
    key: "tiffin-and-table", name: "Tiffin & Table Kitchens", owner: "Sample owner", city: "Hyderabad", state: "Telangana", sector: "food", category: "cloud-kitchen", template: "aurora",
    tagline: "home-style meals, delivered warm.", headline: "A cloud kitchen with bowls, bakes and brunch.", intro: "A sample storefront for a cloud kitchen, showing how a menu, subscriptions and desserts can live on one page.",
    banner: S("tt-grill"), hero: S("tt-bowl"), logo: "/media/samples/logos/tiffin-and-table.svg", gst: 5,
    products: [
      P("Protein Power Bowl", "Grains, greens and a protein of your choice", 249, 0, S("tt-bowl"), "A balanced bowl with grains, seasonal vegetables and a protein of your choice. Available as a weekly subscription.", "bowl,meal,healthy", "1 bowl", "Serves 1", "Kitchen & Dining"),
      P("Berry Cheesecake Slice", "Fresh berries on a biscuit base", 249, 0, S("tt-cake"), "A creamy cheesecake slice topped with fresh berries. Order a day ahead for the freshest slices.", "dessert,cake,berries", "1 slice", "Contains dairy", "Kitchen & Dining"),
      P("Pancake Brunch Box", "Stacked pancakes with honey", 329, 0, S("tt-pancakes"), "A stack of fluffy pancakes with honey and fruit, packed for brunch delivery.", "brunch,pancakes,breakfast", "1 box", "Serves 1", "Kitchen & Dining"),
      P("Rainbow Salad Bowl", "Crisp vegetables with a citrus dressing", 229, 0, S("tt-salad"), "A colourful salad with seasonal vegetables, chickpeas and a citrus dressing on the side.", "salad,healthy,vegan", "1 bowl", "Serves 1", "Kitchen & Dining"),
      P("Pasta Salad Box", "Cold pasta with herbs and tomatoes", 259, 0, S("tt-pasta"), "A cold pasta salad with cherry tomatoes, herbs and a light dressing. Good for office lunches.", "pasta,salad,lunch", "1 box", "Serves 1", "Kitchen & Dining"),
      P("Weekend Grill Platter", "Mixed grills with dips for sharing", 449, 549, S("tt-grill"), "A shareable platter of mixed grills with roasted vegetables and dips, packed to stay warm.", "grill,platter,sharing", "1 platter", "Serves 2", "Kitchen & Dining")
    ]
  }
];
