import { Flame } from "lucide-react";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { SectionHeading } from "@/components/ui/Bits";
import { Carousel, Countdown } from "@/components/ui/Interactive";
import { Reveal } from "@/components/motion/Motion";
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

// SEO: the home page is canonical at "/" (other pages set their own via buildMetadata).
export const metadata = { alternates: { canonical: "/" } };

// US home — Sky Brand marketplace. Sections are ordered like the founder's reference: dense first screen,
// then categories, entrepreneur offer, deals, B2B, purposes, editorial, businesses, trending, proof, services, stories.
export default async function HomePage() {
  const [hero, spotlight, adverts, features, categories, deals, trending, editorial, stores, stats] = await Promise.all([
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
  ]);

  return (
    <div className="space-y-12 pb-16 pt-4 sm:space-y-16 lg:pt-6">
      {/* 1 · Hero + side cards */}
      <section className="wrap grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <HeroSlider slides={hero} />
        <HeroAside deal={pickDealOfDay(deals)} />
      </section>

      <AdSlot slot="home_hero" className="wrap" />

      {/* 2 · Trust strip */}
      <section className="wrap -mt-6 sm:-mt-10">
        <TrustStrip features={features} />
      </section>

      {/* 3 · Categories */}
      <section className="wrap">
        <SectionHeading eyebrow="16 categories · 1,200+ brands" title="Shop by" accent="category" href="/shop" hrefLabel="All products" />
        <CategoryRail categories={categories} />
      </section>

      <AdSlot slot="home_rail" className="wrap" />

      {/* 3b · Highlighted → most viewed & used → top sellers → new sellers (products, services, courses) */}
      <HomeTiers />

      {/* 4 · Entrepreneur plan + work with us */}
      <Reveal as="section" className="wrap">
        <EntrepreneurBanner />
      </Reveal>

      <Reveal as="section" className="wrap">
        <BecomeInfluencerBanner variant="home" />
      </Reveal>

      {/* 5 · Today's deals */}
      <section className="wrap">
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
      <Reveal as="section" className="wrap">
        <SpotlightBanners banners={spotlight} />
      </Reveal>

      {(await flag("ventures_public", true)) && <FutureTeaser />}

      {/* 7 · Explore by purpose */}
      <section className="wrap">
        <SectionHeading eyebrow="Whoever you are" title="Explore by" accent="purpose" description="Pick where you are in life — we'll show you where to begin." />
        <PurposeTabs />
      </section>

      {/* 8 · Editorial spotlight */}
      <Reveal as="section" className="wrap">
        <EditorialSpotlight picks={editorial} />
      </Reveal>

      {/* 9 · Featured business categories */}
      <section className="wrap">
        <SectionHeading eyebrow="112 business types · one engine" title="Featured business" accent="categories" href="/you" hrefLabel="Explore all" />
        <BusinessCategoryGrid />
      </section>

      {/* 10 · Trending */}
      <section className="wrap">
        <SectionHeading eyebrow="What India is buying" title="Trending" accent="right now" href="/shop?sort=popular" />
        <TrendingTabs products={trending} />
      </section>

      {/* 11 · Stats */}
      <Reveal as="section" className="wrap">
        <StatsBand stats={stats} />
      </Reveal>

      {/* 12 · How we help */}
      <section className="wrap">
        <HelpServices />
      </section>

      {/* 13 · Founder stories */}
      <Reveal as="section" className="wrap">
        <FounderStories stories={storiesFromStores(stores)} />
      </Reveal>

      {/* 14 · Education · network · affiliate */}
      <section className="wrap">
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
