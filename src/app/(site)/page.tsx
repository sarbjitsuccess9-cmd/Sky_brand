import { Flame } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { SectionHeading } from "@/components/ui/Bits";
import { Carousel, Countdown } from "@/components/ui/Interactive";
import { Reveal } from "@/components/motion/Reveal";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { getBanners, getHomeFeatures, listCategories, listProducts, listStorefronts } from "@/features/catalog/queries";
import { getPlatformStats, pickDealOfDay, productsByIds } from "@/features/home/queries";
import { storiesFromStores } from "@/features/home/stories";
import { HeroSlider } from "@/features/home/components/HeroSlider";
import { HeroAside } from "@/features/home/components/HeroAside";
import { TrustStrip } from "@/features/home/components/TrustStrip";
import { CategoryRail } from "@/features/home/components/CategoryRail";
import { EntrepreneurBanner } from "@/features/home/components/EntrepreneurBanner";
import { SpotlightBanners } from "@/features/home/components/SpotlightBanners";
import { PurposeTabs } from "@/features/home/components/PurposeTabs";
import { EditorialSpotlight } from "@/features/home/components/EditorialSpotlight";
import { BusinessCategoryGrid } from "@/features/home/components/BusinessCategoryGrid";
import { TrendingTabs } from "@/features/home/components/TrendingTabs";
import { StatsBand } from "@/features/home/components/StatsBand";
import { HelpServices } from "@/features/home/components/HelpServices";
import { FounderStories } from "@/features/home/components/FounderStories";
import { AdvertBanners } from "@/features/home/components/AdvertBanners";
import { Marquees } from "@/features/home/components/Marquees";
import { AppPromo } from "@/features/home/components/AppPromo";
import { flag } from "@/features/admin/flags";
import { FutureTeaser } from "@/features/ventures/components/Cards";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";
import { HomeTiers } from "@/features/visibility/components/HomeTiers";
import { ForYou } from "@/features/intent/components/ForYou";
import { HomeJsonLd } from "@/features/seo/homeLd";
import { IdeasServicesDuo } from "@/features/intent/components/IdeasServicesDuo";
import { ContinueRow } from "@/features/intent/components/ContinueRow";
import { freshIdeasForHome, ideasForHome } from "@/features/intent/queries";
import { listSectors } from "@/features/business/queries";
import { TestimonialsSection } from "@/features/business/components/Testimonials";

// SEO: the home page is canonical at "/" (other pages set their own via buildMetadata).
export const metadata = buildMetadata({
  title: "Sky Brand — Shop. Learn. Build. Grow.",
  absoluteTitle: true,
  description: "Shop 100+ categories, learn with Sky Academy and turn your idea into a business with the Business Engine: brand, documents, storefront and first orders.",
  path: "/",
});

