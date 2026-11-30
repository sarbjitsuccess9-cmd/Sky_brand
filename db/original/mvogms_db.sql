-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Nov 30, 2026 at 08:33 AM
-- Server version: 10.4.28-MariaDB
-- PHP Version: 8.2.4

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `mvogms_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `ad`
--

CREATE TABLE `ad` (
  `id` int(11) NOT NULL,
  `highight_vid_over_products` varchar(255) NOT NULL,
  `highight_img_over_products` varchar(255) NOT NULL,
  `highight_over_products_brand_name` varchar(255) NOT NULL,
  `highight_over_products_brand_keywords` varchar(255) NOT NULL,
  `highight_over_products_brand_img` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ad_campaigns`
--

CREATE TABLE `ad_campaigns` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `platform` enum('google','facebook','instagram','amazon','flipkart','meesho') DEFAULT NULL,
  `type` varchar(50) DEFAULT NULL,
  `budget` decimal(10,2) DEFAULT 0.00,
  `status` enum('draft','active','paused','completed','cancelled') DEFAULT 'draft',
  `targeting` text DEFAULT NULL COMMENT 'JSON targeting',
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `banners`
--

CREATE TABLE `banners` (
  `id` int(11) NOT NULL,
  `zone` enum('hero','spotlight','advert') NOT NULL DEFAULT 'hero',
  `image_path` varchar(255) NOT NULL,
  `eyebrow` varchar(100) DEFAULT NULL,
  `title` varchar(150) NOT NULL,
  `subtitle` varchar(255) DEFAULT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  `old_price` decimal(10,2) DEFAULT NULL,
  `link` varchar(255) DEFAULT '#',
  `product_id` int(30) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `date_created` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `banners`
--

INSERT INTO `banners` (`id`, `zone`, `image_path`, `eyebrow`, `title`, `subtitle`, `price`, `old_price`, `link`, `product_id`, `sort_order`, `status`, `date_created`) VALUES
(1, 'hero', 'images/banner_2_product.png', 'New Era', 'Smart Wearables 2026', 'Track more, worry less', 2499.00, 2999.00, 'category.php?cat=electronics', NULL, 1, 1, '2026-07-21 18:17:27'),
(2, 'hero', 'images/banner_2_product.png', 'Trending Now', 'Everyday Essentials', 'Handpicked deals across every category', NULL, NULL, 'shop.php', NULL, 2, 1, '2026-07-21 18:17:27'),
(3, 'spotlight', 'images/banner_2_product.png', 'Laptops', 'Work From Anywhere', 'Lightweight power for everyday work.', NULL, NULL, '#', NULL, 1, 1, '2026-07-21 18:17:27'),
(4, 'spotlight', 'images/banner_2_product.png', 'Audio', 'Sound That Moves You', 'Immersive audio, all-day comfort.', NULL, NULL, '#', NULL, 2, 1, '2026-07-21 18:17:27'),
(5, 'spotlight', 'images/banner_2_product.png', 'Smart Home', 'A Smarter Home Starts Here', 'Connected devices for modern living.', NULL, NULL, '#', NULL, 3, 1, '2026-07-21 18:17:27'),
(6, 'advert', 'images/adv_1.png', NULL, 'Trends 2026', 'Discover what everyone is shopping for this season.', NULL, NULL, '#', NULL, 1, 1, '2026-07-21 18:17:27'),
(7, 'advert', 'images/adv_2.png', 'Trends 2026', 'Sale -45%', 'Limited-time markdowns on select categories.', NULL, NULL, '#', NULL, 2, 1, '2026-07-21 18:17:27'),
(8, 'advert', 'images/adv_3.png', NULL, 'Trends 2026', 'Fresh arrivals added every week.', NULL, NULL, '#', NULL, 3, 1, '2026-07-21 18:17:27');

-- --------------------------------------------------------

--
-- Table structure for table `business_modules`
--

CREATE TABLE `business_modules` (
  `id` int(11) NOT NULL,
  `module_key` varchar(50) NOT NULL,
  `name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `icon` varchar(50) DEFAULT 'fa-store',
  `category` varchar(50) DEFAULT NULL,
  `tags` text DEFAULT NULL COMMENT 'Comma-separated tags',
  `is_active` tinyint(1) DEFAULT 1,
  `is_featured` tinyint(1) DEFAULT 0,
  `display_order` int(11) DEFAULT 0,
  `parent_id` int(11) DEFAULT NULL,
  `module_path` varchar(255) DEFAULT NULL COMMENT 'Path to module folder',
  `config` text DEFAULT NULL COMMENT 'JSON config',
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `business_modules`
--

INSERT INTO `business_modules` (`id`, `module_key`, `name`, `description`, `icon`, `category`, `tags`, `is_active`, `is_featured`, `display_order`, `parent_id`, `module_path`, `config`, `created_at`, `updated_at`) VALUES
(1, 'b2b', 'B2B Wholesale', 'Business to Business wholesale trading', 'fa-handshake', 'trading', 'wholesale, distribution', 1, 1, 1, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(2, 'b2c', 'B2C Retail', 'Business to Consumer retail selling', 'fa-store', 'retail', 'retail, ecommerce', 1, 1, 2, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(3, 'manufacturing', 'Manufacturing', 'Production and manufacturing business', 'fa-industry', 'production', 'factory, production', 1, 1, 3, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(4, 'restaurant', 'Restaurant & Cafe', 'Restaurant, cafe, or hotel management', 'fa-utensils', 'hospitality', 'food, hospitality', 1, 1, 4, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(5, 'real_estate', 'Real Estate', 'Property dealing and real estate', 'fa-building', 'property', 'property, construction', 1, 0, 5, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(6, 'import_export', 'Import / Export', 'International trade business', 'fa-globe', 'trading', 'international, logistics', 1, 1, 6, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(7, 'network_marketing', 'Network Marketing', 'Multi-level marketing and MLM', 'fa-network-wired', 'marketing', 'mlm, direct selling', 1, 0, 7, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(8, 'consulting', 'Consulting & HR', 'Management consulting and HR services', 'fa-briefcase', 'services', 'consulting, hr', 1, 1, 8, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(9, 'education', 'Education & Training', 'Teaching, training, and coaching', 'fa-graduation-cap', 'services', 'education, coaching', 1, 0, 9, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(10, 'ecommerce', 'E-Commerce', 'Online store and marketplace selling', 'fa-shopping-bag', 'retail', 'online, marketplace', 1, 1, 10, NULL, NULL, NULL, '2026-07-18 15:18:21', '2026-07-18 15:18:21'),
(11, 'logistics', 'Logistics & Transport', 'Module for logistics & transport services', 'fa-store', 'services', 'transport, supply chain', 1, 0, 11, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(12, 'healthcare', 'Healthcare & Clinic', 'Module for healthcare & clinic management', 'fa-store', 'services', 'medical, clinic', 1, 0, 12, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(13, 'beauty_salon', 'Beauty & Salon', 'Module for beauty salons & wellness', 'fa-store', 'retail', 'salon, wellness', 1, 0, 13, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(14, 'fitness_gym', 'Gym & Fitness', 'Module for gyms & fitness centers', 'fa-store', 'services', 'fitness, health', 1, 0, 14, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(15, 'automobile', 'Automobile Dealership', 'Module for automobile dealerships', 'fa-store', 'retail', 'cars, vehicles', 1, 0, 15, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(16, 'electronics', 'Electronics & Gadgets', 'Module for electronics & gadgets retail', 'fa-store', 'retail', 'tech, gadgets', 1, 0, 16, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(17, 'fashion', 'Fashion & Apparel', 'Module for fashion & apparel retail', 'fa-store', 'retail', 'clothing, style', 1, 0, 17, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(18, 'jewellery', 'Jewellery & Accessories', 'Module for jewellery & accessories retail', 'fa-store', 'retail', 'luxury, gems', 1, 0, 18, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(19, 'pharmacy', 'Pharmacy & Medical Store', 'Module for pharmacy & medical stores', 'fa-store', 'retail', 'medicine, health', 1, 0, 19, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(20, 'travel_tourism', 'Travel & Tourism', 'Module for travel & tourism services', 'fa-store', 'services', 'tours, holidays', 1, 0, 20, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(21, 'event_management', 'Event Management', 'Module for event management services', 'fa-store', 'services', 'events, planning', 1, 0, 21, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(22, 'photography', 'Photography & Studio', 'Module for photography & studio services', 'fa-store', 'services', 'photos, shoots', 1, 0, 22, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(23, 'digital_marketing', 'Digital Marketing Agency', 'Module for digital marketing agencies', 'fa-store', 'services', 'seo, ads, social', 1, 0, 23, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(24, 'it_software', 'IT & Software Development', 'Module for IT & software development services', 'fa-store', 'services', 'tech, development', 1, 0, 24, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(25, 'agriculture', 'Agriculture & Farming', 'Module for agriculture & farming', 'fa-store', 'production', 'farming, crops', 1, 0, 25, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(26, 'construction', 'Construction & Contracting', 'Module for construction & contracting', 'fa-store', 'production', 'building, infrastructure', 1, 0, 26, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(27, 'interior_design', 'Interior Design', 'Module for interior design services', 'fa-store', 'services', 'décor, architecture', 1, 0, 27, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(28, 'printing', 'Printing & Packaging', 'Module for printing & packaging services', 'fa-store', 'production', 'print, packaging', 1, 0, 28, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(29, 'courier', 'Courier & Delivery', 'Module for courier & delivery services', 'fa-store', 'services', 'delivery, logistics', 1, 0, 29, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(30, 'laundry', 'Laundry & Dry Cleaning', 'Module for laundry & dry cleaning retail', 'fa-store', 'retail', 'cleaning, garments', 1, 0, 30, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(31, 'pet_services', 'Pet Services & Grooming', 'Module for pet services & grooming', 'fa-store', 'services', 'pets, grooming', 1, 0, 31, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(32, 'art_craft', 'Art & Handicrafts', 'Module for art & handicrafts retail', 'fa-store', 'retail', 'handmade, crafts', 1, 0, 32, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(33, 'food_processing', 'Food Processing & Packaging', 'Module for food processing & packaging', 'fa-store', 'production', 'food, fmcg, processing', 1, 0, 33, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(34, 'textile_manufacturing', 'Textile & Fabric Manufacturing', 'Module for textile & fabric manufacturing', 'fa-store', 'production', 'fabric, garments, weaving', 1, 0, 34, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(35, 'furniture_making', 'Furniture & Woodwork', 'Module for furniture & woodwork', 'fa-store', 'production', 'furniture, wood, carpentry', 1, 0, 35, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(36, 'metal_fabrication', 'Metal Fabrication & Welding', 'Module for metal fabrication & welding', 'fa-store', 'production', 'metal, steel, fabrication', 1, 0, 36, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(37, 'paper_manufacturing', 'Paper & Stationery', 'Module for paper & stationery manufacturing', 'fa-store', 'production', 'paper, office, printing', 1, 0, 37, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(38, 'grocery_store', 'Grocery & Kirana Store', 'Module for grocery & kirana stores', 'fa-store', 'retail', 'grocery, daily-needs, kirana', 1, 0, 38, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(39, 'bakery_store', 'Bakery & Confectionery', 'Module for bakery & confectionery stores', 'fa-store', 'retail', 'bakery, sweets, cakes', 1, 0, 39, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(40, 'flower_shop', 'Florist & Flower Shop', 'Module for florist & flower shops', 'fa-store', 'retail', 'flowers, gifting, decor', 1, 0, 40, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(41, 'book_store', 'Bookstore & Library', 'Module for bookstores & libraries', 'fa-store', 'retail', 'books, stationery, education', 1, 0, 41, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(42, 'hardware_store', 'Hardware & Building Materials', 'Module for hardware & building materials stores', 'fa-store', 'retail', 'hardware, construction, tools', 1, 0, 42, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(43, 'furniture_store', 'Furniture Showroom', 'Module for furniture showrooms', 'fa-store', 'retail', 'furniture, home, interior', 1, 0, 43, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(44, 'mobile_store', 'Mobile & Accessories Shop', 'Module for mobile & accessories shops', 'fa-store', 'retail', 'mobile, repair, accessories', 1, 0, 44, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(45, 'optical_store', 'Optical & Eyewear', 'Module for optical & eyewear stores', 'fa-store', 'retail', 'glasses, lenses, eye-care', 1, 0, 45, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(46, 'toy_store', 'Toys & Hobby Store', 'Module for toys & hobby stores', 'fa-store', 'retail', 'toys, kids, games', 1, 0, 46, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(47, 'legal_services', 'Legal & Law Firm', 'Module for legal & law firm services', 'fa-store', 'services', 'legal, lawyer, litigation', 1, 0, 47, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(48, 'accounting_tax', 'Accounting & Taxation', 'Module for accounting & taxation services', 'fa-store', 'services', 'finance, gst, audit, tax', 1, 0, 48, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(49, 'insurance_broker', 'Insurance Brokerage', 'Module for insurance brokerage', 'fa-store', 'services', 'insurance, life, health', 1, 0, 49, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(50, 'real_estate_broker', 'Real Estate Brokerage', 'Module for real estate brokerage', 'fa-store', 'services', 'property, broker, rental', 1, 0, 50, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(51, 'recruitment_agency', 'Recruitment & Staffing', 'Module for recruitment & staffing agencies', 'fa-store', 'services', 'hiring, jobs, placement', 1, 0, 51, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(52, 'financial_planning', 'Financial Advisory & Wealth', 'Module for financial advisory & wealth management', 'fa-store', 'services', 'wealth, investment, planning', 1, 0, 52, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(53, 'market_research', 'Market Research & Insights', 'Module for market research & insights', 'fa-store', 'services', 'data, surveys, analytics', 1, 0, 53, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(54, 'saas_platform', 'SaaS / Software Product', 'Module for SaaS & software products', 'fa-store', 'technology', 'software, subscription, tech', 1, 0, 54, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(55, 'app_development', 'App & Mobile Development', 'Module for app & mobile development', 'fa-store', 'technology', 'mobile, apps, development', 1, 0, 55, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(56, 'web_development', 'Web Development Agency', 'Module for web development agencies', 'fa-store', 'technology', 'websites, coding, design', 1, 0, 56, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(57, 'ai_automation', 'AI & Automation Solutions', 'Module for AI & automation solutions', 'fa-store', 'technology', 'ai, automation, bots, ml', 1, 0, 57, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(58, 'cybersecurity', 'Cybersecurity Services', 'Module for cybersecurity services', 'fa-store', 'technology', 'security, firewall, compliance', 1, 0, 58, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(59, 'cloud_services', 'Cloud & Hosting Services', 'Module for cloud & hosting services', 'fa-store', 'technology', 'cloud, aws, hosting, storage', 1, 0, 59, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(60, 'blockchain_web3', 'Blockchain & Web3 Solutions', 'Module for blockchain & Web3 solutions', 'fa-store', 'technology', 'blockchain, crypto, nft, defi', 1, 0, 60, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(61, 'graphic_design', 'Graphic Design & Branding', 'Module for graphic design & branding', 'fa-store', 'creative', 'design, branding, logos', 1, 0, 61, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(62, 'video_production', 'Video Production & Editing', 'Module for video production & editing', 'fa-store', 'creative', 'video, editing, youtube', 1, 0, 62, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(63, 'animation_studio', 'Animation & Motion Graphics', 'Module for animation & motion graphics', 'fa-store', 'creative', 'animation, 3d, motion', 1, 0, 63, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(64, 'music_production', 'Music & Audio Production', 'Module for music & audio production', 'fa-store', 'creative', 'music, recording, podcast', 1, 0, 64, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(65, 'content_writing', 'Content Writing & Copywriting', 'Module for content writing & copywriting', 'fa-store', 'creative', 'writing, seo, content', 1, 0, 65, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(66, 'social_media_agency', 'Social Media Management', 'Module for social media management', 'fa-store', 'creative', 'social, instagram, facebook', 1, 0, 66, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(67, 'catering_service', 'Catering & Event Food', 'Module for catering & event food services', 'fa-store', 'hospitality', 'catering, events, wedding', 1, 0, 67, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(68, 'hotel_lodging', 'Hotel & Lodging', 'Module for hotel & lodging', 'fa-store', 'hospitality', 'hotel, accommodation, stay', 1, 0, 68, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(69, 'bar_pub', 'Bar & Pub', 'Module for bar & pub', 'fa-store', 'hospitality', 'drinks, nightlife, beverages', 1, 0, 69, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(70, 'food_truck', 'Food Truck & Street Food', 'Module for food truck & street food', 'fa-store', 'hospitality', 'street-food, mobile, quick', 1, 0, 70, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(71, 'wedding_planning', 'Wedding Planning & Decor', 'Module for wedding planning & decor', 'fa-store', 'hospitality', 'wedding, events, planning', 1, 0, 71, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(72, 'party_rental', 'Party & Equipment Rental', 'Module for party & equipment rental', 'fa-store', 'hospitality', 'rental, party, decorations', 1, 0, 72, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(73, 'freight_forwarding', 'Freight & Cargo Forwarding', 'Module for freight & cargo forwarding', 'fa-store', 'logistics', 'freight, cargo, shipping', 1, 0, 73, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(74, 'warehousing_storage', 'Warehousing & Storage', 'Module for warehousing & storage', 'fa-store', 'logistics', 'warehouse, storage, inventory', 1, 0, 74, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(75, 'cold_chain', 'Cold Chain & Refrigerated Logistics', 'Module for cold chain & refrigerated logistics', 'fa-store', 'logistics', 'cold, frozen, perishable', 1, 0, 75, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(76, 'courier_express', 'Express Courier Services', 'Module for express courier services', 'fa-store', 'logistics', 'courier, delivery, speed', 1, 0, 76, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(77, 'taxi_rental', 'Taxi & Vehicle Rental', 'Module for taxi & vehicle rental', 'fa-store', 'logistics', 'taxi, rental, cabs', 1, 0, 77, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(78, 'ev_charging', 'EV Charging Stations', 'Module for EV charging stations', 'fa-store', 'logistics', 'electric, ev, charging', 1, 0, 78, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(79, 'organic_farming', 'Organic Farming & Produce', 'Module for organic farming & produce', 'fa-store', 'agriculture', 'organic, farming, natural', 1, 0, 79, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(80, 'dairy_farming', 'Dairy & Milk Production', 'Module for dairy & milk production', 'fa-store', 'agriculture', 'dairy, milk, cattle', 1, 0, 80, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(81, 'poultry_farming', 'Poultry & Eggs', 'Module for poultry & eggs', 'fa-store', 'agriculture', 'poultry, chicken, eggs', 1, 0, 81, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(82, 'aquaculture', 'Aquaculture & Fish Farming', 'Module for aquaculture & fish farming', 'fa-store', 'agriculture', 'fish, aquaculture, marine', 1, 0, 82, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(83, 'solar_installation', 'Solar Panel Installation', 'Module for solar panel installation', 'fa-store', 'agriculture', 'solar, energy, renewable', 1, 0, 83, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(84, 'waste_management', 'Waste Recycling & Management', 'Module for waste recycling & management', 'fa-store', 'agriculture', 'recycling, waste, green', 1, 0, 84, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(85, 'nursery_gardening', 'Nursery & Gardening', 'Module for nursery & gardening', 'fa-store', 'agriculture', 'plants, garden, landscaping', 1, 0, 85, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(86, 'tuition_center', 'Tuition & Coaching Center', 'Module for tuition & coaching centers', 'fa-store', 'education', 'tuition, coaching, exam', 1, 0, 86, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(87, 'online_courses', 'Online Course Platform', 'Module for online course platforms', 'fa-store', 'education', 'e-learning, online, courses', 1, 0, 87, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(88, 'language_training', 'Language & Communication Skills', 'Module for language & communication skills training', 'fa-store', 'education', 'language, english, foreign', 1, 0, 88, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(89, 'skill_development', 'Vocational & Skill Training', 'Module for vocational & skill training', 'fa-store', 'education', 'skill, workshop, training', 1, 0, 89, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(90, 'fitness_training', 'Personal Fitness Training', 'Module for personal fitness training', 'fa-store', 'education', 'gym, trainer, workout', 1, 0, 90, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(91, 'dental_clinic', 'Dental Clinic', 'Module for dental clinics', 'fa-store', 'health', 'dental, teeth, clinic', 1, 0, 91, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(92, 'physiotherapy', 'Physiotherapy & Rehab', 'Module for physiotherapy & rehab', 'fa-store', 'health', 'physio, therapy, rehab', 1, 0, 92, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(93, 'yoga_studio', 'Yoga & Meditation Studio', 'Module for yoga & meditation studios', 'fa-store', 'health', 'yoga, meditation, wellness', 1, 0, 93, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(94, 'nutrition_diet', 'Nutrition & Diet Consultancy', 'Module for nutrition & diet consultancy', 'fa-store', 'health', 'nutrition, diet, health', 1, 0, 94, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(95, 'mental_health', 'Mental Health & Counseling', 'Module for mental health & counseling', 'fa-store', 'health', 'psychology, therapy, mental', 1, 0, 95, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(96, 'diagnostic_lab', 'Diagnostic Lab & Pathology', 'Module for diagnostic lab & pathology', 'fa-store', 'health', 'lab, tests, diagnostics', 1, 0, 96, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(97, 'plumbing_services', 'Plumbing & Sanitation', 'Module for plumbing & sanitation services', 'fa-store', 'services', 'plumbing, pipes, water', 1, 0, 97, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(98, 'electrical_services', 'Electrical & Wiring Services', 'Module for electrical & wiring services', 'fa-store', 'services', 'electric, wiring, repair', 1, 0, 98, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(99, 'painting_services', 'Painting & Waterproofing', 'Module for painting & waterproofing services', 'fa-store', 'services', 'painting, home, exterior', 1, 0, 99, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(100, 'carpentry_services', 'Carpentry & Woodwork', 'Module for carpentry & woodwork services', 'fa-store', 'services', 'carpentry, repair, wood', 1, 0, 100, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(101, 'cleaning_services', 'Housekeeping & Cleaning', 'Module for housekeeping & cleaning services', 'fa-store', 'services', 'cleaning, housekeeping, wash', 1, 0, 101, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(102, 'pest_control', 'Pest Control Services', 'Module for pest control services', 'fa-store', 'services', 'pest, fumigation, insects', 1, 0, 102, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(103, 'appliance_repair', 'Appliance Repair & Service', 'Module for appliance repair & service', 'fa-store', 'services', 'repair, ac, fridge, washing', 1, 0, 103, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(104, 'dropshipping', 'Dropshipping Business', 'Module for dropshipping business', 'fa-store', 'retail', 'dropshipping, online, retail', 1, 0, 104, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(105, 'print_on_demand', 'Print-on-Demand Store', 'Module for print-on-demand stores', 'fa-store', 'retail', 'pod, custom, t-shirts', 1, 0, 105, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(106, 'affiliate_marketing', 'Affiliate Marketing', 'Module for affiliate marketing', 'fa-store', 'services', 'affiliate, commission, blogging', 1, 0, 106, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(107, 'influencer_agency', 'Influencer Talent Agency', 'Module for influencer talent agencies', 'fa-store', 'services', 'influencer, social, talent', 1, 0, 107, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(108, 'co_working_space', 'Co-working Space Rental', 'Module for co-working space rental', 'fa-store', 'services', 'coworking, office, rent', 1, 0, 108, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(109, 'self_storage', 'Self-Storage Units', 'Module for self-storage units', 'fa-store', 'services', 'storage, rental, space', 1, 0, 109, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(110, 'car_wash', 'Car Wash & Detailing', 'Module for car wash & detailing', 'fa-store', 'services', 'car-wash, detailing, auto', 1, 0, 110, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(111, 'laundromat', 'Laundromat & Dry Cleaning', 'Module for laundromat & dry cleaning', 'fa-store', 'retail', 'laundry, dryclean, wash', 1, 0, 111, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29'),
(112, 'vending_machines', 'Vending Machine Business', 'Module for vending machine business', 'fa-store', 'retail', 'vending, automated, retail', 1, 0, 112, NULL, NULL, NULL, '2026-07-20 14:36:29', '2026-07-20 14:36:29');

-- --------------------------------------------------------

--
-- Table structure for table `b_vendor_list`
--

CREATE TABLE `b_vendor_list` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `email` varchar(100) NOT NULL,
  `profile_image` varchar(255) DEFAULT NULL,
  `banner_image` varchar(255) DEFAULT NULL,
  `aadhaar_number` varchar(12) DEFAULT NULL,
  `aadhaar_image` varchar(255) DEFAULT NULL,
  `pan_number` varchar(10) DEFAULT NULL,
  `pan_image` varchar(255) DEFAULT NULL,
  `gst_number` varchar(15) DEFAULT NULL,
  `gst_certificate_image` varchar(255) DEFAULT NULL,
  `subscription_id` varchar(50) DEFAULT NULL,
  `subscription_type` enum('basic','premium','enterprise','trial') DEFAULT 'basic',
  `subscription_start_date` date DEFAULT NULL,
  `subscription_end_date` date DEFAULT NULL,
  `company_name` varchar(200) DEFAULT NULL,
  `company_address` text DEFAULT NULL,
  `company_city` varchar(50) DEFAULT NULL,
  `company_state` varchar(50) DEFAULT NULL,
  `company_pincode` varchar(10) DEFAULT NULL,
  `company_country` varchar(50) DEFAULT 'India',
  `business_type` enum('manufacturer','wholesaler','distributor','retailer','importer','exporter','other') DEFAULT NULL,
  `business_category` varchar(100) DEFAULT NULL,
  `bank_account_holder_name` varchar(100) DEFAULT NULL,
  `bank_name` varchar(100) DEFAULT NULL,
  `bank_account_number` varchar(20) DEFAULT NULL,
  `bank_ifsc_code` varchar(11) DEFAULT NULL,
  `bank_branch` varchar(100) DEFAULT NULL,
  `upi_id` varchar(50) DEFAULT NULL,
  `personal_message` text DEFAULT NULL,
  `business_preference` text DEFAULT NULL,
  `website_url` varchar(255) DEFAULT NULL,
  `social_links` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`social_links`)),
  `is_verified` tinyint(1) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `email_verified_at` datetime DEFAULT NULL,
  `mobile_verified_at` datetime DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) DEFAULT NULL,
  `registration_date` datetime DEFAULT current_timestamp(),
  `last_updated` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `cart_list`
--

CREATE TABLE `cart_list` (
  `id` int(30) NOT NULL,
  `client_id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `quantity` float NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `cart_list`
--

INSERT INTO `cart_list` (`id`, `client_id`, `product_id`, `quantity`) VALUES
(18, 1, 2, 1),
(19, 1, 3, 1);

-- --------------------------------------------------------

--
-- Table structure for table `category_list`
--

CREATE TABLE `category_list` (
  `id` int(30) NOT NULL,
  `vendor_id` int(30) NOT NULL,
  `name` text NOT NULL,
  `description` text NOT NULL,
  `image` varchar(255) DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `charts`
--

CREATE TABLE `charts` (
  `id` int(11) NOT NULL,
  `user_id` varchar(150) NOT NULL,
  `income` int(11) NOT NULL,
  `users` int(11) NOT NULL,
  `cha_id` int(11) NOT NULL,
  `date_created` varchar(150) NOT NULL,
  `data_status` int(11) NOT NULL DEFAULT 1,
  `last_run_date` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `child_category`
--

CREATE TABLE `child_category` (
  `id` int(11) NOT NULL,
  `primary_id` int(30) NOT NULL,
  `ch_name` text NOT NULL,
  `description` text NOT NULL,
  `status` tinyint(1) NOT NULL,
  `delete_flag` tinyint(1) NOT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime NOT NULL DEFAULT '0000-00-00 00:00:00' ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `client_list`
--

CREATE TABLE `client_list` (
  `id` int(30) NOT NULL,
  `code` varchar(100) NOT NULL,
  `firstname` text NOT NULL,
  `middlename` text DEFAULT NULL,
  `lastname` text NOT NULL,
  `gender` text NOT NULL,
  `contact` text NOT NULL,
  `address` text NOT NULL,
  `email` text NOT NULL,
  `password` text NOT NULL,
  `avatar` text DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `com_shp_dt`
--

CREATE TABLE `com_shp_dt` (
  `id` int(11) NOT NULL,
  `cheerman` varchar(150) NOT NULL DEFAULT 'Not Appointed',
  `manager` varchar(150) NOT NULL DEFAULT 'Not Appointed',
  `name` varchar(255) NOT NULL DEFAULT 'Sky Brand',
  `email` varchar(255) NOT NULL,
  `contact` varchar(30) NOT NULL,
  `sdn_branch` varchar(255) NOT NULL,
  `rtn_branch` varchar(255) NOT NULL,
  `state` varchar(150) NOT NULL,
  `zip` int(11) NOT NULL,
  `state_code` varchar(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `coupen`
--

CREATE TABLE `coupen` (
  `cid` int(11) NOT NULL,
  `user_id` varchar(25) NOT NULL,
  `rank` varchar(30) NOT NULL,
  `coupencd` varchar(9) NOT NULL,
  `percent_off` varchar(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `dash_data`
--

CREATE TABLE `dash_data` (
  `id` int(11) NOT NULL,
  `title` varchar(29) NOT NULL,
  `description` varchar(255) NOT NULL,
  `link` varchar(255) NOT NULL DEFAULT '#',
  `img` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `dis_product_list`
--

CREATE TABLE `dis_product_list` (
  `id` int(11) NOT NULL,
  `name` varchar(150) NOT NULL,
  `products` int(11) NOT NULL,
  `kit_pro` tinyint(4) NOT NULL DEFAULT 0,
  `description` varchar(255) NOT NULL,
  `reg_price` int(11) NOT NULL,
  `sale_price` int(11) NOT NULL,
  `tax` varchar(5) NOT NULL,
  `stock` int(11) NOT NULL,
  `image_path` varchar(255) NOT NULL,
  `f_1` varchar(100) NOT NULL,
  `f_2` varchar(100) NOT NULL,
  `f_3` varchar(100) NOT NULL,
  `status` tinyint(4) NOT NULL DEFAULT 1,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `e-pins_data`
--

CREATE TABLE `e-pins_data` (
  `id` int(11) NOT NULL,
  `pin_value` bigint(11) NOT NULL,
  `allcote_user` varchar(25) NOT NULL,
  `status` tinyint(1) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `e-pin_history`
--

CREATE TABLE `e-pin_history` (
  `id` int(11) NOT NULL,
  `p_id` varchar(25) NOT NULL,
  `pair_count` int(30) NOT NULL,
  `date` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `eb_vendor_list`
--

CREATE TABLE `eb_vendor_list` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `email` varchar(100) NOT NULL,
  `profile_image` varchar(255) DEFAULT NULL,
  `banner_image` varchar(255) DEFAULT NULL,
  `gstin` varchar(15) DEFAULT NULL,
  `gst_certificate_image` varchar(255) DEFAULT NULL,
  `pan_number` varchar(10) DEFAULT NULL,
  `pan_image` varchar(255) DEFAULT NULL,
  `aadhaar_number` varchar(12) DEFAULT NULL,
  `aadhaar_image` varchar(255) DEFAULT NULL,
  `subscription_id` varchar(50) DEFAULT NULL,
  `subscription_plan` enum('starter','growth','accelerator','enterprise') DEFAULT 'starter',
  `subscription_start_date` date DEFAULT NULL,
  `subscription_end_date` date DEFAULT NULL,
  `business_name` varchar(200) DEFAULT NULL,
  `business_type` enum('sole_proprietorship','partnership','llp','pvt_ltd','public_ltd','opc','other') DEFAULT NULL,
  `business_category` varchar(100) DEFAULT NULL,
  `business_subcategory` varchar(100) DEFAULT NULL,
  `business_description` text DEFAULT NULL,
  `business_preference` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL COMMENT 'Preferences as JSON object' CHECK (json_valid(`business_preference`)),
  `industry_sector` varchar(100) DEFAULT NULL,
  `years_in_business` int(3) DEFAULT NULL,
  `annual_turnover` decimal(15,2) DEFAULT NULL,
  `employee_count` int(5) DEFAULT NULL,
  `business_address` text DEFAULT NULL,
  `business_city` varchar(50) DEFAULT NULL,
  `business_state` varchar(50) DEFAULT NULL,
  `business_pincode` varchar(10) DEFAULT NULL,
  `business_country` varchar(50) DEFAULT 'India',
  `bank_account_holder_name` varchar(100) DEFAULT NULL,
  `bank_name` varchar(100) DEFAULT NULL,
  `bank_account_number` varchar(20) DEFAULT NULL,
  `bank_ifsc_code` varchar(11) DEFAULT NULL,
  `bank_branch` varchar(100) DEFAULT NULL,
  `current_account` tinyint(1) DEFAULT 0 COMMENT '1 for current account, 0 for savings',
  `upi_id` varchar(50) DEFAULT NULL,
  `website_url` varchar(255) DEFAULT NULL,
  `linkedin_url` varchar(255) DEFAULT NULL,
  `facebook_url` varchar(255) DEFAULT NULL,
  `instagram_url` varchar(255) DEFAULT NULL,
  `twitter_url` varchar(255) DEFAULT NULL,
  `youtube_url` varchar(255) DEFAULT NULL,
  `personal_message` text DEFAULT NULL,
  `business_achievements` text DEFAULT NULL,
  `certifications` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`certifications`)),
  `awards` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`awards`)),
  `is_verified` tinyint(1) DEFAULT 0,
  `verification_date` datetime DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `is_featured` tinyint(1) DEFAULT 0,
  `profile_completion_percentage` int(3) DEFAULT 0,
  `email_verified_at` datetime DEFAULT NULL,
  `mobile_verified_at` datetime DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) DEFAULT NULL,
  `registration_date` datetime DEFAULT current_timestamp(),
  `last_updated` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `eb_vendor_list`
--

INSERT INTO `eb_vendor_list` (`id`, `user_id`, `password`, `name`, `mobile`, `email`, `profile_image`, `banner_image`, `gstin`, `gst_certificate_image`, `pan_number`, `pan_image`, `aadhaar_number`, `aadhaar_image`, `subscription_id`, `subscription_plan`, `subscription_start_date`, `subscription_end_date`, `business_name`, `business_type`, `business_category`, `business_subcategory`, `business_description`, `business_preference`, `industry_sector`, `years_in_business`, `annual_turnover`, `employee_count`, `business_address`, `business_city`, `business_state`, `business_pincode`, `business_country`, `bank_account_holder_name`, `bank_name`, `bank_account_number`, `bank_ifsc_code`, `bank_branch`, `current_account`, `upi_id`, `website_url`, `linkedin_url`, `facebook_url`, `instagram_url`, `twitter_url`, `youtube_url`, `personal_message`, `business_achievements`, `certifications`, `awards`, `is_verified`, `verification_date`, `is_active`, `is_featured`, `profile_completion_percentage`, `email_verified_at`, `mobile_verified_at`, `last_login_at`, `last_login_ip`, `registration_date`, `last_updated`) VALUES
(200, 'EBUS200', '482c811da5d5b4bc6d497ffa98491e38', 'Neha Gupta', '9876543217', 'business@test.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'starter', NULL, NULL, 'Neha Digital Solutions', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'India', NULL, NULL, NULL, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 1, 0, 0, NULL, NULL, NULL, NULL, '2026-06-08 15:23:28', '2026-06-08 15:23:28');

-- --------------------------------------------------------

--
-- Table structure for table `epin_re`
--

CREATE TABLE `epin_re` (
  `id` int(11) NOT NULL,
  `user_id` varchar(25) NOT NULL,
  `order_id` int(30) DEFAULT NULL,
  `tracking_id` varchar(50) DEFAULT NULL,
  `payment_status` varchar(50) DEFAULT 'pending',
  `order_code` varchar(50) DEFAULT NULL,
  `purchase_type` varchar(20) DEFAULT 'myself',
  `recipient_name` varchar(100) DEFAULT NULL,
  `recipient_email` varchar(100) DEFAULT NULL,
  `recipient_phone` varchar(20) DEFAULT NULL,
  `products_json` text DEFAULT NULL,
  `is_linked` tinyint(1) NOT NULL DEFAULT 0,
  `email_sent` tinyint(1) NOT NULL DEFAULT 0,
  `email_sent_at` datetime DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(25) NOT NULL DEFAULT 'No Email Provided',
  `mob` int(11) NOT NULL,
  `GSTIN` varchar(15) NOT NULL DEFAULT '',
  `al_mob` int(11) NOT NULL DEFAULT 0,
  `address` varchar(255) NOT NULL,
  `amt` bigint(10) NOT NULL DEFAULT 0,
  `product_id` varchar(15) NOT NULL,
  `i_subtotal` int(11) NOT NULL,
  `discount` int(11) NOT NULL,
  `tax` int(11) NOT NULL,
  `grand_total` int(11) NOT NULL,
  `shipping` int(11) NOT NULL,
  `image` varchar(200) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `datetime` datetime NOT NULL DEFAULT current_timestamp(),
  `dynaPercentage` decimal(10,2) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `epin_registration`
--

CREATE TABLE `epin_registration` (
  `id` int(30) NOT NULL,
  `user_id` int(30) NOT NULL,
  `order_id` int(30) NOT NULL,
  `sponsor_id` int(30) DEFAULT NULL,
  `placement_id` int(30) DEFAULT NULL,
  `position` tinyint(1) DEFAULT NULL,
  `package_id` int(30) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'pending',
  `registered_at` datetime DEFAULT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `funding_options`
--

CREATE TABLE `funding_options` (
  `id` int(11) NOT NULL,
  `bank_name` varchar(100) NOT NULL,
  `plan_name` varchar(100) NOT NULL,
  `min_amount` decimal(15,2) DEFAULT NULL,
  `max_amount` decimal(15,2) DEFAULT NULL,
  `interest_rate` decimal(5,2) DEFAULT NULL,
  `tenure_months` int(11) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `f_distributor_list`
--

CREATE TABLE `f_distributor_list` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `franchisee_id` varchar(50) DEFAULT NULL COMMENT 'Unique franchise ID',
  `franchisee_code` varchar(20) DEFAULT NULL COMMENT 'Short code for franchise',
  `name` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `alternate_mobile` varchar(15) DEFAULT NULL,
  `email` varchar(100) NOT NULL,
  `profile_image` varchar(255) DEFAULT NULL,
  `banner_image` varchar(255) DEFAULT NULL,
  `franchise_name` varchar(200) NOT NULL,
  `franchise_type` enum('exclusive','non_exclusive','master_franchise','sub_franchise','retail_outlet','service_center') DEFAULT 'exclusive',
  `franchise_category` varchar(100) DEFAULT NULL,
  `franchise_territory` varchar(100) DEFAULT NULL,
  `gst_number` varchar(15) DEFAULT NULL,
  `gst_certificate` varchar(255) DEFAULT NULL,
  `pan_number` varchar(10) DEFAULT NULL,
  `pan_image` varchar(255) DEFAULT NULL,
  `aadhaar_number` varchar(12) DEFAULT NULL,
  `aadhaar_image` varchar(255) DEFAULT NULL,
  `franchise_agreement_number` varchar(50) DEFAULT NULL,
  `franchise_agreement_date` date DEFAULT NULL,
  `franchise_agreement_document` varchar(255) DEFAULT NULL,
  `agreement_valid_from` date DEFAULT NULL,
  `agreement_valid_until` date DEFAULT NULL,
  `initial_investment` decimal(15,2) DEFAULT NULL,
  `royalty_percentage` decimal(5,2) DEFAULT NULL,
  `minimum_monthly_target` decimal(15,2) DEFAULT NULL,
  `security_deposit` decimal(15,2) DEFAULT NULL,
  `territory_pincodes` text DEFAULT NULL COMMENT 'Comma-separated pincodes for territory',
  `territory_cities` text DEFAULT NULL,
  `territory_states` text DEFAULT NULL,
  `outlet_type` enum('mall','high_street','commercial_complex','standalone','other') DEFAULT NULL,
  `outlet_area_sqft` int(6) DEFAULT NULL,
  `outlet_ownership` enum('owned','rented','leased') DEFAULT NULL,
  `monthly_rent` decimal(10,2) DEFAULT NULL,
  `outlet_address` text NOT NULL,
  `outlet_landmark` varchar(255) DEFAULT NULL,
  `outlet_city` varchar(50) NOT NULL,
  `outlet_state` varchar(50) NOT NULL,
  `outlet_pincode` varchar(10) NOT NULL,
  `outlet_country` varchar(50) DEFAULT 'India',
  `outlet_latitude` decimal(10,8) DEFAULT NULL,
  `outlet_longitude` decimal(11,8) DEFAULT NULL,
  `outlet_contact_number` varchar(15) DEFAULT NULL,
  `outlet_email` varchar(100) DEFAULT NULL,
  `outlet_timings` varchar(100) DEFAULT NULL,
  `outlet_weekly_off` varchar(20) DEFAULT NULL,
  `staff_count` int(4) DEFAULT 0,
  `manager_name` varchar(100) DEFAULT NULL,
  `manager_contact` varchar(15) DEFAULT NULL,
  `bank_account_holder_name` varchar(100) DEFAULT NULL,
  `bank_name` varchar(100) DEFAULT NULL,
  `bank_account_number` varchar(20) DEFAULT NULL,
  `bank_ifsc_code` varchar(11) DEFAULT NULL,
  `bank_branch` varchar(100) DEFAULT NULL,
  `bank_account_type` enum('savings','current') DEFAULT 'current',
  `upi_id` varchar(50) DEFAULT NULL,
  `payment_terms` varchar(100) DEFAULT NULL,
  `credit_limit` decimal(15,2) DEFAULT NULL,
  `outstanding_balance` decimal(15,2) DEFAULT 0.00,
  `subscription_id` varchar(50) DEFAULT NULL,
  `subscription_plan` varchar(50) DEFAULT NULL,
  `subscription_start` date DEFAULT NULL,
  `subscription_end` date DEFAULT NULL,
  `business_license_number` varchar(50) DEFAULT NULL,
  `business_license_image` varchar(255) DEFAULT NULL,
  `shop_establishment_license` varchar(50) DEFAULT NULL,
  `shop_license_image` varchar(255) DEFAULT NULL,
  `fssai_license_number` varchar(50) DEFAULT NULL COMMENT 'For food-related franchises',
  `fssai_license_image` varchar(255) DEFAULT NULL,
  `trade_license_number` varchar(50) DEFAULT NULL,
  `fire_safety_certificate` varchar(255) DEFAULT NULL,
  `insurance_details` text DEFAULT NULL,
  `is_verified` tinyint(1) DEFAULT 0,
  `verification_date` datetime DEFAULT NULL,
  `verified_by` varchar(50) DEFAULT NULL,
  `is_operational` tinyint(1) DEFAULT 1,
  `is_active` tinyint(1) DEFAULT 1,
  `approval_status` enum('pending','approved','rejected','suspended') DEFAULT 'pending',
  `approval_date` datetime DEFAULT NULL,
  `rejection_reason` text DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) DEFAULT NULL,
  `registration_date` datetime DEFAULT current_timestamp(),
  `last_updated` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `highl_produ`
--

CREATE TABLE `highl_produ` (
  `id` int(30) NOT NULL,
  `vendor_id` int(30) DEFAULT NULL,
  `name` text NOT NULL,
  `description` text NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `price` double NOT NULL DEFAULT 0,
  `discount_percent` int(3) NOT NULL DEFAULT 20,
  `deal_ends_at` datetime DEFAULT NULL,
  `image_path` text DEFAULT NULL,
  `old_img` varchar(255) NOT NULL DEFAULT '0',
  `date_created` timestamp NOT NULL DEFAULT current_timestamp(),
  `date_updated` timestamp NULL DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `homepage_features`
--

CREATE TABLE `homepage_features` (
  `id` int(11) NOT NULL,
  `icon` varchar(255) NOT NULL DEFAULT 'images/char_1.png',
  `title` varchar(100) NOT NULL,
  `subtitle` varchar(100) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `status` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `images`
--

CREATE TABLE `images` (
  `id` int(11) NOT NULL,
  `product_id` varchar(255) NOT NULL,
  `image_url` text NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `income_his`
--

CREATE TABLE `income_his` (
  `id` int(11) NOT NULL,
  `user_id` varchar(25) NOT NULL,
  `amt` float NOT NULL,
  `history` varchar(100) NOT NULL,
  `min_his` varchar(255) NOT NULL,
  `cr_dr` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` varchar(255) NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `invoice_his`
--

CREATE TABLE `invoice_his` (
  `id` int(11) NOT NULL,
  `user_id` varchar(150) NOT NULL,
  `invoice_id` varchar(150) NOT NULL,
  `pdf` varchar(255) NOT NULL,
  `registration_date` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `log`
--

CREATE TABLE `log` (
  `id` int(11) NOT NULL,
  `vendor_id` varchar(255) NOT NULL,
  `product_id` varchar(255) NOT NULL,
  `epin` varchar(255) NOT NULL,
  `description` varchar(255) NOT NULL,
  `price` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `data` varchar(255) NOT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `marketplace_integrations`
--

CREATE TABLE `marketplace_integrations` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `code` varchar(20) NOT NULL,
  `icon` varchar(50) DEFAULT NULL,
  `api_endpoint` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `media_logs`
--

CREATE TABLE `media_logs` (
  `id` int(30) NOT NULL,
  `media_id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `user_id` int(30) DEFAULT NULL,
  `action` enum('view','download','share') NOT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `mlm_ranks`
--

CREATE TABLE `mlm_ranks` (
  `id` int(11) NOT NULL,
  `rank_name` varchar(50) NOT NULL,
  `rank_level` int(3) NOT NULL,
  `min_direct_referrals` int(5) DEFAULT 0,
  `min_team_count` int(10) DEFAULT 0,
  `min_earnings` decimal(15,2) DEFAULT 0.00,
  `commission_percentage` decimal(5,2) DEFAULT 0.00,
  `bonus_amount` decimal(10,2) DEFAULT 0.00,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `module_tags`
--

CREATE TABLE `module_tags` (
  `id` int(11) NOT NULL,
  `module_id` int(11) NOT NULL,
  `tag_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `m_vendor_list`
--

CREATE TABLE `m_vendor_list` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `email` varchar(100) DEFAULT NULL,
  `profile_image` varchar(255) DEFAULT NULL,
  `banner_image` varchar(255) DEFAULT NULL,
  `pan_number` varchar(10) DEFAULT NULL,
  `pan_image` varchar(255) DEFAULT NULL,
  `aadhaar_number` varchar(12) DEFAULT NULL,
  `aadhaar_image` varchar(255) DEFAULT NULL,
  `product_id` varchar(100) DEFAULT NULL COMMENT 'Can store multiple product IDs as comma-separated or JSON',
  `product_details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL COMMENT 'Detailed product information' CHECK (json_valid(`product_details`)),
  `left_id` varchar(50) DEFAULT NULL COMMENT 'Left leg user ID',
  `right_id` varchar(50) DEFAULT NULL COMMENT 'Right leg user ID',
  `sponsor_id` varchar(50) DEFAULT NULL COMMENT 'Sponsor/Referrer user ID',
  `parent_id` varchar(50) DEFAULT NULL COMMENT 'Parent node user ID',
  `position_id` enum('left','right','root') DEFAULT 'left' COMMENT 'Position in binary tree',
  `mlm_level` int(11) DEFAULT 0 COMMENT 'Current level in MLM tree',
  `total_left_count` int(11) DEFAULT 0 COMMENT 'Total users in left leg',
  `total_right_count` int(11) DEFAULT 0 COMMENT 'Total users in right leg',
  `total_team_count` int(11) DEFAULT 0 COMMENT 'Total downline count',
  `direct_referrals` int(11) DEFAULT 0 COMMENT 'Direct referral count',
  `total_earnings` decimal(15,2) DEFAULT 0.00,
  `available_balance` decimal(15,2) DEFAULT 0.00,
  `withdrawn_amount` decimal(15,2) DEFAULT 0.00,
  `rank_id` int(11) DEFAULT NULL COMMENT 'Current MLM rank',
  `rank_name` varchar(50) DEFAULT NULL,
  `achievement_date` date DEFAULT NULL,
  `bank_account_holder_name` varchar(100) DEFAULT NULL,
  `bank_name` varchar(100) DEFAULT NULL,
  `bank_account_number` varchar(20) DEFAULT NULL,
  `bank_ifsc_code` varchar(11) DEFAULT NULL,
  `bank_branch` varchar(100) DEFAULT NULL,
  `upi_id` varchar(50) DEFAULT NULL,
  `nominee_name` varchar(100) DEFAULT NULL,
  `nominee_relation` varchar(50) DEFAULT NULL,
  `address_line1` varchar(255) DEFAULT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `city` varchar(50) DEFAULT NULL,
  `state` varchar(50) DEFAULT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `country` varchar(50) DEFAULT 'India',
  `is_kyc_verified` tinyint(1) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `is_blocked` tinyint(1) DEFAULT 0,
  `block_reason` varchar(255) DEFAULT NULL,
  `last_login_at` datetime DEFAULT NULL,
  `last_login_ip` varchar(45) DEFAULT NULL,
  `registration_date` datetime DEFAULT current_timestamp(),
  `last_updated` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `newsletter_subscribers`
--

CREATE TABLE `newsletter_subscribers` (
  `id` int(11) NOT NULL,
  `email` varchar(150) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `subscribed_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `operations_advisors`
--

CREATE TABLE `operations_advisors` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `specialization` varchar(255) DEFAULT NULL,
  `max_clients` int(11) DEFAULT 50,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

CREATE TABLE `order_items` (
  `id` int(30) NOT NULL,
  `order_id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `product_name` varchar(255) NOT NULL,
  `product_price` varchar(150) NOT NULL,
  `subtotal` varchar(255) NOT NULL,
  `product_data` varchar(155) NOT NULL,
  `quantity` int(11) NOT NULL DEFAULT 1,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `date_created` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `order_list`
--

CREATE TABLE `order_list` (
  `id` int(30) NOT NULL,
  `code` varchar(100) NOT NULL,
  `client_id` int(30) DEFAULT NULL,
  `user_type` varchar(20) NOT NULL DEFAULT 'mlm',
  `order_type` varchar(20) NOT NULL DEFAULT 'epin',
  `source` varchar(50) NOT NULL DEFAULT 'mlm_system',
  `source_user_id` varchar(100) DEFAULT NULL,
  `vendor_id` int(30) DEFAULT NULL,
  `total_amount` double NOT NULL DEFAULT 0,
  `delivery_address` text NOT NULL,
  `recipient_name` varchar(255) DEFAULT NULL,
  `recipient_email` varchar(255) DEFAULT NULL,
  `recipient_phone` varchar(50) DEFAULT NULL,
  `order_items` text DEFAULT NULL,
  `payment_method` varchar(50) DEFAULT NULL,
  `payment_details` text DEFAULT NULL,
  `payment_id` int(30) DEFAULT NULL,
  `transaction_id` varchar(100) DEFAULT NULL,
  `order_data` text DEFAULT NULL,
  `payment_status` varchar(20) DEFAULT 'pending',
  `razorpay_order_id` varchar(100) DEFAULT NULL,
  `razorpay_payment_id` varchar(100) DEFAULT NULL,
  `razorpay_signature` varchar(255) DEFAULT NULL,
  `tracking_id` varchar(50) DEFAULT NULL,
  `is_self_order` tinyint(1) DEFAULT 1,
  `customer_name` varchar(100) DEFAULT NULL,
  `customer_email` varchar(100) DEFAULT NULL,
  `customer_mobile` varchar(20) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `order_status_log`
--

CREATE TABLE `order_status_log` (
  `id` int(30) NOT NULL,
  `order_id` int(30) NOT NULL,
  `status` varchar(50) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_by` int(30) DEFAULT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `order_tracking`
--

CREATE TABLE `order_tracking` (
  `id` int(30) NOT NULL,
  `order_id` int(30) NOT NULL,
  `tracking_id` varchar(50) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'pending',
  `location` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `pair_count`
--

CREATE TABLE `pair_count` (
  `id` int(11) NOT NULL,
  `user_id` varchar(25) NOT NULL,
  `date` date NOT NULL,
  `pair` int(11) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `password_resets`
--

CREATE TABLE `password_resets` (
  `id` int(11) NOT NULL,
  `email` varchar(100) NOT NULL,
  `token` varchar(255) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` int(30) NOT NULL,
  `order_id` int(30) NOT NULL,
  `user_id` int(30) NOT NULL,
  `gateway` varchar(50) NOT NULL DEFAULT 'razorpay',
  `gateway_order_id` varchar(100) DEFAULT NULL,
  `gateway_payment_id` varchar(100) DEFAULT NULL,
  `gateway_signature` varchar(255) DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `currency` varchar(10) NOT NULL DEFAULT 'INR',
  `payment_status` varchar(50) NOT NULL DEFAULT 'pending',
  `payment_data` text DEFAULT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `plan_list`
--

CREATE TABLE `plan_list` (
  `id` int(30) NOT NULL,
  `name` text NOT NULL,
  `price` int(11) NOT NULL DEFAULT 0,
  `vid_av` int(11) NOT NULL DEFAULT 0,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `max_tag` int(11) NOT NULL,
  `max_img` int(11) NOT NULL,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_attributes`
--

CREATE TABLE `product_attributes` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `attribute_name` varchar(100) NOT NULL,
  `attribute_value` text NOT NULL,
  `display_order` int(11) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_image`
--

CREATE TABLE `product_image` (
  `id` int(30) NOT NULL,
  `product_id` varchar(150) NOT NULL,
  `image_url` varchar(255) NOT NULL,
  `image_order` int(11) NOT NULL DEFAULT 1,
  `date_uploaded` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_list`
--

CREATE TABLE `product_list` (
  `id` int(30) NOT NULL,
  `vendor_id` int(30) DEFAULT NULL,
  `category_id` int(30) DEFAULT NULL,
  `sub_id` int(30) NOT NULL DEFAULT 0,
  `child_id` int(30) NOT NULL DEFAULT 0,
  `name` text NOT NULL,
  `headline` varchar(150) DEFAULT NULL,
  `sku` varchar(255) NOT NULL DEFAULT '0',
  `pack` int(11) NOT NULL DEFAULT 0,
  `pack_name` varchar(255) NOT NULL,
  `pack_info` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `tags` varchar(255) NOT NULL,
  `key_text` varchar(255) DEFAULT NULL,
  `reg_price` varchar(150) NOT NULL DEFAULT '0',
  `price` varchar(150) NOT NULL DEFAULT '0',
  `prfit` varchar(255) NOT NULL DEFAULT '0',
  `delivery_free` int(11) NOT NULL DEFAULT 0,
  `delivery_modes` varchar(50) DEFAULT NULL,
  `stock` varchar(255) NOT NULL DEFAULT '0',
  `warranty` varchar(150) NOT NULL DEFAULT '0',
  `old_img` varchar(255) NOT NULL DEFAULT '0',
  `image_path` varchar(255) NOT NULL,
  `has_video` tinyint(1) DEFAULT 0,
  `has_pdf` tinyint(1) DEFAULT 0,
  `video_count` int(11) DEFAULT 0,
  `pdf_count` int(11) DEFAULT 0,
  `chn_status` int(11) NOT NULL DEFAULT 0,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `is_featured` tinyint(1) NOT NULL DEFAULT 0,
  `is_spotlight` tinyint(1) NOT NULL DEFAULT 0,
  `is_trending` tinyint(1) NOT NULL DEFAULT 0,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `rating` varchar(255) NOT NULL DEFAULT '4',
  `total_views` int(11) NOT NULL DEFAULT 0,
  `today_views` int(11) NOT NULL DEFAULT 0,
  `week_views` int(11) NOT NULL DEFAULT 0,
  `month_views` int(11) NOT NULL DEFAULT 0,
  `options` text DEFAULT NULL,
  `has_variants` tinyint(1) NOT NULL DEFAULT 0,
  `variant_options` text DEFAULT NULL,
  `delivery_type` varchar(20) DEFAULT NULL,
  `tax` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_media`
--

CREATE TABLE `product_media` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `vendor_id` int(30) DEFAULT NULL,
  `media_type` enum('video','pdf','image','document') NOT NULL,
  `media_url` varchar(500) NOT NULL,
  `media_title` varchar(255) DEFAULT NULL,
  `media_description` text DEFAULT NULL,
  `thumbnail_url` varchar(500) DEFAULT NULL,
  `file_size` varchar(50) DEFAULT NULL,
  `duration` varchar(20) DEFAULT NULL,
  `is_primary` tinyint(1) DEFAULT 0,
  `display_order` int(11) DEFAULT 0,
  `download_count` int(11) DEFAULT 0,
  `view_count` int(11) DEFAULT 0,
  `uploaded_by` int(30) NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `status` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_pdfs`
--

CREATE TABLE `product_pdfs` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `vendor_id` int(30) NOT NULL,
  `pdf_url` varchar(500) NOT NULL,
  `pdf_title` varchar(255) DEFAULT NULL,
  `pdf_description` text DEFAULT NULL,
  `file_size` varchar(50) DEFAULT NULL,
  `download_count` int(11) DEFAULT 0,
  `uploaded_by` int(30) NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `status` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_reviews`
--

CREATE TABLE `product_reviews` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `user_id` int(30) DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) DEFAULT NULL,
  `rating` decimal(2,1) NOT NULL,
  `title` varchar(200) DEFAULT NULL,
  `review` text NOT NULL,
  `verified_purchase` tinyint(1) DEFAULT 0,
  `status` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_tags`
--

CREATE TABLE `product_tags` (
  `id` int(11) NOT NULL,
  `product_id` int(30) NOT NULL,
  `tag_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_variants`
--

CREATE TABLE `product_variants` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `sku` varchar(100) DEFAULT NULL,
  `price_adjust` decimal(10,2) NOT NULL DEFAULT 0.00,
  `stock` int(11) NOT NULL DEFAULT 0,
  `image` varchar(255) DEFAULT NULL,
  `attributes` text DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_videos`
--

CREATE TABLE `product_videos` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `vendor_id` int(30) NOT NULL,
  `video_url` varchar(500) NOT NULL,
  `video_title` varchar(255) DEFAULT NULL,
  `video_order` int(11) DEFAULT 0,
  `is_primary` tinyint(1) DEFAULT 0,
  `uploaded_by` int(30) NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `status` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `product_views`
--

CREATE TABLE `product_views` (
  `id` int(30) NOT NULL,
  `product_id` int(30) NOT NULL,
  `user_id` int(30) DEFAULT NULL,
  `session_id` varchar(255) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `view_date` date DEFAULT NULL,
  `view_datetime` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `registration_types`
--

CREATE TABLE `registration_types` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `code` varchar(20) NOT NULL,
  `description` text DEFAULT NULL,
  `is_mandatory` tinyint(1) DEFAULT 0,
  `threshold_amount` decimal(15,2) DEFAULT NULL COMMENT 'e.g., GST mandatory above 40L',
  `price` decimal(10,2) DEFAULT 0.00,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `services`
--

CREATE TABLE `services` (
  `id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `status` int(11) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `settings`
--

CREATE TABLE `settings` (
  `id` int(30) NOT NULL,
  `key` varchar(100) NOT NULL,
  `value` text DEFAULT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `shipping_cost`
--

CREATE TABLE `shipping_cost` (
  `id` int(11) NOT NULL,
  `shipping_cost` varchar(150) NOT NULL DEFAULT '80',
  `state` varchar(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `shop_type_list`
--

CREATE TABLE `shop_type_list` (
  `id` int(30) NOT NULL,
  `name` text NOT NULL,
  `b` varchar(150) NOT NULL,
  `description` varchar(255) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `add_user_link` varchar(255) NOT NULL DEFAULT 'Localhost:8080/mvogms/ecommerce/add user link'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `staff`
--

CREATE TABLE `staff` (
  `id` int(11) NOT NULL,
  `franchise_id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `role` enum('manager','supervisor','cashier','staff','intern') DEFAULT 'staff',
  `profile_image` varchar(255) DEFAULT NULL,
  `salary` decimal(10,2) DEFAULT NULL,
  `joining_date` date DEFAULT NULL,
  `shift_start` time DEFAULT NULL,
  `shift_end` time DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `subscription_plans`
--

CREATE TABLE `subscription_plans` (
  `id` int(11) NOT NULL,
  `plan_id` varchar(50) NOT NULL,
  `plan_name` varchar(100) NOT NULL,
  `plan_type` enum('b_vendor','eb_vendor','f_distributor') NOT NULL,
  `plan_duration_months` int(3) NOT NULL,
  `plan_price` decimal(10,2) NOT NULL,
  `plan_features` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`plan_features`)),
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sub_category`
--

CREATE TABLE `sub_category` (
  `id` int(30) NOT NULL,
  `primary_id` int(30) NOT NULL DEFAULT 0,
  `sc_name` text NOT NULL,
  `description` text NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `system_info`
--

CREATE TABLE `system_info` (
  `id` int(30) NOT NULL,
  `meta_field` text NOT NULL,
  `meta_value` text NOT NULL,
  `last updated` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `system_tags`
--

CREATE TABLE `system_tags` (
  `id` int(11) NOT NULL,
  `tag_name` varchar(50) NOT NULL,
  `tag_group` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `tags`
--

CREATE TABLE `tags` (
  `id` int(30) NOT NULL,
  `tag_name` varchar(255) NOT NULL DEFAULT 'No Tags Availale',
  `status` tinyint(4) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `unified_users`
--

CREATE TABLE `unified_users` (
  `id` int(11) NOT NULL,
  `user_id` varchar(50) NOT NULL,
  `user_type` enum('b_vendor','m_vendor','eb_vendor','f_distributor','admin') NOT NULL,
  `email` varchar(100) NOT NULL,
  `mobile` varchar(15) NOT NULL,
  `password` varchar(255) NOT NULL,
  `remember_token` varchar(100) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int(50) NOT NULL,
  `firstname` varchar(250) NOT NULL,
  `lastname` varchar(250) NOT NULL,
  `username` text NOT NULL,
  `email` varchar(255) NOT NULL,
  `user_type` varchar(150) NOT NULL,
  `password` text NOT NULL,
  `rank` int(11) NOT NULL DEFAULT 1,
  `avatar` text DEFAULT NULL,
  `last_login` datetime DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `type` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` varchar(150) NOT NULL,
  `date_added` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `users_count`
--

CREATE TABLE `users_count` (
  `id` int(11) NOT NULL,
  `allocate_user_id` int(11) NOT NULL,
  `cust_count` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_advisors`
--

CREATE TABLE `user_advisors` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `advisor_id` int(11) NOT NULL,
  `assigned_at` datetime DEFAULT current_timestamp(),
  `is_primary` tinyint(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_business_profiles`
--

CREATE TABLE `user_business_profiles` (
  `user_id` int(11) NOT NULL,
  `business_description` text DEFAULT NULL,
  `industry_sector` varchar(100) DEFAULT NULL,
  `annual_turnover` decimal(15,2) DEFAULT NULL,
  `employee_count` int(11) DEFAULT NULL,
  `gst_registered` tinyint(1) DEFAULT 0,
  `msme_registered` tinyint(1) DEFAULT 0,
  `website_url` varchar(255) DEFAULT NULL,
  `social_links` text DEFAULT NULL COMMENT 'JSON',
  `preferred_modules` text DEFAULT NULL COMMENT 'JSON array',
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_funding`
--

CREATE TABLE `user_funding` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `funding_option_id` int(11) NOT NULL,
  `amount` decimal(15,2) NOT NULL,
  `tenure` int(11) DEFAULT NULL,
  `status` enum('pending','approved','rejected','disbursed') DEFAULT 'pending',
  `applied_at` datetime DEFAULT current_timestamp(),
  `approved_at` datetime DEFAULT NULL,
  `disbursed_at` datetime DEFAULT NULL,
  `notes` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_marketplace`
--

CREATE TABLE `user_marketplace` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `marketplace_id` int(11) NOT NULL,
  `api_key` varchar(255) DEFAULT NULL,
  `store_url` varchar(255) DEFAULT NULL,
  `is_connected` tinyint(1) DEFAULT 0,
  `connected_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_modules`
--

CREATE TABLE `user_modules` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `module_id` int(11) NOT NULL,
  `plan_type` enum('free','medium','industrial') DEFAULT 'free',
  `is_active` tinyint(1) DEFAULT 1,
  `activated_at` datetime DEFAULT current_timestamp(),
  `expires_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_registrations`
--

CREATE TABLE `user_registrations` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `registration_type_id` int(11) NOT NULL,
  `registration_number` varchar(100) DEFAULT NULL,
  `document_path` varchar(255) DEFAULT NULL,
  `status` enum('pending','approved','rejected','completed') DEFAULT 'pending',
  `submitted_at` datetime DEFAULT current_timestamp(),
  `approved_at` datetime DEFAULT NULL,
  `notes` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_sessions`
--

CREATE TABLE `user_sessions` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `session_token` varchar(255) NOT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `user_websites`
--

CREATE TABLE `user_websites` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `template_id` int(11) NOT NULL,
  `domain` varchar(255) NOT NULL,
  `is_custom_domain` tinyint(1) DEFAULT 0,
  `subdomain` varchar(100) DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  `pages` text DEFAULT NULL COMMENT 'JSON pages',
  `settings` text DEFAULT NULL COMMENT 'JSON settings',
  `is_published` tinyint(1) DEFAULT 0,
  `published_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `vendor_list`
--

CREATE TABLE `vendor_list` (
  `id` int(30) NOT NULL,
  `user_id` int(10) NOT NULL,
  `code` varchar(100) NOT NULL,
  `shop_type_id` int(30) NOT NULL,
  `watermark` int(11) NOT NULL DEFAULT 0,
  `shop_name` text NOT NULL,
  `email` varchar(255) NOT NULL DEFAULT '0',
  `shop_owner` text NOT NULL,
  `b_type` varchar(150) NOT NULL DEFAULT '0',
  `product` int(11) NOT NULL,
  `plans` varchar(100) NOT NULL DEFAULT '1',
  `adhaar` varchar(16) NOT NULL DEFAULT '1548 1589 1523',
  `pan` varchar(11) NOT NULL,
  `contact` text NOT NULL,
  `dob_disid` varchar(11) NOT NULL DEFAULT '00-00-0000',
  `username` text NOT NULL,
  `password` text NOT NULL,
  `avatar` text DEFAULT NULL,
  `position` tinyint(1) NOT NULL DEFAULT 0,
  `sponsor_id` int(10) NOT NULL,
  `wallet` float NOT NULL,
  `withdrawl_inc` float NOT NULL,
  `spill_income` float NOT NULL,
  `left_count` int(10) NOT NULL,
  `right_count` int(10) NOT NULL,
  `left_count_temp` int(10) NOT NULL,
  `right_count_temp` int(10) NOT NULL,
  `placement_id` int(10) NOT NULL,
  `left_side` int(10) NOT NULL,
  `right_side` int(10) NOT NULL,
  `total_pairs` int(10) NOT NULL,
  `paid_pairs` int(10) NOT NULL,
  `unpaid_pairs` int(10) NOT NULL,
  `rank` varchar(50) NOT NULL DEFAULT 'Standard',
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `delete_flag` tinyint(1) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `direct` int(11) NOT NULL DEFAULT 0,
  `paid` int(11) NOT NULL DEFAULT 0,
  `social` int(11) NOT NULL DEFAULT 0,
  `refferal_offline` int(11) NOT NULL DEFAULT 0,
  `organic` int(11) NOT NULL DEFAULT 0,
  `signature_path` varchar(255) NOT NULL,
  `profile_visibility` varchar(20) NOT NULL DEFAULT 'everyone',
  `tag_permission` varchar(20) NOT NULL DEFAULT 'group_members',
  `show_email` tinyint(1) NOT NULL DEFAULT 1,
  `permit_follow` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `warranty`
--

CREATE TABLE `warranty` (
  `id` int(11) NOT NULL,
  `name` varchar(150) NOT NULL,
  `status` int(11) NOT NULL DEFAULT 1,
  `date_created` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `website_templates`
--

CREATE TABLE `website_templates` (
  `id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `preview_image` varchar(255) DEFAULT NULL,
  `category` varchar(50) DEFAULT NULL,
  `is_premium` tinyint(1) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `config` text DEFAULT NULL COMMENT 'JSON template config',
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `wishlist`
--

CREATE TABLE `wishlist` (
  `id` int(11) NOT NULL,
  `product_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `withdrawl_his`
--

CREATE TABLE `withdrawl_his` (
  `id` int(11) NOT NULL,
  `user_id` varchar(25) NOT NULL,
  `amt` int(11) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 0,
  `request_date` date NOT NULL,
  `approve_date` date NOT NULL,
  `left_count` varchar(255) NOT NULL,
  `right_count` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `wizard_session`
--

CREATE TABLE `wizard_session` (
  `id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `session_key` varchar(64) NOT NULL,
  `step` int(11) NOT NULL DEFAULT 1,
  `purchase_type` varchar(20) DEFAULT NULL,
  `selected_products` text DEFAULT NULL,
  `recipient_data` text DEFAULT NULL,
  `order_data` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `wo_type`
--

CREATE TABLE `wo_type` (
  `id` int(30) NOT NULL,
  `name` text NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `delete_flag` tinyint(11) NOT NULL DEFAULT 0,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `ad`
--
ALTER TABLE `ad`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `ad_campaigns`
--
ALTER TABLE `ad_campaigns`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `banners`
--
ALTER TABLE `banners`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_zone_status` (`zone`,`status`);

--
-- Indexes for table `business_modules`
--
ALTER TABLE `business_modules`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `module_key` (`module_key`),
  ADD KEY `category` (`category`),
  ADD KEY `parent_id` (`parent_id`);

--
-- Indexes for table `b_vendor_list`
--
ALTER TABLE `b_vendor_list`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_mobile` (`mobile`),
  ADD KEY `idx_subscription` (`subscription_id`),
  ADD KEY `idx_is_active` (`is_active`);

--
-- Indexes for table `cart_list`
--
ALTER TABLE `cart_list`
  ADD PRIMARY KEY (`id`),
  ADD KEY `client_id` (`client_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `category_list`
--
ALTER TABLE `category_list`
  ADD PRIMARY KEY (`id`),
  ADD KEY `vendor_id` (`vendor_id`);

--
-- Indexes for table `charts`
--
ALTER TABLE `charts`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `child_category`
--
ALTER TABLE `child_category`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `client_list`
--
ALTER TABLE `client_list`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `com_shp_dt`
--
ALTER TABLE `com_shp_dt`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `coupen`
--
ALTER TABLE `coupen`
  ADD PRIMARY KEY (`cid`);

--
-- Indexes for table `dash_data`
--
ALTER TABLE `dash_data`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `dis_product_list`
--
ALTER TABLE `dis_product_list`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `e-pins_data`
--
ALTER TABLE `e-pins_data`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `e-pin_history`
--
ALTER TABLE `e-pin_history`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `eb_vendor_list`
--
ALTER TABLE `eb_vendor_list`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_mobile` (`mobile`),
  ADD KEY `idx_gstin` (`gstin`),
  ADD KEY `idx_subscription` (`subscription_id`),
  ADD KEY `idx_is_active` (`is_active`),
  ADD KEY `idx_is_featured` (`is_featured`);

--
-- Indexes for table `epin_re`
--
ALTER TABLE `epin_re`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_order_id` (`order_id`),
  ADD KEY `idx_tracking_id` (`tracking_id`);

--
-- Indexes for table `epin_registration`
--
ALTER TABLE `epin_registration`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `order_id` (`order_id`);

--
-- Indexes for table `funding_options`
--
ALTER TABLE `funding_options`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `f_distributor_list`
--
ALTER TABLE `f_distributor_list`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD UNIQUE KEY `franchisee_id` (`franchisee_id`),
  ADD UNIQUE KEY `franchisee_code` (`franchisee_code`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_franchisee_id` (`franchisee_id`),
  ADD KEY `idx_franchisee_code` (`franchisee_code`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_mobile` (`mobile`),
  ADD KEY `idx_gst` (`gst_number`),
  ADD KEY `idx_is_active` (`is_active`),
  ADD KEY `idx_approval_status` (`approval_status`),
  ADD KEY `idx_outlet_city` (`outlet_city`),
  ADD KEY `idx_outlet_state` (`outlet_state`);

--
-- Indexes for table `highl_produ`
--
ALTER TABLE `highl_produ`
  ADD PRIMARY KEY (`id`),
  ADD KEY `highl_produ_ibfk_1` (`vendor_id`);

--
-- Indexes for table `homepage_features`
--
ALTER TABLE `homepage_features`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `images`
--
ALTER TABLE `images`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `income_his`
--
ALTER TABLE `income_his`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `invoice_his`
--
ALTER TABLE `invoice_his`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `log`
--
ALTER TABLE `log`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `marketplace_integrations`
--
ALTER TABLE `marketplace_integrations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`);

--
-- Indexes for table `media_logs`
--
ALTER TABLE `media_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `media_id` (`media_id`),
  ADD KEY `product_id` (`product_id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `mlm_ranks`
--
ALTER TABLE `mlm_ranks`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_rank_level` (`rank_level`);

--
-- Indexes for table `module_tags`
--
ALTER TABLE `module_tags`
  ADD PRIMARY KEY (`id`),
  ADD KEY `module_id` (`module_id`),
  ADD KEY `tag_id` (`tag_id`);

--
-- Indexes for table `m_vendor_list`
--
ALTER TABLE `m_vendor_list`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_sponsor_id` (`sponsor_id`),
  ADD KEY `idx_parent_id` (`parent_id`),
  ADD KEY `idx_left_id` (`left_id`),
  ADD KEY `idx_right_id` (`right_id`),
  ADD KEY `idx_position` (`position_id`),
  ADD KEY `idx_mobile` (`mobile`),
  ADD KEY `idx_is_active` (`is_active`),
  ADD KEY `idx_mlm_level` (`mlm_level`);

--
-- Indexes for table `newsletter_subscribers`
--
ALTER TABLE `newsletter_subscribers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_email` (`email`);

--
-- Indexes for table `operations_advisors`
--
ALTER TABLE `operations_advisors`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `order_list`
--
ALTER TABLE `order_list`
  ADD PRIMARY KEY (`id`),
  ADD KEY `client_id` (`client_id`),
  ADD KEY `vendor_id` (`vendor_id`),
  ADD KEY `idx_tracking_id` (`tracking_id`),
  ADD KEY `idx_user_type` (`user_type`),
  ADD KEY `idx_order_type` (`order_type`),
  ADD KEY `idx_source` (`source`);

--
-- Indexes for table `order_status_log`
--
ALTER TABLE `order_status_log`
  ADD PRIMARY KEY (`id`),
  ADD KEY `order_id` (`order_id`);

--
-- Indexes for table `order_tracking`
--
ALTER TABLE `order_tracking`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `tracking_id` (`tracking_id`);

--
-- Indexes for table `pair_count`
--
ALTER TABLE `pair_count`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `password_resets`
--
ALTER TABLE `password_resets`
  ADD PRIMARY KEY (`id`),
  ADD KEY `email` (`email`),
  ADD KEY `token` (`token`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `order_id` (`order_id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `gateway_order_id` (`gateway_order_id`),
  ADD KEY `gateway_payment_id` (`gateway_payment_id`);

--
-- Indexes for table `plan_list`
--
ALTER TABLE `plan_list`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `product_attributes`
--
ALTER TABLE `product_attributes`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `product_image`
--
ALTER TABLE `product_image`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `product_list`
--
ALTER TABLE `product_list`
  ADD PRIMARY KEY (`id`),
  ADD KEY `vendor_id` (`vendor_id`),
  ADD KEY `category_id` (`category_id`) USING BTREE,
  ADD KEY `idx_is_featured` (`is_featured`),
  ADD KEY `idx_is_spotlight` (`is_spotlight`),
  ADD KEY `idx_is_trending` (`is_trending`),
  ADD KEY `idx_rating` (`rating`);

--
-- Indexes for table `product_media`
--
ALTER TABLE `product_media`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`),
  ADD KEY `vendor_id` (`vendor_id`),
  ADD KEY `uploaded_by` (`uploaded_by`),
  ADD KEY `media_type` (`media_type`);

--
-- Indexes for table `product_pdfs`
--
ALTER TABLE `product_pdfs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`),
  ADD KEY `vendor_id` (`vendor_id`),
  ADD KEY `uploaded_by` (`uploaded_by`);

--
-- Indexes for table `product_reviews`
--
ALTER TABLE `product_reviews`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `product_tags`
--
ALTER TABLE `product_tags`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `product_variants`
--
ALTER TABLE `product_variants`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `product_videos`
--
ALTER TABLE `product_videos`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`),
  ADD KEY `vendor_id` (`vendor_id`),
  ADD KEY `uploaded_by` (`uploaded_by`);

--
-- Indexes for table `product_views`
--
ALTER TABLE `product_views`
  ADD PRIMARY KEY (`id`),
  ADD KEY `product_id` (`product_id`),
  ADD KEY `view_date` (`view_date`),
  ADD KEY `product_date` (`product_id`,`view_date`);

--
-- Indexes for table `registration_types`
--
ALTER TABLE `registration_types`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`);

--
-- Indexes for table `services`
--
ALTER TABLE `services`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `settings`
--
ALTER TABLE `settings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `key` (`key`);

--
-- Indexes for table `shipping_cost`
--
ALTER TABLE `shipping_cost`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `shop_type_list`
--
ALTER TABLE `shop_type_list`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `staff`
--
ALTER TABLE `staff`
  ADD PRIMARY KEY (`id`),
  ADD KEY `franchise_id` (`franchise_id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `email` (`email`);

--
-- Indexes for table `subscription_plans`
--
ALTER TABLE `subscription_plans`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `plan_id` (`plan_id`),
  ADD KEY `idx_plan_type` (`plan_type`),
  ADD KEY `idx_is_active` (`is_active`);

--
-- Indexes for table `sub_category`
--
ALTER TABLE `sub_category`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `system_info`
--
ALTER TABLE `system_info`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `system_tags`
--
ALTER TABLE `system_tags`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `tag_name` (`tag_name`),
  ADD KEY `tag_group` (`tag_group`);

--
-- Indexes for table `tags`
--
ALTER TABLE `tags`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `unified_users`
--
ALTER TABLE `unified_users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `idx_user_type` (`user_type`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_mobile` (`mobile`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `users_count`
--
ALTER TABLE `users_count`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `user_advisors`
--
ALTER TABLE `user_advisors`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `advisor_id` (`advisor_id`);

--
-- Indexes for table `user_business_profiles`
--
ALTER TABLE `user_business_profiles`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `user_funding`
--
ALTER TABLE `user_funding`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `funding_option_id` (`funding_option_id`);

--
-- Indexes for table `user_marketplace`
--
ALTER TABLE `user_marketplace`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `marketplace_id` (`marketplace_id`);

--
-- Indexes for table `user_modules`
--
ALTER TABLE `user_modules`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_module` (`user_id`,`module_id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `module_id` (`module_id`);

--
-- Indexes for table `user_registrations`
--
ALTER TABLE `user_registrations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `registration_type_id` (`registration_type_id`);

--
-- Indexes for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `session_token` (`session_token`);

--
-- Indexes for table `user_websites`
--
ALTER TABLE `user_websites`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `template_id` (`template_id`);

--
-- Indexes for table `vendor_list`
--
ALTER TABLE `vendor_list`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_code` (`code`),
  ADD UNIQUE KEY `user_id` (`id`),
  ADD UNIQUE KEY `unique_id` (`user_id`),
  ADD KEY `shop_type_id` (`shop_type_id`);

--
-- Indexes for table `warranty`
--
ALTER TABLE `warranty`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `website_templates`
--
ALTER TABLE `website_templates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `slug` (`slug`);

--
-- Indexes for table `wishlist`
--
ALTER TABLE `wishlist`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `withdrawl_his`
--
ALTER TABLE `withdrawl_his`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `wizard_session`
--
ALTER TABLE `wizard_session`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `session_key` (`session_key`);

--
-- Indexes for table `wo_type`
--
ALTER TABLE `wo_type`
  ADD PRIMARY KEY (`id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `ad`
--
ALTER TABLE `ad`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `ad_campaigns`
--
ALTER TABLE `ad_campaigns`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `banners`
--
ALTER TABLE `banners`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `business_modules`
--
ALTER TABLE `business_modules`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=113;

--
-- AUTO_INCREMENT for table `b_vendor_list`
--
ALTER TABLE `b_vendor_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `cart_list`
--
ALTER TABLE `cart_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=24;

--
-- AUTO_INCREMENT for table `category_list`
--
ALTER TABLE `category_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `charts`
--
ALTER TABLE `charts`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `child_category`
--
ALTER TABLE `child_category`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `client_list`
--
ALTER TABLE `client_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `com_shp_dt`
--
ALTER TABLE `com_shp_dt`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `coupen`
--
ALTER TABLE `coupen`
  MODIFY `cid` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `dash_data`
--
ALTER TABLE `dash_data`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `dis_product_list`
--
ALTER TABLE `dis_product_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `e-pins_data`
--
ALTER TABLE `e-pins_data`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `e-pin_history`
--
ALTER TABLE `e-pin_history`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `eb_vendor_list`
--
ALTER TABLE `eb_vendor_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=201;

--
-- AUTO_INCREMENT for table `epin_re`
--
ALTER TABLE `epin_re`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `epin_registration`
--
ALTER TABLE `epin_registration`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `funding_options`
--
ALTER TABLE `funding_options`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `f_distributor_list`
--
ALTER TABLE `f_distributor_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `homepage_features`
--
ALTER TABLE `homepage_features`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `images`
--
ALTER TABLE `images`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `income_his`
--
ALTER TABLE `income_his`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `invoice_his`
--
ALTER TABLE `invoice_his`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `log`
--
ALTER TABLE `log`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `marketplace_integrations`
--
ALTER TABLE `marketplace_integrations`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `media_logs`
--
ALTER TABLE `media_logs`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `mlm_ranks`
--
ALTER TABLE `mlm_ranks`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `module_tags`
--
ALTER TABLE `module_tags`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `m_vendor_list`
--
ALTER TABLE `m_vendor_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `newsletter_subscribers`
--
ALTER TABLE `newsletter_subscribers`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `operations_advisors`
--
ALTER TABLE `operations_advisors`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `order_list`
--
ALTER TABLE `order_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `order_status_log`
--
ALTER TABLE `order_status_log`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `pair_count`
--
ALTER TABLE `pair_count`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `password_resets`
--
ALTER TABLE `password_resets`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `plan_list`
--
ALTER TABLE `plan_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_attributes`
--
ALTER TABLE `product_attributes`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_image`
--
ALTER TABLE `product_image`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_list`
--
ALTER TABLE `product_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_media`
--
ALTER TABLE `product_media`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_pdfs`
--
ALTER TABLE `product_pdfs`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_reviews`
--
ALTER TABLE `product_reviews`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_tags`
--
ALTER TABLE `product_tags`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_variants`
--
ALTER TABLE `product_variants`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_videos`
--
ALTER TABLE `product_videos`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `product_views`
--
ALTER TABLE `product_views`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `registration_types`
--
ALTER TABLE `registration_types`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `services`
--
ALTER TABLE `services`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `settings`
--
ALTER TABLE `settings`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `shipping_cost`
--
ALTER TABLE `shipping_cost`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `shop_type_list`
--
ALTER TABLE `shop_type_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `staff`
--
ALTER TABLE `staff`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `subscription_plans`
--
ALTER TABLE `subscription_plans`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sub_category`
--
ALTER TABLE `sub_category`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `system_info`
--
ALTER TABLE `system_info`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `system_tags`
--
ALTER TABLE `system_tags`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `tags`
--
ALTER TABLE `tags`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `unified_users`
--
ALTER TABLE `unified_users`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int(50) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users_count`
--
ALTER TABLE `users_count`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_advisors`
--
ALTER TABLE `user_advisors`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_funding`
--
ALTER TABLE `user_funding`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_marketplace`
--
ALTER TABLE `user_marketplace`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_modules`
--
ALTER TABLE `user_modules`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_registrations`
--
ALTER TABLE `user_registrations`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_sessions`
--
ALTER TABLE `user_sessions`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `user_websites`
--
ALTER TABLE `user_websites`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `vendor_list`
--
ALTER TABLE `vendor_list`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `warranty`
--
ALTER TABLE `warranty`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `website_templates`
--
ALTER TABLE `website_templates`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `wishlist`
--
ALTER TABLE `wishlist`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `withdrawl_his`
--
ALTER TABLE `withdrawl_his`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `wizard_session`
--
ALTER TABLE `wizard_session`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `wo_type`
--
ALTER TABLE `wo_type`
  MODIFY `id` int(30) NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `cart_list`
--
ALTER TABLE `cart_list`
  ADD CONSTRAINT `cart_list_ibfk_1` FOREIGN KEY (`client_id`) REFERENCES `vendor_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `cart_list_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `highl_produ`
--
ALTER TABLE `highl_produ`
  ADD CONSTRAINT `highl_produ_ibfk_1` FOREIGN KEY (`vendor_id`) REFERENCES `vendor_list` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `media_logs`
--
ALTER TABLE `media_logs`
  ADD CONSTRAINT `media_logs_ibfk_1` FOREIGN KEY (`media_id`) REFERENCES `product_media` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `media_logs_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `media_logs_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `product_attributes`
--
ALTER TABLE `product_attributes`
  ADD CONSTRAINT `product_attributes_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_list`
--
ALTER TABLE `product_list`
  ADD CONSTRAINT `product_list_ibfk_1` FOREIGN KEY (`vendor_id`) REFERENCES `vendor_list` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `product_list_ibfk_2` FOREIGN KEY (`category_id`) REFERENCES `category_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_media`
--
ALTER TABLE `product_media`
  ADD CONSTRAINT `product_media_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_media_ibfk_2` FOREIGN KEY (`vendor_id`) REFERENCES `vendor_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_media_ibfk_3` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_pdfs`
--
ALTER TABLE `product_pdfs`
  ADD CONSTRAINT `product_pdfs_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_pdfs_ibfk_2` FOREIGN KEY (`vendor_id`) REFERENCES `vendor_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_pdfs_ibfk_3` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_reviews`
--
ALTER TABLE `product_reviews`
  ADD CONSTRAINT `product_reviews_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_variants`
--
ALTER TABLE `product_variants`
  ADD CONSTRAINT `product_variants_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_videos`
--
ALTER TABLE `product_videos`
  ADD CONSTRAINT `product_videos_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_videos_ibfk_2` FOREIGN KEY (`vendor_id`) REFERENCES `vendor_list` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `product_videos_ibfk_3` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_views`
--
ALTER TABLE `product_views`
  ADD CONSTRAINT `product_views_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `product_list` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `vendor_list`
--
ALTER TABLE `vendor_list`
  ADD CONSTRAINT `vendor_list_ibfk_1` FOREIGN KEY (`shop_type_id`) REFERENCES `shop_type_list` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
