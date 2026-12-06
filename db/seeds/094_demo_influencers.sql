-- DEMO creators (SEED_DEMO=1 only). owner_role 'demo' = no login; they only fill the public directory.
INSERT IGNORE INTO sky_influencers
 (id, owner_role, owner_id, slug, display_name, headline, bio, avatar_url, city, state, niches, languages, followers_total, followers_band, status, is_verified, is_promoted, promo_weight, rating_avg, rating_count, campaigns_done, consent_at, decided_at)
VALUES
 (9001,'demo',9000001,'ananya-styles','Ananya Iyer','Everyday Indian fashion, thrifted + handloom','I style sarees and sneakers in the same frame. Honest try-ons, real prices, zero filters.','/media/experts/smiling-woman-portrait.jpg','Chennai','Tamil Nadu','fashion,lifestyle','english,tamil',186000,'mid','approved',1,1,90,4.8,23,31,NOW(),NOW()),
 (9002,'demo',9000002,'rohan-tech-talks','Rohan Mehta','Gadgets explained in plain Hindi','Phones, laptops and smart-home buys under ₹30,000 — no jargon, no paid praise.','/media/experts/professional-man-portrait.jpg','Pune','Maharashtra','tech,education','hindi,english',412000,'macro','approved',1,1,80,4.7,41,58,NOW(),NOW()),
 (9003,'demo',9000003,'meenu-kitchen','Meenakshi Nair','Kerala home cooking, one pot at a time','Grandmother recipes, weeknight dinners and kitchen-tool reviews for small families.','/media/experts/woman-in-office.jpg','Kochi','Kerala','food,home,parenting','malayalam,english',74000,'mid','approved',1,0,0,4.9,17,22,NOW(),NOW()),
 (9004,'demo',9000004,'fitwithkabir','Kabir Singh','Gym-free fitness for busy founders','Fifteen-minute workouts, protein budgets and honest supplement reviews.','/media/experts/laughing-man.jpg','Chandigarh','Punjab','fitness,business','hindi,punjabi,english',129000,'mid','approved',0,1,60,4.5,12,15,NOW(),NOW()),
 (9005,'demo',9000005,'priya-glow-notes','Priya Sharma','Skincare for Indian weather and Indian skin','Ingredient breakdowns, patch tests and drugstore dupes. Dermatologist-reviewed scripts.','/media/experts/business-woman-portrait.jpg','Jaipur','Rajasthan','beauty,lifestyle','hindi,english',52000,'mid','approved',1,0,0,4.6,19,26,NOW(),NOW()),
 (9006,'demo',9000006,'travelwithtarun','Tarun Das','Offbeat Bengal and the North-East on a budget','Homestays, trains and street food. I shoot every trip on a phone and a ₹900 gimbal.','/media/experts/smiling-man-in-office.jpg','Kolkata','West Bengal','travel,food','bengali,english,hindi',238000,'mid','approved',0,0,0,4.4,9,13,NOW(),NOW()),
 (9007,'demo',9000007,'sneha-money-diaries','Sneha Kulkarni','Money basics for first-job salaries','SIPs, insurance and tax saving explained over chai. Not a SEBI-registered adviser — education only.','/media/experts/professional-woman.jpg','Bengaluru','Karnataka','finance,education','english,kannada,hindi',96000,'mid','approved',1,1,50,4.8,28,34,NOW(),NOW()),
 (9008,'demo',9000008,'ev-ravi','Ravi Teja','Electric two-wheelers, range tests and ownership cost','Long-term reviews of electric scooters and home chargers across Hyderabad traffic.','/media/experts/man-in-office.jpg','Hyderabad','Telangana','auto,tech','telugu,english,hindi',33000,'micro','approved',0,0,0,4.3,6,8,NOW(),NOW()),
 (9009,'demo',9000009,'kisan-with-lakshmi','Lakshmi Patil','Farm to table, in Marathi','Organic farming, millets and direct-from-farmer selling for small producers.','/media/people/persona-homemaker.jpg','Nashik','Maharashtra','agri,food,home','marathi,hindi',21000,'micro','approved',0,0,0,4.7,5,7,NOW(),NOW()),
 (9010,'demo',9000010,'decor-by-diya','Diya Kapoor','Small-flat decor and DIY','Renter-friendly makeovers, lighting and storage. Perfect for home-decor brands.','/media/people/persona-professional.jpg','Delhi','Delhi','home,lifestyle','english,hindi',61000,'mid','approved',1,0,0,4.6,14,18,NOW(),NOW());