// US home — Sky Brand marketplace. Sections are ordered like the founder's reference: dense first screen,
// then categories, entrepreneur offer, deals, B2B, purposes, editorial, businesses, trending, proof, services, stories.
export default async function HomePage() {
  const [hero, spotlight, adverts, features, categories, deals, trending, editorial, stores, stats, ideas, sectors, bulk, fresh] = await Promise.all([
    getBanners("hero"),
    getBanners("spotlight"),
    getBanners("advert"),
    getHomeFeatures(),
    listCategories(),
    listProducts({ flag: "deals", limit: 14 }),
    listProducts({ limit: 36 }),
    productsByIds([9, 10, 19]), // walnut lamp · oak armchair · leather tote — "raw textures"
    listStorefronts(6),
    getPlatformStats(),
    ideasForHome(4),
    listSectors(),
    listProducts({ b2b: true, limit: 5 }).catch(() => []),
    freshIdeasForHome(4),
  ]);

  return (
    // One flex column so intent can re-order sections with CSS alone (src/features/intent/config.ts): each block carries data-sec.
    <div className="ix-col gap-14 pb-20 pt-4 sm:gap-20 lg:gap-24 lg:pt-6">
      <HomeJsonLd />
      {/* 1 · Hero + side cards */}
      <section data-sec="hero" className="wrap grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <HeroSlider slides={hero} />
        <HeroAside deal={pickDealOfDay(deals)} />
      </section>

      <div data-sec="foryou" className="-mt-6 space-y-6 sm:-mt-8">
        <ForYou ideas={ideas} fresh={fresh} bulk={bulk} />
        <ContinueRow />
      </div>

      <AdSlot slot="home_hero" className="wrap" />

      {/* 2 · Trust strip */}
      <section data-sec="trust" className="wrap -mt-6 sm:-mt-10">
        <TrustStrip features={features} />
      </section>

      {/* 3 · Categories */}
      <section data-sec="categories" className="wrap">
        <SectionHeading eyebrow="Browse the marketplace" title="Shop by" accent="category" href="/shop" hrefLabel="All products" />
        <CategoryRail categories={categories} />
      </section>

      <AdSlot slot="home_rail" className="wrap" />

      {/* 3b · Highlighted → most viewed & used → top sellers → new sellers (products, services, courses) */}
      <div data-sec="tiers"><HomeTiers /></div>

      {/* 4 · Entrepreneur plan + work with us */}
      <Reveal as="section" data-sec="entrepreneur" className="wrap">
        <EntrepreneurBanner />
      </Reveal>

      <Reveal as="section" data-sec="creator" className="wrap">
        <BecomeInfluencerBanner variant="home" />
      </Reveal>

      {/* 5 · Today's deals */}
      <section data-sec="deals" className="wrap">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <h2 className="flex items-center gap-2 font-display text-[28px] font-bold tracking-[-0.03em] sm:text-4xl">
              <Flame className="size-8 text-sale" /> Today&apos;s <span className="font-serif font-normal italic tracking-normal text-brand">deals</span>
            </h2>
            <Countdown />
          </div>
          <a href="/shop/deals" className="text-sm font-semibold text-brand hover:underline">View all deals →</a>
        </div>
        <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 lg:gap-4">
          {deals.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </Carousel>
      </section>

      {/* 6 · B2B + own brand */}
      <Reveal as="section" data-sec="b2b" className="wrap">
        <SpotlightBanners banners={spotlight} />
      </Reveal>

      {(await flag("ventures_public", true)) && <FutureTeaser />}

      {/* 7 · Explore by purpose */}
      <section data-sec="purpose" className="wrap">
        <SectionHeading eyebrow="Whoever you are" title="Explore by" accent="purpose" description="Pick where you are in life — we'll show you where to begin." />
        <PurposeTabs />
      </section>

      {/* 8 · Editorial spotlight */}
      <Reveal as="section" data-sec="editorial" className="wrap">
        <EditorialSpotlight picks={editorial} />
      </Reveal>

      {/* 9 · Featured business categories */}
      <section data-sec="duo" className="wrap">
        <IdeasServicesDuo ideas={ideas} sectors={sectors.length} />
      </section>

      <section data-sec="businesses" className="wrap">
        <SectionHeading eyebrow="112 business types · one engine" title="Featured business" accent="categories" href="/you" hrefLabel="Explore all" />
        <BusinessCategoryGrid />
      </section>

      {/* 10 · Trending */}
      <section data-sec="trending" className="wrap">
        <SectionHeading eyebrow="What India is buying" title="Trending" accent="right now" href="/shop?sort=popular" />
        <TrendingTabs products={trending} />
      </section>

      {/* 11 · Stats */}
      <Reveal as="section" data-sec="stats" className="wrap">
        <StatsBand stats={stats} />
      </Reveal>

      {/* 12 · How we help */}
      <section data-sec="help" className="wrap">
        <HelpServices />
      </section>

      {/* 13 · Founder stories */}
      <Reveal as="section" data-sec="stories" className="wrap empty:hidden">
        <FounderStories stories={storiesFromStores(stores)} />
      </Reveal>

      {/* 13b · Real, consented testimonials (renders nothing until staff add some) */}
      <div data-sec="testimonials" className="empty:hidden"><TestimonialsSection on="home" /></div>

      {/* 14 · Education · network · affiliate */}
      <section data-sec="education" className="wrap">
        <AdvertBanners banners={adverts} />
      </section>

      {/* 15 · Marquees */}
      <Marquees />

      {/* 16 · App */}
      <Reveal as="section" className="wrap">
        <AppPromo products={trending} />
      </Reveal>
    </div>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 120s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 120;
