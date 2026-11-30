import { businessImage, media } from "@/lib/media";

// Picks the most fitting photo for a business_modules row by keywords in its key/name/tags,
// so the 112-type explorer doesn't repeat one picture per category.
const RULES: [RegExp, string][] = [
  [/restaurant|cafe|catering|food_truck|bar_pub|bakery/, media.business.restaurant],
  [/hotel|lodging|travel|tourism|co_working/, media.business.hotel],
  [/dental|clinic|diagnostic|physio|healthcare|mental|nutrition/, media.business.healthcare],
  [/pharmacy|medical/, media.category.pharmacy],
  [/beauty|salon|spa/, media.business.beautySalon],
  [/gym|fitness|yoga/, media.business.fitness],
  [/ev_|electric|automobile|taxi|car_wash/, media.business.ev],
  [/solar|energy|waste/, media.business.solar],
  [/electronics|mobile_store|gadget/, media.product.smartphone],
  [/fashion|textile|apparel|print_on_demand/, media.category.fashion],
  [/jewel/, media.category.jewellery],
  [/optical|eyewear/, media.product.sunglasses],
  [/furniture|interior|carpentry/, media.product.armchair],
  [/flower|nursery|garden/, media.product.plant],
  [/grocery|kirana|food_processing|dairy|poultry/, media.category.kitchen],
  [/organic|agri|farming/, media.business.agriculture],
  [/aquaculture|marine|fish/, media.business.marine],
  [/book|tuition|course|language|skill|education/, media.business.education],
  [/legal|law|accounting|tax|insurance/, media.business.legal],
  [/financial|wealth|market_research|trading|b2b/, media.business.trading],
  [/real_estate|property|storage/, media.business.realEstate],
  [/construction|painting|plumbing|electrical|metal|hardware/, media.business.construction],
  [/manufactur|printing|paper/, media.business.manufacturing],
  [/import|export|freight/, media.business.importExport],
  [/logistic|courier|warehous|cold_chain|delivery/, media.business.logistics],
  [/cloud|hosting|cyber/, media.business.hosting],
  [/software|saas|app_dev|web_dev|ai_|blockchain|it_/, media.business.software],
  [/graphic|video|animation|music|photo|content|creative/, media.business.creative],
  [/digital_marketing|social|influencer|affiliate|network_marketing/, media.banner.affiliate],
  [/event|wedding|party/, media.banner.handshake],
  [/consult|recruit|hr/, media.people.professional],
  [/ecommerce|dropship|b2c|vending/, media.business.ecommerce],
  [/appliance|laundr|cleaning|pest|pet|toy/, media.business.workshops],
];

export function moduleImage(m: { module_key: string; name: string; tags: string | null; category: string | null }): string {
  const hay = `${m.module_key} ${m.name.toLowerCase()} ${m.tags ?? ""}`;
  for (const [re, img] of RULES) if (re.test(hay)) return img;
  return businessImage(m.category);
}