INSERT IGNORE INTO sky_influencer_channels (influencer_id, platform, handle, url, followers) VALUES
 (9001,'instagram','@ananya.styles','https://instagram.com/ananya.styles',142000),(9001,'youtube','Ananya Styles','https://youtube.com/@ananyastyles',44000),
 (9002,'youtube','Rohan Tech Talks','https://youtube.com/@rohantechtalks',356000),(9002,'instagram','@rohantechtalks','https://instagram.com/rohantechtalks',56000),
 (9003,'instagram','@meenu.kitchen','https://instagram.com/meenu.kitchen',52000),(9003,'facebook','Meenu Kitchen','https://facebook.com/meenukitchen',22000),
 (9004,'instagram','@fitwithkabir','https://instagram.com/fitwithkabir',88000),(9004,'moj','@fitwithkabir','https://mojapp.in/@fitwithkabir',41000),
 (9005,'instagram','@priya.glownotes','https://instagram.com/priya.glownotes',39000),(9005,'youtube','Priya Glow Notes','https://youtube.com/@priyaglownotes',13000),
 (9006,'youtube','Travel With Tarun','https://youtube.com/@travelwithtarun',171000),(9006,'instagram','@travelwithtarun','https://instagram.com/travelwithtarun',67000),
 (9007,'instagram','@sneha.moneydiaries','https://instagram.com/sneha.moneydiaries',61000),(9007,'linkedin','Sneha Kulkarni','https://linkedin.com/in/snehakulkarni-money',35000),
 (9008,'youtube','EV Ravi','https://youtube.com/@evravi',24000),(9008,'x','@evravi','https://x.com/evravi',9000),
 (9009,'sharechat','@lakshmipatil','https://sharechat.com/profile/lakshmipatil',14000),(9009,'facebook','Kisan With Lakshmi','https://facebook.com/kisanwithlakshmi',7000),
 (9010,'instagram','@decor.by.diya','https://instagram.com/decor.by.diya',61000);

INSERT IGNORE INTO sky_influencer_rates (influencer_id, deliverable, price) VALUES
 (9001,'reel',12000),(9001,'story',4000),(9001,'post',6000),(9001,'video',18000),
 (9002,'video',35000),(9002,'short',15000),(9002,'reel',14000),(9002,'live',30000),
 (9003,'reel',6500),(9003,'story',2500),(9003,'video',9000),
 (9004,'reel',8000),(9004,'short',7500),(9004,'story',3000),
 (9005,'reel',5500),(9005,'post',3500),(9005,'video',8000),
 (9006,'video',22000),(9006,'reel',9000),(9006,'short',8000),
 (9007,'reel',7000),(9007,'post',4500),(9007,'live',12000),
 (9008,'video',6000),(9008,'short',2500),(9008,'post',1500),
 (9009,'reel',2500),(9009,'post',1200),(9009,'story',1000),
 (9010,'reel',5000),(9010,'story',2200),(9010,'post',3000);

INSERT IGNORE INTO sky_influencer_samples (influencer_id, kind, title, url) VALUES
 (9001,'link','Handloom saree try-on, 1.2M views','https://instagram.com/ananya.styles'),
 (9002,'link','Best phones under 20K — 2026','https://youtube.com/@rohantechtalks'),
 (9007,'link','SIP vs FD for your first salary','https://instagram.com/sneha.moneydiaries');
