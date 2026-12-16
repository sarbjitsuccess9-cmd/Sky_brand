-- FV seed 105 - future ventures, guided-console guides, automation intake questions. LIVE-SAFE: INSERT IGNORE / guarded inserts; re-runnable.
-- Copy is honest: every venture carries a Concept / Roadmap / Available label; plan prices are planning bands shown only after staff approval.

INSERT IGNORE INTO sky_lead_sources (source_key, label, sla_minutes, default_role_key, monthly_cost, sort_order) VALUES
('automation_brief','Automation brief',240,'sales',0,18),
('guided_call','Guided support call',240,'sales',0,19);

INSERT IGNORE INTO sky_enquiry_categories (cat_key, label, partner_types, pick_credits, sort_order) VALUES
('venture','Future venture / automation','assistant_manager,franchise_consultant,motivator',2,13);

INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES
('ventures_public','Future ventures pages','Shows /future and the venture pages. Turn off to hide them from visitors.',1,'global',1),
('ventures_requests','Venture detail & pricing requests','Lets visitors send Request details & pricing. Off = browse only.',1,'global',1),
('automate_intake','Automate my business intake','Shows /automate-my-business and its questionnaire.',1,'global',1),
('guide_console','Guided support console','Shows the guided scripts console to support staff at /admin/support/guide.',1,'admin',1);

INSERT IGNORE INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export)
SELECT r.id, p.module, p.v, p.e, p.d, p.x FROM sky_admin_roles r JOIN (
SELECT 'sales_leads' AS rk, 'ventures' AS module, 1 AS v, 1 AS e, 0 AS d, 1 AS x
 UNION ALL SELECT 'operations', 'ventures', 1, 1, 0, 1
) p ON p.rk = r.role_key;

INSERT IGNORE INTO sky_venture_categories (slug, name, blurb, motif, sort_order) VALUES
('autonomous-movement','Autonomous movement','Goods that move with fewer hands: drones, cold chains, micro-warehouses and electric fleets.','drone',1),
('automated-making','Automated making','Factories and workshops that run with the lights low and the machines busy.','factory',2),
('smart-food-farming','Smart food & farming','Growing and cooking with sensors, schedules and robots doing the repeat work.','farm',3),
('ai-run-services','AI-run services','Back offices and customer care where software does the first pass and people do the judgement.','ai',4),
('clean-energy','Clean energy as a service','Power on a subscription: panels on your roof, someone else carries the upkeep.','solar',5),
('smart-retail','Smart retail','Shops that stay open without a queue.','store',6);

-- Drone delivery
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('drone-delivery', (SELECT id FROM sky_venture_categories WHERE slug = 'autonomous-movement'), 'Drone delivery', 'The modern form of the delivery boy: short hops, small parcels, no traffic.', 'concept', 'Every city has the same picture: a rider, a bag, a traffic jam. For a clinic sending samples across a campus, a hill-town shop shipping across a valley or an industrial estate moving spares between sheds, the road is the slowest part of the trip. Drone delivery is the idea of moving light parcels through the air on fixed, approved routes - with people planning, loading and watching, and the aircraft doing the flying.', 'Roads are slow, riders are hard to keep, and a two-kilometre trip can take forty minutes. Small, urgent parcels - medicines, spares, documents, samples - pay the full price of congestion.', 'A hub-and-spoke network: a ground station that loads parcels, a small fleet flown on pre-approved routes, and a simple dashboard that shows every flight. Sky helps you scope routes, choose a certified operator or manufacturer, line up permissions and run a small first corridor before anything bigger.', 'last-mile-delivery-company', 'Last-mile & courier delivery', 'logistics', 'drone', '/media/hero/hero-city-night.jpg', '/media/video/warehouse.mp4', '/media/video/warehouse.jpg', 'Typically 4-9 months from route study to a first approved corridor (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Parcel class","band":"Light parcels; the weight limit is set by the aircraft you choose"},{"label":"Route type","band":"Short fixed corridors between known points, not open-ended delivery to any doorstep"},{"label":"Operating hours","band":"Daylight and fair weather first; night and rain depend on the aircraft and permissions"},{"label":"Crew","band":"A small team of trained remote pilots, a ground-station operator and a dispatcher"}]', '[{"title":"Time moves, not money first","body":"The gain is minutes saved per trip on the routes that suit it, so start by timing your slowest, most urgent runs today."},{"title":"Fewer idle riders","body":"A drone corridor takes over the repeatable short hops. Riders and vans stay for everything the aircraft cannot do."},{"title":"Cost per parcel falls with use","body":"Aircraft, batteries and crew are mostly fixed costs. The more parcels a corridor carries, the less each one costs. Quiet corridors do not pay back."},{"title":"Risk is real","body":"Weather days, battery cycles, insurance and permission renewals all belong in the model. We build them in rather than leave them out."}]', '[{"q":"Is drone delivery allowed in India?","a":"Civil drones are regulated by the DGCA under the Drone Rules in force. Beyond-visual-line-of-sight delivery needs specific permissions and often a trial corridor. Rules change - verify the current position locally before you commit."},{"q":"Can drones deliver to any home?","a":"Not yet as a mass service. The practical starting point is fixed corridors between known landing points such as a campus, a hospital, a warehouse yard or a village hub."},{"q":"What can be carried?","a":"Light, non-hazardous parcels. Medicines, spares and documents are the usual first candidates. Anything regulated needs its own rules checked."},{"q":"Is this available today?","a":"It is a concept on our roadmap: we can study your routes and prepare a plan, but we do not claim a live Sky drone network."}]', '["Drone operations are covered by the DGCA Drone Rules - check current registration, operator and remote-pilot requirements.","Beyond-visual-line-of-sight flights, flights near airports, cities or sensitive sites need specific permissions.","Parcel contents (medicines, food, batteries) can carry their own transport rules - verify locally.","Third-party and cargo insurance should be confirmed with an insurer before any flight."]', '[{"role":"Remote pilot","skills":"DGCA-recognised training, weather judgement"},{"role":"Ground-station operator","skills":"Loading, battery swap, checklists"},{"role":"Dispatcher","skills":"Order intake, route and slot planning"},{"role":"Maintenance technician","skills":"Airframe, motors, battery health"}]', 'drone delivery', 1, 1, 'Drone delivery - how it works', 'The modern form of the delivery boy: short hops, small parcels, no traffic. Workflow, equipment and stages explained - a concept idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 1 AS step_no, 'Study the routes' AS title, 'Map the trips that are slow today: distance, terrain, obstacles, landing points and who is at each end.' AS body, 'Sky specialist + you' AS role, 'Route survey sheet, maps' AS tool, 'assisted' AS automation, '1-2 weeks' AS duration
UNION ALL SELECT 2, 'Choose aircraft and operator', 'Compare certified aircraft or an existing licensed operator against payload, range, weather limits and support.', 'Sky specialist', 'Spec comparison', 'manual', '2-4 weeks'
UNION ALL SELECT 3, 'Get permissions in place', 'Registrations, operator paperwork and the permissions your corridor needs, with a professional if required.', 'Compliance partner', 'Application tracker', 'manual', '6-20 weeks'
UNION ALL SELECT 4, 'Build the ground station', 'A safe take-off and landing area, charging, parcel loading, and a tidy checklist wall.', 'Operations lead', 'Station layout, charging bank', 'assisted', '2-4 weeks'
UNION ALL SELECT 5, 'Fly the trial corridor', 'Test flights with dummy loads, then real parcels at agreed times, all logged.', 'Remote pilot', 'Flight planner, telemetry log', 'automated', '3-6 weeks'
UNION ALL SELECT 6, 'Connect orders to flights', 'Orders become flight slots automatically and the receiver gets a simple status link.', 'Dispatcher', 'Dispatch dashboard', 'automated', '2-3 weeks'
UNION ALL SELECT 7, 'Measure and decide', 'Compare time and cost per parcel against your old route. Extend, adjust or stop.', 'You + Sky', 'Weekly report', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, 'Multirotor or hybrid delivery aircraft' AS name, 'Certified model matched to payload and range' AS detail, '1-3 to start' AS qty
UNION ALL SELECT 2, 'equipment', 'Spare batteries and charging bank', 'Rotation so one aircraft always flies', '3-4 sets per aircraft'
UNION ALL SELECT 3, 'equipment', 'Parcel box and release mechanism', 'Sealed, tamper-visible', 'per aircraft'
UNION ALL SELECT 4, 'space', 'Take-off and landing pad', 'Marked, fenced, level', '1 per end'
UNION ALL SELECT 5, 'equipment', 'Ground-control laptop and radio link', 'Flight planning and live telemetry', '1 per station'
UNION ALL SELECT 6, 'software', 'Dispatch and flight-log software', 'Orders to slots, audit trail', '1'
UNION ALL SELECT 7, 'utility', 'Power and surge protection', 'For charging and the station', '1 station'
UNION ALL SELECT 8, 'equipment', 'Weather sensors', 'Wind, rain and visibility check before flights', '1 per station'
UNION ALL SELECT 9, 'people', 'Trained remote pilots', 'Recognised training and currency', '2+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 1 AS sort_order, 'Corridor study' AS name, 'Founders and clinics testing one route' AS best_for, 'Route survey, aircraft shortlist, permission roadmap.' AS summary, 'Route and weather study
Aircraft and operator shortlist
Permission checklist and timeline
Cost and payback model with your numbers' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Pilot corridor', 'One approved corridor, one station', 'Ground station, trained crew plan and a monitored trial.', 'Everything in Corridor study
Ground station design and setup support
Crew training plan
Dispatch software setup
8-week trial review', 800000, 1800000
UNION ALL SELECT 3, 'Network', 'Several stations sharing crew and software', 'Multiple corridors on one dashboard.', 'Everything in Pilot corridor
Second and third station
Shared dispatch and maintenance rota
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-logistics.jpg' AS src, NULL AS poster, 'Short hops, planned corridors' AS caption
UNION ALL SELECT 2, 'video', '/media/video/city.mp4', '/media/video/city.jpg', 'Placeholder clip: city at night. Replace with real flight footage'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'drone-delivery'));

-- Dark factory (lights-out manufacturing)
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('dark-factory', (SELECT id FROM sky_venture_categories WHERE slug = 'automated-making'), 'Dark factory (lights-out manufacturing)', 'A small automated cell that keeps making while the shift is at home.', 'roadmap', 'A dark factory is a production line where machines do the repeat work - loading, cutting, moulding, inspecting, packing - and people plan, maintain and check. Nobody needs the lights on for the machines, hence the name. Large plants run this way already. The idea for a small business is a single automated cell: one product family, one clear process, a few robots, and steady orders to feed it.', 'Small manufacturers lose money to idle shifts, repeat mistakes, rework and staff who are hard to keep for night work. Orders wait because the line only runs when people are there.', 'We help you pick a product that automates well, design one cell around it, choose machines and software, and set the checks so quality does not depend on who is on shift. Start with one cell. Grow only when the first one proves itself.', 'contract-manufacturer', 'Contract and job-shop manufacturing', 'manufacturing', 'factory', '/media/business/biz-manufacturing.jpg', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Typically 5-12 months from product choice to a first running cell (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Product fit","band":"Repeatable products with stable designs - not one-off custom jobs"},{"label":"Cell size","band":"One cell, one product family, to begin with"},{"label":"Shifts","band":"Extended unattended running is possible once the process is stable and monitored"},{"label":"People","band":"Fewer operators, more technicians and planners"}]', '[{"title":"Run hours, not head count","body":"The gain comes from machines running more hours at the same quality. It only pays if you have orders to fill those hours."},{"title":"Quality that repeats","body":"Automated inspection catches drift early, so scrap and returns fall - on a stable design."},{"title":"Cost of change","body":"Automation is rigid. A product that changes every month is a poor fit; we say so early."},{"title":"Payback needs honest volume","body":"We build the model from your real order book, not a hoped-for one."}]', '[{"q":"Does dark factory mean no people?","a":"No. People plan, set up, maintain, inspect samples and handle problems. The machines handle the repeat work."},{"q":"Is this only for big companies?","a":"Not necessarily, but it suits steady volume. A single cell can make sense for a small plant with a repeatable product."},{"q":"Is this a ready product today?","a":"It is on our roadmap. We can scope and plan a cell with you; we do not claim a finished Sky-run factory."},{"q":"What if my product changes often?","a":"Then start with partial automation - one station, not the whole line."}]', '["Factory licence, labour and safety rules vary by state and scale - verify locally.","Machine safety (guarding, emergency stops) and fire norms apply to automated equipment.","Pollution-board consent may be needed depending on the process.","Electrical load and earthing must be checked by a licensed electrician."]', '[{"role":"Process engineer","skills":"Cell design, cycle times, quality plan"},{"role":"Automation technician","skills":"PLCs, robots, sensors"},{"role":"Maintenance lead","skills":"Preventive upkeep, spares"},{"role":"Production planner","skills":"Orders to machine schedule"}]', 'dark factory', 1, 2, 'Dark factory (lights-out manufacturing) - how it works', 'A small automated cell that keeps making while the shift is at home. Workflow, equipment and stages explained - a roadmap idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'), t.* FROM (
SELECT 1 AS step_no, 'Choose the product' AS title, 'Pick one product family with stable design and steady demand. Check what is done by hand today.' AS body, 'Sky specialist + you' AS role, 'Product scoring sheet' AS tool, 'manual' AS automation, '1-2 weeks' AS duration
UNION ALL SELECT 2, 'Map the process', 'Draw every step from raw material to packed box with times and rejects.', 'Process engineer', 'Process map', 'assisted', '2-3 weeks'
UNION ALL SELECT 3, 'Design the cell', 'Decide which steps are automated, which stay manual, and how parts flow between them.', 'Process engineer', 'Layout drawing, simulation', 'assisted', '3-6 weeks'
UNION ALL SELECT 4, 'Select machines', 'Compare machine and robot suppliers on cycle time, support, spares and price.', 'Sky specialist', 'Supplier comparison', 'manual', '3-6 weeks'
UNION ALL SELECT 5, 'Install and wire', 'Power, air, safety guarding, conveyors and sensors installed and tested.', 'Automation technician', 'Commissioning checklist', 'assisted', '4-8 weeks'
UNION ALL SELECT 6, 'Trial runs and quality gates', 'Run small batches, tune settings, set automatic inspection limits.', 'Process engineer', 'Vision/gauge inspection, data log', 'automated', '3-6 weeks'
UNION ALL SELECT 7, 'Run, monitor, improve', 'Dashboards show output, stoppages and rejects. Maintenance follows a calendar.', 'Maintenance lead', 'Machine monitoring dashboard', 'autonomous', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'), t.* FROM (
SELECT 1 AS sort_order, 'space' AS kind, 'Clean, level production bay' AS name, 'Floor load and ceiling height checked' AS detail, '1 cell' AS qty
UNION ALL SELECT 2, 'equipment', 'Production machines', 'As per product: moulding, CNC, assembly, etc.', 'As designed'
UNION ALL SELECT 3, 'equipment', 'Robot arm or pick-and-place unit', 'For loading, unloading, packing', '1-2'
UNION ALL SELECT 4, 'equipment', 'Conveyors and part feeders', 'Move parts between steps', 'As designed'
UNION ALL SELECT 5, 'equipment', 'Inspection camera or gauges', 'Automatic pass/fail', '1-2 stations'
UNION ALL SELECT 6, 'software', 'Machine monitoring and quality log', 'Output, stoppages, rejects', '1'
UNION ALL SELECT 7, 'equipment', 'Safety guarding and emergency stops', 'Mandatory around moving machines', 'Full cell'
UNION ALL SELECT 8, 'utility', 'Stable power, backup and compressed air', 'Surge-protected supply', '1 cell'
UNION ALL SELECT 9, 'people', 'Technician and planner', 'Trained on the cell', '2-4'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'), t.* FROM (
SELECT 1 AS sort_order, 'Feasibility' AS name, 'Owners who want an honest yes or no' AS best_for, 'Product scoring, process map and cell sketch.' AS summary, 'Product and process review
Cell concept and rough layout
Machine shortlist
Payback model on your order book' AS includes, 500000 AS price_min, 900000 AS price_max
UNION ALL SELECT 2, 'One automated cell', 'A single product family', 'Design, supplier selection and commissioning support.', 'Everything in Feasibility
Detailed cell design
Supplier selection and negotiation support
Commissioning and trial support
Operator and technician training plan', 900000, 2000000
UNION ALL SELECT 3, 'Cell plus expansion', 'A second cell or a connected line', 'Scale-up on a proven first cell.', 'Everything in One automated cell
Second cell design
Plant-wide monitoring
Quarterly improvement review', 2000000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/hero/hero-warehouse.jpg' AS src, NULL AS poster, 'Process first, then machines' AS caption
UNION ALL SELECT 2, 'video', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Placeholder clip: workspace. Replace with real cell footage'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'dark-factory'));

-- Cold-chain automation
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('cold-chain-automation', (SELECT id FROM sky_venture_categories WHERE slug = 'autonomous-movement'), 'Cold-chain automation', 'Keep food, medicines and flowers at the right temperature - and prove it.', 'available', 'A cold store that depends on someone remembering to check the thermometer is one bad night away from losing a week of stock. Cold-chain automation adds sensors, alerts, logs and smarter equipment so that temperature is watched all day, every day, and the record is there when a customer or inspector asks.', 'Spoilage, manual temperature logs, door-open losses, power cuts, and no proof of safe handling when a buyer complains.', 'Sensors in every chamber and vehicle, alarms to phones, automatic logs, tidy door and loading practice, and where it pays, better compressors, controllers and backup power. Many of these can be added to an existing cold room without a rebuild.', 'cold-chain-logistics', 'Cold storage and temperature-controlled transport', 'logistics', 'cold', '/media/hero/hero-warehouse.jpg', '/media/video/warehouse.mp4', '/media/video/warehouse.jpg', 'Typically 3-10 weeks for monitoring and controls; longer for new chambers (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Monitoring","band":"Continuous temperature and humidity logging with phone alerts"},{"label":"Control","band":"Automatic setpoints, defrost schedules and door alerts"},{"label":"Records","band":"Time-stamped logs for buyers and audits"},{"label":"Backup","band":"Generator or battery cover sized to your load"}]', '[{"title":"Spoilage avoided","body":"Count what you lose today to warm spells and rejected loads. That is the first saving to test."},{"title":"Energy managed","body":"Smarter defrost and door discipline can trim power use; the saving depends on your equipment and habits."},{"title":"Trust from buyers","body":"A clean temperature record can open doors with buyers who require one."},{"title":"Upkeep","body":"Sensors need calibration and compressors need service. We include that in the model."}]', '[{"q":"Can this be added to an existing cold room?","a":"Often yes. Sensors, alarms and controllers can usually be retrofitted. We check your equipment first."},{"q":"Does it need internet?","a":"Alerts do. Sensors can keep logging locally and upload when the connection returns."},{"q":"What about power cuts?","a":"We size backup for the compressors and controls that matter most, not necessarily the whole building."},{"q":"Is this available now?","a":"Yes, as scoping and set-up with suppliers and technicians. Equipment and installation are by approved partners."}]', '["Food storage needs FSSAI registration or licence as applicable - verify locally.","Pharmaceutical storage has its own temperature and record rules.","Refrigerant handling and disposal rules apply to servicing.","Electrical and fire safety checks are needed for new equipment."]', '[{"role":"Refrigeration technician","skills":"Compressors, evaporators, refrigerants"},{"role":"IoT installer","skills":"Sensor placement, gateways"},{"role":"Cold-store supervisor","skills":"Daily checks, alarms, loading practice"}]', 'cold chain automation', 1, 3, 'Cold-chain automation - how it works', 'Keep food, medicines and flowers at the right temperature - and prove it. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'), t.* FROM (
SELECT 1 AS step_no, 'Audit what you have' AS title, 'Map chambers, vehicles, door traffic and how temperature is checked now.' AS body, 'Sky specialist' AS role, 'Audit sheet' AS tool, 'manual' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Place sensors', 'Install temperature and humidity sensors at the warm spots, not just near the unit.', 'IoT installer', 'Wireless sensors, gateway', 'assisted', '1-2 weeks'
UNION ALL SELECT 3, 'Set alerts', 'Alarm limits, who gets called, and what they do first.', 'Cold-store supervisor', 'Alert rules', 'automated', '2-3 days'
UNION ALL SELECT 4, 'Fix the leaks', 'Door seals, curtains, loading bay habits and defrost schedules.', 'Refrigeration technician', 'Checklist', 'manual', '1-3 weeks'
UNION ALL SELECT 5, 'Add backup power', 'Size and install cover for the critical load.', 'Electrician', 'Generator or battery bank', 'assisted', '2-4 weeks'
UNION ALL SELECT 6, 'Start the logs', 'Automatic daily and monthly records ready for buyers and audits.', 'Cold-store supervisor', 'Compliance log', 'automated', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, 'Wireless temperature and humidity sensors' AS name, 'Per chamber and per vehicle' AS detail, 'As mapped' AS qty
UNION ALL SELECT 2, 'equipment', 'Data gateway', 'Collects readings and sends alerts', '1 per site'
UNION ALL SELECT 3, 'software', 'Monitoring dashboard and alert app', 'Phones, e-mail and SMS', '1'
UNION ALL SELECT 4, 'equipment', 'Door contacts and strip curtains', 'Cut warm-air loss', 'Each door'
UNION ALL SELECT 5, 'equipment', 'Smart controller or thermostat upgrade', 'Where equipment allows', 'As needed'
UNION ALL SELECT 6, 'utility', 'Backup power', 'Generator or battery sized to critical load', '1'
UNION ALL SELECT 7, 'equipment', 'Calibrated reference thermometer', 'For yearly sensor checks', '1'
UNION ALL SELECT 8, 'people', 'Trained supervisor and technician', 'Daily checks and servicing', '2'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'), t.* FROM (
SELECT 1 AS sort_order, 'Audit and alerts' AS name, 'A single cold room or van' AS best_for, 'Sensors, alerts and a written action list.' AS summary, 'Equipment and handling audit
Sensors and gateway set-up
Alert rules and phone app
Spoilage-loss estimate' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Controls and backup', 'A small cold store', 'Retrofits, door discipline and backup power.', 'Everything in Audit and alerts
Controller and door upgrades
Backup power design
Compliance log set-up', 800000, 1800000
UNION ALL SELECT 3, 'Multi-site network', 'Several stores and vehicles', 'One dashboard across sites.', 'Everything in Controls and backup
Vehicle tracking and sensors
Central dashboard
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-logistics.jpg' AS src, NULL AS poster, 'Watch the temperature, not the clock' AS caption
UNION ALL SELECT 2, 'video', '/media/video/warehouse.mp4', '/media/video/warehouse.jpg', 'Placeholder clip: warehouse. Replace with real cold-store footage'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'cold-chain-automation'));

-- Micro-fulfilment centre
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('micro-fulfilment', (SELECT id FROM sky_venture_categories WHERE slug = 'autonomous-movement'), 'Micro-fulfilment centre', 'A small, smart warehouse close to your customers.', 'available', 'Big warehouses sit far from the people who buy. A micro-fulfilment centre is a compact stock room inside the city - a few hundred square metres - set up so that orders are picked in minutes, with scanning, smart shelf locations and, if it pays, robots or conveyors for the busiest items.', 'Slow picking, wrong items shipped, stock that does not match the books and delivery promises you cannot keep.', 'Warehouse software with barcode scanning, a layout built around your fastest-moving items, and automation added step by step: put-wall, conveyors, pick carts, then robots only if your volume justifies it.', 'warehousing-and-fulfilment', 'Warehousing and order fulfilment', 'logistics', 'shelves', '/media/banners/banner-b2b-warehouse.jpg', '/media/video/warehouse.mp4', '/media/video/warehouse.jpg', 'Typically 6-14 weeks to a working centre (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Order types","band":"Single-item and multi-item e-commerce orders"},{"label":"Accuracy","band":"Scan-to-pick checks at every step"},{"label":"Speed","band":"Depends on layout, item mix and automation level"},{"label":"Systems","band":"Connects to your storefront and Sky Brand orders"}]', '[{"title":"Fewer wrong shipments","body":"Scanning catches errors before they leave the door, so refunds and re-shipping fall."},{"title":"Faster promises","body":"Closer stock and faster picking let you promise quicker delivery on the items that matter."},{"title":"Space used better","body":"A layout built on sales data shrinks the walking."},{"title":"Robots only when they pay","body":"Below a certain volume manual-plus-software wins. We tell you where the line is."}]', '[{"q":"How big does it need to be?","a":"A few hundred square metres can work for the right product mix."},{"q":"Do I need robots?","a":"Usually not at the start. Good software and layout deliver most of the early gain."},{"q":"Can it link to my Sky storefront?","a":"Yes. Sky Brand''s supply and warehousing tools are the natural starting point."},{"q":"Is it available?","a":"Yes, as design and set-up support with approved partners."}]', '["Storage of food, medicines or hazardous goods needs the relevant licences.","Fire safety and racking load checks apply to every warehouse.","GST rules for stock movement between states - confirm with your CA."]', '[{"role":"Warehouse manager","skills":"Layout, rota, accuracy"},{"role":"Inventory controller","skills":"Cycle counts"},{"role":"Pickers and packers","skills":"Scan-led work"}]', 'micro fulfilment', 1, 4, 'Micro-fulfilment centre - how it works', 'A small, smart warehouse close to your customers. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'), t.* FROM (
SELECT 1 AS step_no, 'Study your orders' AS title, 'Look at order lines, item sizes and the busiest 20 percent of items.' AS body, 'Sky specialist' AS role, 'Order analysis' AS tool, 'assisted' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Design the layout', 'Fast movers near the pack bench; zones, aisles and put-wall.', 'Warehouse manager', 'Layout plan', 'assisted', '1-2 weeks'
UNION ALL SELECT 3, 'Set up warehouse software', 'Locations, barcodes, receiving and picking rules.', 'Sky specialist', 'WMS / Sky supply tools', 'automated', '1-3 weeks'
UNION ALL SELECT 4, 'Fit racks and benches', 'Racking, labels, scanners and packing stations.', 'Warehouse manager', 'Racks, scanners', 'manual', '2-4 weeks'
UNION ALL SELECT 5, 'Train and pilot', 'Run real orders on a small share of volume.', 'Warehouse manager', 'Daily accuracy report', 'assisted', '2-3 weeks'
UNION ALL SELECT 6, 'Add automation where it pays', 'Conveyor, put-wall or robots on the busiest flow only.', 'Sky specialist', 'ROI check', 'automated', 'optional'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'), t.* FROM (
SELECT 1 AS sort_order, 'space' AS kind, 'Compact stock room or ground-floor unit' AS name, 'Close to customers, loading access' AS detail, '200-800 sq m' AS qty
UNION ALL SELECT 2, 'equipment', 'Racking and bins', 'Sized to item mix', 'As designed'
UNION ALL SELECT 3, 'equipment', 'Handheld barcode scanners', 'Scan every pick', 'per picker'
UNION ALL SELECT 4, 'equipment', 'Label and receipt printers', 'Locations and shipping labels', '2+'
UNION ALL SELECT 5, 'equipment', 'Packing benches and scales', 'Weight check before dispatch', 'per packer'
UNION ALL SELECT 6, 'software', 'Warehouse and order software', 'Stock, locations, picking', '1'
UNION ALL SELECT 7, 'equipment', 'Conveyor or put-wall', 'Where volume justifies it', 'optional'
UNION ALL SELECT 8, 'equipment', 'Fire safety and CCTV', 'Mandatory safety, loss control', 'Site wide'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'), t.* FROM (
SELECT 1 AS sort_order, 'Layout and software' AS name, 'Sellers outgrowing the spare room' AS best_for, 'Study, layout and scanning set-up.' AS summary, 'Order and item analysis
Layout plan
Warehouse software setup
Staff training' AS includes, 500000 AS price_min, 900000 AS price_max
UNION ALL SELECT 2, 'Full micro-centre', 'A working small warehouse', 'Layout, racking, systems and a pilot.', 'Everything in Layout and software
Racking and equipment sourcing
Pilot with live orders
30-day review', 900000, 2000000
UNION ALL SELECT 3, 'Automated centre', 'High-volume sellers', 'Conveyor, put-wall or robots on the busiest flow.', 'Everything in Full micro-centre
Automation design and sourcing
Integration with storefronts
Quarterly review', 2000000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/hero/hero-warehouse.jpg' AS src, NULL AS poster, 'Smaller, closer, faster' AS caption
UNION ALL SELECT 2, 'video', '/media/video/warehouse.mp4', '/media/video/warehouse.jpg', 'Placeholder clip: warehouse'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'micro-fulfilment'));

-- Electric delivery fleet
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('ev-fleet-operations', (SELECT id FROM sky_venture_categories WHERE slug = 'autonomous-movement'), 'Electric delivery fleet', 'Quiet, cheaper-to-run vehicles for the last mile.', 'available', 'Fuel is the cost that never stops. Electric cargo bikes, three-wheelers and small vans cost less to run per kilometre on dense routes, and fleet software keeps drivers, charging and deliveries in order. The work is in the planning: where to charge, when, and who drives.', 'Fuel and servicing costs, drivers who disappear, no idea where the vehicles are, and routes drawn from memory.', 'Choose the right vehicle for your route, set up charging at the base, add a fleet-tracking app and a driver rota, and measure cost per delivery.', 'e-rickshaw-and-cargo-ev-fleet', 'Delivery vans, bikes and rickshaws', 'logistics', 'ev', '/media/business/biz-ev.jpg', '/media/video/ev.mp4', '/media/video/ev.jpg', 'Typically 4-10 weeks from route study to a running fleet (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Vehicle types","band":"E-cargo bikes, e-rickshaw loaders, small electric vans"},{"label":"Tracking","band":"Live location, trip log, battery state"},{"label":"Charging","band":"Depot charging, with battery swap where suppliers offer it"},{"label":"Routing","band":"Daily route plans from the day''s orders"}]', '[{"title":"Running cost per km","body":"Electricity usually costs less per km than fuel; compare on your own routes."},{"title":"Servicing","body":"Fewer moving parts can mean lower upkeep, but batteries are a cost to plan for."},{"title":"Utilisation","body":"A vehicle that sits idle does not pay back. Route density decides this."},{"title":"Incentives","body":"Subsidies and tax benefits change often - verify what applies."}]', '[{"q":"How far can they go?","a":"Range varies by vehicle, load and battery. We plan routes inside the real range, with a margin."},{"q":"Where do we charge?","a":"At the base overnight to start; public or swap points are a bonus, not a plan."},{"q":"What about battery life?","a":"Batteries wear. We include replacement in the cost model."},{"q":"Is this available?","a":"Yes, as planning and set-up with vehicle and software suppliers."}]', '["Commercial vehicle registration, permits and insurance apply - verify locally.","Depot electrical load and charging safety must be checked by a licensed electrician.","Subsidy and incentive schemes change - confirm current terms."]', '[{"role":"Fleet manager","skills":"Rota, routes, upkeep"},{"role":"Drivers","skills":"Trained on the vehicles"},{"role":"Electrician","skills":"Charging set-up"}]', 'ev fleet operations', 0, 5, 'Electric delivery fleet - how it works', 'Quiet, cheaper-to-run vehicles for the last mile. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'), t.* FROM (
SELECT 1 AS step_no, 'Study your routes' AS title, 'Distance, load, stops and time windows per day.' AS body, 'Sky specialist' AS role, 'Route study' AS tool, 'assisted' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Pick the vehicles', 'Match vehicle type and battery to the real route.', 'Fleet manager', 'Spec comparison', 'manual', '1-2 weeks'
UNION ALL SELECT 3, 'Build the charging base', 'Chargers, power load check and safe parking.', 'Electrician', 'Chargers', 'assisted', '2-3 weeks'
UNION ALL SELECT 4, 'Set up tracking', 'App on every vehicle and driver phone.', 'Fleet manager', 'Fleet tracking app', 'automated', '1 week'
UNION ALL SELECT 5, 'Plan daily routes', 'Orders in, routes out, drivers assigned.', 'Dispatcher', 'Route planner', 'automated', 'ongoing'
UNION ALL SELECT 6, 'Review cost per delivery', 'Compare against your old fuel fleet monthly.', 'You + Sky', 'Monthly report', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, 'Electric cargo vehicles' AS name, 'Bikes, loaders or vans as per route' AS detail, 'As planned' AS qty
UNION ALL SELECT 2, 'equipment', 'Chargers', 'Depot AC or fast chargers as suitable', '1 per 1-3 vehicles'
UNION ALL SELECT 3, 'utility', 'Power connection and load check', 'Sanctioned load matched', '1 depot'
UNION ALL SELECT 4, 'software', 'Fleet tracking and routing app', 'Live position, trips, battery', '1'
UNION ALL SELECT 5, 'equipment', 'Spare batteries or swap packs', 'Optional', 'optional'
UNION ALL SELECT 6, 'space', 'Covered parking and charging bay', 'Safe, ventilated', '1'
UNION ALL SELECT 7, 'people', 'Trained drivers and a fleet manager', 'Safe driving, daily checks', 'per vehicle'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'), t.* FROM (
SELECT 1 AS sort_order, 'Route and vehicle study' AS name, 'Owners comparing electric with fuel' AS best_for, 'Study, shortlist and cost model.' AS summary, 'Route study
Vehicle shortlist
Cost-per-delivery model' AS includes, 500000 AS price_min, 700000 AS price_max
UNION ALL SELECT 2, 'Depot and fleet', 'A small running fleet', 'Charging base, vehicles sourcing and tracking.', 'Everything in Route and vehicle study
Charging base design and sourcing
Fleet app set-up
Driver training plan', 700000, 1800000
UNION ALL SELECT 3, 'Multi-depot', 'Several bases', 'Shared tracking and rota.', 'Everything in Depot and fleet
Second depot
Central dashboard
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/categories/cat-ev-mobility.jpg' AS src, NULL AS poster, 'Quiet, clean, cheaper per kilometre on dense routes' AS caption
UNION ALL SELECT 2, 'video', '/media/video/ev.mp4', '/media/video/ev.jpg', 'Placeholder clip: electric vehicle'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ev-fleet-operations'));

-- AI back office
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('ai-back-office', (SELECT id FROM sky_venture_categories WHERE slug = 'ai-run-services'), 'AI back office', 'Let software do the first pass of billing, follow-ups and reports.', 'available', 'Most small businesses lose hours each week to the same chores: typing invoices, chasing payments, matching bank entries, answering the same questions and preparing reports. An AI back office puts software on the first draft - reading bills, suggesting entries, writing reminders - while a person checks and approves.', 'Data entry, late follow-ups, errors in books and month-end panic.', 'We set up invoice capture, payment reminders, a bookkeeping assistant, a simple reporting dashboard and guard-rails: nothing is sent or posted without an approval rule you set.', 'bookkeeping-and-accounting-services', 'Manual bookkeeping and admin', 'professional-services', 'ai', '/media/banners/banner-automation.jpg', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Typically 3-8 weeks for a first set of workflows (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Capture","band":"Read bills and invoices into drafts"},{"label":"Follow-up","band":"Draft reminders and replies for a person to approve"},{"label":"Reports","band":"Weekly sales, dues and cash summaries"},{"label":"Controls","band":"Approval rules, audit trail, data masking"}]', '[{"title":"Hours returned","body":"List the chores and time them for one month. Those hours are the starting gain."},{"title":"Fewer slips","body":"Drafts checked by a person catch more errors than rushed typing."},{"title":"Faster collections","body":"Timely reminders help invoices get paid sooner."},{"title":"AI is not perfect","body":"We keep a person in the loop for anything involving money or customers."}]', '[{"q":"Will AI replace my accountant?","a":"No. It prepares drafts; your accountant or team approves. Tax advice stays with a professional."},{"q":"Is my data safe?","a":"We set rules on what leaves your systems and mask sensitive fields. Ask us for the data-handling note."},{"q":"Which tools?","a":"We choose tools to suit your stack, including Sky Brand''s own invoicing and books where they fit."},{"q":"Is this available?","a":"Yes, as set-up and training."}]', '["Accounting and tax filings stay the responsibility of you and your professional.","Customer data handling falls under data-protection rules - verify locally.","Keep original bills for the period the law requires."]', '[{"role":"Automation designer","skills":"Workflows and approval rules"},{"role":"Accountant or CA partner","skills":"Review and sign-off"},{"role":"Office owner","skills":"Approves exceptions"}]', 'ai back office', 0, 6, 'AI back office - how it works', 'Let software do the first pass of billing, follow-ups and reports. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'), t.* FROM (
SELECT 1 AS step_no, 'List the chores' AS title, 'Time the repeat tasks for a month.' AS body, 'You + Sky' AS role, 'Task log' AS tool, 'manual' AS automation, '1-2 weeks' AS duration
UNION ALL SELECT 2, 'Pick three to automate', 'Choose the chores that are frequent, rule-based and low risk.', 'Automation designer', 'Scoring sheet', 'assisted', '2-3 days'
UNION ALL SELECT 3, 'Connect your systems', 'Bank feeds, e-mail, invoices, storefront.', 'Automation designer', 'Connectors', 'automated', '1-2 weeks'
UNION ALL SELECT 4, 'Set approval rules', 'What is sent automatically, what needs a click.', 'Office owner', 'Rules page', 'assisted', '2-3 days'
UNION ALL SELECT 5, 'Run in shadow mode', 'Software drafts; people compare to their own work.', 'Office owner', 'Comparison report', 'assisted', '2 weeks'
UNION ALL SELECT 6, 'Go live and review', 'Switch on, then review accuracy monthly.', 'Automation designer', 'Dashboard', 'automated', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'), t.* FROM (
SELECT 1 AS sort_order, 'software' AS kind, 'Invoice and bill capture' AS name, 'Reads PDFs and photos into drafts' AS detail, '1' AS qty
UNION ALL SELECT 2, 'software', 'Bookkeeping assistant', 'Suggests entries from bank lines', '1'
UNION ALL SELECT 3, 'software', 'Reminder and reply drafting', 'E-mail and WhatsApp drafts', '1'
UNION ALL SELECT 4, 'software', 'Reporting dashboard', 'Sales, dues, cash', '1'
UNION ALL SELECT 5, 'software', 'Approval and audit log', 'Who approved what', '1'
UNION ALL SELECT 6, 'equipment', 'Scanner or phone camera', 'For paper bills', '1'
UNION ALL SELECT 7, 'people', 'A named reviewer', 'Approves exceptions', '1+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'), t.* FROM (
SELECT 1 AS sort_order, 'First three workflows' AS name, 'Small teams drowning in admin' AS best_for, 'Three chores automated with approvals.' AS summary, 'Chore audit
Three workflows built
Approval rules
Training' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Back-office suite', 'Growing businesses', 'Invoicing, books, reminders and reporting.', 'Everything in First three workflows
Five more workflows
Dashboard
Monthly accuracy review', 800000, 1600000
UNION ALL SELECT 3, 'Company-wide', 'Larger teams', 'Cross-department automation with audit.', 'Everything in Back-office suite
Department roll-out
Data-handling policy
Quarterly review', 1600000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/banners/banner-automation.jpg' AS src, NULL AS poster, 'Drafts by software, decisions by you' AS caption
UNION ALL SELECT 2, 'video', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Placeholder clip: workspace'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-back-office'));

-- AI customer care centre
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('ai-customer-care', (SELECT id FROM sky_venture_categories WHERE slug = 'ai-run-services'), 'AI customer care centre', 'Answer the common questions in seconds; hand the hard ones to a person.', 'available', 'Customers ask the same ten questions all day. A care centre with an AI first line answers those instantly on chat and WhatsApp, collects details for harder cases and hands over to a trained person with the whole story already written down.', 'Missed calls, slow replies, repeated questions and agents who start every call from zero.', 'Answers written from your own policies, guided scripts for agents, handover with notes, and reports on what customers ask most.', 'virtual-assistant-services', 'Manual call and chat support', 'professional-services', 'headset', '/media/business/biz-it-software.jpg', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Typically 3-6 weeks (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Channels","band":"Website chat, WhatsApp, e-mail"},{"label":"Hand-over","band":"Low-confidence or sensitive cases go to a person"},{"label":"Scripts","band":"Guided questionnaires for agents"},{"label":"Reports","band":"Top questions, response time, satisfaction"}]', '[{"title":"Response time","body":"Instant answers to common questions."},{"title":"Agent time","body":"People handle fewer repeats and more real problems."},{"title":"Learning loop","body":"Reports show what to fix in your product or website."},{"title":"Honest limits","body":"AI can be wrong. We set guard-rails and review its answers regularly."}]', '[{"q":"Will customers know it is AI?","a":"Yes. We recommend clear labelling and an easy way to reach a person."},{"q":"What can it not do?","a":"Refunds, complaints with legal weight and anything unusual go to people."},{"q":"Does it learn from my data?","a":"It answers from the material you approve, not from guesswork."},{"q":"Is this available?","a":"Yes, as set-up. Sky''s own support desk uses guided scripts in the same style."}]', '["Customer data handling rules apply - verify locally.","Call recording and consent rules vary - check before recording.","WhatsApp business messaging has its own policy rules."]', '[{"role":"Support lead","skills":"Policies, tone, escalation"},{"role":"Agents","skills":"Hard cases"},{"role":"Content owner","skills":"Keeps answers current"}]', 'ai customer care', 0, 7, 'AI customer care centre - how it works', 'Answer the common questions in seconds; hand the hard ones to a person. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'), t.* FROM (
SELECT 1 AS step_no, 'Collect the top questions' AS title, 'Pull the last three months of chats and calls.' AS body, 'Support lead' AS role, 'Question list' AS tool, 'manual' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Write the answers', 'Plain, approved answers and policies.', 'Content owner', 'Answer library', 'manual', '1-2 weeks'
UNION ALL SELECT 3, 'Build the first-line bot', 'Chat and WhatsApp with hand-over rules.', 'Automation designer', 'Chatbot platform', 'automated', '1-2 weeks'
UNION ALL SELECT 4, 'Create agent scripts', 'Guided questions for each service.', 'Support lead', 'Guided console', 'assisted', '1 week'
UNION ALL SELECT 5, 'Pilot and review', 'Run on part of the traffic and read the failures.', 'Support lead', 'Review sheet', 'assisted', '2 weeks'
UNION ALL SELECT 6, 'Go live and tune', 'Weekly review of top questions and misses.', 'Content owner', 'Reports', 'automated', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'), t.* FROM (
SELECT 1 AS sort_order, 'software' AS kind, 'Chat and WhatsApp platform' AS name, 'With hand-over to people' AS detail, '1' AS qty
UNION ALL SELECT 2, 'software', 'Answer library', 'Approved policies and FAQs', '1'
UNION ALL SELECT 3, 'software', 'Agent script console', 'Guided questions per service', '1'
UNION ALL SELECT 4, 'software', 'Reporting', 'Top questions, misses', '1'
UNION ALL SELECT 5, 'equipment', 'Headsets and workstations', 'For human agents', 'per agent'
UNION ALL SELECT 6, 'people', 'Support lead and agents', 'Trained on scripts', '2+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'), t.* FROM (
SELECT 1 AS sort_order, 'First line' AS name, 'Small support teams' AS best_for, 'Chat bot with hand-over.' AS summary, 'Question audit
Answer library
Chat/WhatsApp bot
Hand-over rules' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Care centre', 'Growing teams', 'Bot, agent scripts and reports.', 'Everything in First line
Agent guided scripts
Reports
Monthly review', 800000, 1800000
UNION ALL SELECT 3, 'Multi-team', 'Larger operations', 'Multiple teams and languages.', 'Everything in Care centre
Several languages
Quality scoring
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/banners/banner-workspace-glow.jpg' AS src, NULL AS poster, 'The AI takes the first question; people take the hard ones' AS caption
UNION ALL SELECT 2, 'video', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Placeholder clip: workspace'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'ai-customer-care'));

-- Vertical farm
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('vertical-farm', (SELECT id FROM sky_venture_categories WHERE slug = 'smart-food-farming'), 'Vertical farm', 'Grow leafy greens in racks, indoors, with measured water and light.', 'roadmap', 'Vertical farming stacks growing trays in a controlled room, with LED light, measured nutrients and recycled water. It is a way to grow herbs, lettuce and microgreens close to the city, all year, with fewer pesticides. It is also an energy-hungry business that only works with the right crop, a buyer and careful costing.', 'Weather risk, long transport to city buyers, water use and quality that varies by season.', 'Start small with crops that sell: microgreens, herbs and leafy greens. Sensors manage light, nutrients and temperature. We help you test a small module, find buyers first and decide whether to grow.', 'hydroponics-farm', 'Open-field and polyhouse vegetable growing', 'agriculture', 'farm', '/media/business/biz-agriculture.jpg', '/media/video/solar.mp4', '/media/video/solar.jpg', 'Typically 3-6 months to a first harvest cycle (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Crops","band":"Leafy greens, herbs, microgreens first"},{"label":"Control","band":"Light schedule, nutrient dosing, temperature"},{"label":"Water","band":"Recirculating systems use less than open-field farming"},{"label":"Output","band":"Depends on rack count, crop and cycle time"}]', '[{"title":"Buyers before racks","body":"Sign interest from restaurants and stores first. Empty racks lose money."},{"title":"Power is the big cost","body":"Lighting and cooling dominate. Solar can help; we model it."},{"title":"Premium for freshness","body":"Some buyers pay for local, fresh, clean produce. Test the price."},{"title":"Crop risk remains","body":"Disease and equipment failure happen. Start with a small module."}]', '[{"q":"Is it organic?","a":"Not automatically. Certification has its own rules."},{"q":"Does it save water?","a":"Recirculating systems generally use much less water per kilo than open-field growing; results depend on design."},{"q":"Is it profitable?","a":"It can be for the right crop and buyers. We model your case honestly, including power."},{"q":"Is it available?","a":"On our roadmap: we can design and test a small module with you."}]', '["Food safety registration (FSSAI) may apply to sale of produce - verify.","Electrical safety for wet areas needs a licensed electrician.","Water and waste rules vary by state."]', '[{"role":"Grow technician","skills":"Crop cycles, nutrients, hygiene"},{"role":"Farm manager","skills":"Orders, harvest, delivery"},{"role":"Electrician","skills":"Lighting and safety"}]', 'vertical farm', 0, 8, 'Vertical farm - how it works', 'Grow leafy greens in racks, indoors, with measured water and light. Workflow, equipment and stages explained - a roadmap idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'), t.* FROM (
SELECT 1 AS step_no, 'Test the market' AS title, 'Talk to buyers: crop, weekly volume, price.' AS body, 'Sky specialist + you' AS role, 'Buyer sheet' AS tool, 'manual' AS automation, '2-3 weeks' AS duration
UNION ALL SELECT 2, 'Choose the crop and system', 'Rack type, lighting, nutrient method.', 'Grow technician', 'System comparison', 'manual', '2 weeks'
UNION ALL SELECT 3, 'Prepare the room', 'Insulation, floor drainage, power and clean entry.', 'Farm manager', 'Room checklist', 'manual', '3-6 weeks'
UNION ALL SELECT 4, 'Install racks and controls', 'Trays, LED, pumps, sensors.', 'Grow technician', 'Controller and sensors', 'assisted', '2-4 weeks'
UNION ALL SELECT 5, 'Run the first cycles', 'Seed, grow, harvest and record everything.', 'Grow technician', 'Grow log', 'automated', '6-10 weeks'
UNION ALL SELECT 6, 'Pack and deliver', 'Cold storage and fixed delivery routes.', 'Farm manager', 'Delivery planner', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'), t.* FROM (
SELECT 1 AS sort_order, 'space' AS kind, 'Insulated clean room' AS name, 'Easy to wash, controlled entry' AS detail, '30-200 sq m' AS qty
UNION ALL SELECT 2, 'equipment', 'Growing racks and trays', 'Multi-tier', 'As designed'
UNION ALL SELECT 3, 'equipment', 'LED grow lights', 'Spectrum for the crop', 'As designed'
UNION ALL SELECT 4, 'equipment', 'Nutrient dosing and pumps', 'Recirculating', '1 system'
UNION ALL SELECT 5, 'equipment', 'Air conditioning and dehumidifier', 'Temperature and humidity', 'As sized'
UNION ALL SELECT 6, 'equipment', 'Sensors and controller', 'Temperature, humidity, EC, pH', '1 set'
UNION ALL SELECT 7, 'utility', 'Stable power and backup', 'Lighting is the main load', '1'
UNION ALL SELECT 8, 'equipment', 'Cold storage and packing table', 'Keep produce fresh', '1'
UNION ALL SELECT 9, 'people', 'Trained grow technician', 'Hygiene, crop knowledge', '1-2'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'), t.* FROM (
SELECT 1 AS sort_order, 'Feasibility' AS name, 'Founders testing the idea' AS best_for, 'Buyer test, crop choice and power model.' AS summary, 'Buyer test
Crop and system choice
Power and cost model' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Pilot module', 'One small growing room', 'Room set-up and first cycles.', 'Everything in Feasibility
Room and rack design
Supplier sourcing
First two cycles support', 800000, 1800000
UNION ALL SELECT 3, 'Farm', 'Multiple rooms', 'Scale-up with solar and delivery.', 'Everything in Pilot module
Second room
Solar design
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-agriculture.jpg' AS src, NULL AS poster, 'Rows of racks instead of rows of fields' AS caption
UNION ALL SELECT 2, 'video', '/media/video/solar.mp4', '/media/video/solar.jpg', 'Placeholder clip: solar. Replace with real farm footage'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'vertical-farm'));

-- Automated cloud kitchen
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('automated-cloud-kitchen', (SELECT id FROM sky_venture_categories WHERE slug = 'smart-food-farming'), 'Automated cloud kitchen', 'A delivery-only kitchen where timers, sensors and machines do the repeat work.', 'roadmap', 'A cloud kitchen has no dining room - only a kitchen and a delivery bag. Automation helps with the repeat parts: order intake, kitchen display screens, stock tracking, portioning and cleaning schedules. Robots exist for some tasks, but for a start-up the real gain is in the software and the layout.', 'Orders on many apps, mistakes at peak time, wasted ingredients and inconsistent taste.', 'One order screen for every app, recipe cards on the kitchen display, stock tracking to the gram, timers on cooking steps and, where it pays, a machine for the most repeated task.', 'cloud-kitchen', 'Manually run cloud kitchens', 'food-restaurants', 'kitchen', '/media/business/biz-restaurant.jpg', '/media/video/shopping.mp4', '/media/video/shopping.jpg', 'Typically 6-12 weeks (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Order intake","band":"All delivery apps and your own site on one screen"},{"label":"Consistency","band":"Recipe and portion cards on the line"},{"label":"Stock","band":"Ingredient use tracked per dish"},{"label":"Automation","band":"Timers, fryers, mixers; robotic helpers where they pay"}]', '[{"title":"Fewer mistakes","body":"One screen and recipe cards cut wrong or missed items."},{"title":"Less waste","body":"Stock tracking shows what is thrown away."},{"title":"Machines pay by volume","body":"A machine helps only if you repeat the task all day."},{"title":"Brand risk","body":"Taste consistency drives repeat orders; measure it."}]', '[{"q":"Do I need a robot chef?","a":"Most kitchens do not. Software and layout come first."},{"q":"Is it for one brand?","a":"It can host several virtual brands from one kitchen."},{"q":"FSSAI?","a":"Yes, a food licence applies. Verify with your local office."},{"q":"Is it available?","a":"On our roadmap; the software and layout parts we can set up now."}]', '["FSSAI licence and local health and fire approvals apply.","Gas and electrical safety checks for kitchen equipment.","Aggregator terms vary - read them."]', '[{"role":"Head cook","skills":"Recipes and quality"},{"role":"Kitchen manager","skills":"Orders, stock, rota"},{"role":"Packers","skills":"Packing and handover"}]', 'automated cloud kitchen', 0, 9, 'Automated cloud kitchen - how it works', 'A delivery-only kitchen where timers, sensors and machines do the repeat work. Workflow, equipment and stages explained - a roadmap idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'), t.* FROM (
SELECT 1 AS step_no, 'Design the menu' AS title, 'A short menu that cooks fast and travels well.' AS body, 'Head cook' AS role, 'Costed recipe cards' AS tool, 'manual' AS automation, '2 weeks' AS duration
UNION ALL SELECT 2, 'Plan the kitchen', 'Stations in cooking order.', 'Kitchen manager', 'Layout plan', 'assisted', '1-2 weeks'
UNION ALL SELECT 3, 'Set up the order screen', 'Apps and your site on one display.', 'Sky specialist', 'Order aggregator', 'automated', '1 week'
UNION ALL SELECT 4, 'Add stock tracking', 'Ingredients to the gram per dish.', 'Kitchen manager', 'Inventory app', 'automated', '1-2 weeks'
UNION ALL SELECT 5, 'Add machines that pay', 'Fryer, mixer, rice cooker with timers.', 'Head cook', 'Equipment', 'assisted', '2-4 weeks'
UNION ALL SELECT 6, 'Review weekly', 'Waste, speed, ratings.', 'Kitchen manager', 'Dashboard', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'), t.* FROM (
SELECT 1 AS sort_order, 'space' AS kind, 'Commercial kitchen unit' AS name, 'Delivery-friendly location' AS detail, '40-120 sq m' AS qty
UNION ALL SELECT 2, 'equipment', 'Cooking line and timers', 'Gas or induction', 'As designed'
UNION ALL SELECT 3, 'equipment', 'Kitchen display screens', 'Orders and recipe cards', '1-2'
UNION ALL SELECT 4, 'software', 'Order aggregator and inventory', 'One screen, stock to the gram', '1'
UNION ALL SELECT 5, 'equipment', 'Cold storage', 'Safe ingredient storage', '1+'
UNION ALL SELECT 6, 'equipment', 'Packing station and thermal printer', 'Labels and seals', '1'
UNION ALL SELECT 7, 'people', 'Cooks and packers', 'Hygiene trained', '3+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'), t.* FROM (
SELECT 1 AS sort_order, 'Menu and layout' AS name, 'Planning your first kitchen' AS best_for, 'Menu costing and kitchen layout.' AS summary, 'Menu costing
Layout plan
Equipment shortlist' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Connected kitchen', 'A running kitchen', 'Order screen, stock tracking, recipe cards.', 'Everything in Menu and layout
Software set-up
Staff training
30-day review', 800000, 1800000
UNION ALL SELECT 3, 'Multi-brand', 'Several brands', 'Several brands from one kitchen.', 'Everything in Connected kitchen
Brand set-up
Machine sourcing
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-restaurant.jpg' AS src, NULL AS poster, 'One kitchen, several brands, one screen' AS caption
UNION ALL SELECT 2, 'video', '/media/video/shopping.mp4', '/media/video/shopping.jpg', 'Placeholder clip: shopping'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'automated-cloud-kitchen'));

-- 3D print-on-demand studio
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('print-on-demand-3d', (SELECT id FROM sky_venture_categories WHERE slug = 'automated-making'), '3D print-on-demand studio', 'Make it when it is ordered - no stock, no minimum run.', 'available', 'A print-on-demand studio holds designs, not stock. An order arrives, a printer starts, a person checks the part and it ships. It suits spares, prototypes, gifts, dental and industrial small parts and custom items.', 'Minimum order quantities, stock that does not sell and waiting weeks for a small custom part.', 'A row of printers on a queue, a materials shelf, a post-processing bench and an order site. Sky helps with the set-up, the file and pricing flow and the first customers.', '3d-printing-and-prototyping-studio', 'Stocked small-batch manufacturing', 'manufacturing', 'print', '/media/banners/banner-private-label.jpg', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Typically 4-8 weeks (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Materials","band":"Plastics first; resin and metal need other machines"},{"label":"Order flow","band":"Upload, quote, print, ship"},{"label":"Scale","band":"Add printers as demand grows"},{"label":"Finish","band":"Sanding, painting and checks by hand"}]', '[{"title":"No unsold stock","body":"You make what is ordered."},{"title":"Machine hours","body":"Utilisation drives payback."},{"title":"Price per part","body":"Small parts compete with moulding only at low quantities."},{"title":"Hands still needed","body":"Post-processing is skilled labour."}]', '[{"q":"What can be printed?","a":"Parts that fit the printer size and material. We explain the limits up front."},{"q":"Is it strong enough?","a":"Depends on material and design; test before promising."},{"q":"Is it a ready service?","a":"Yes, as set-up support."}]', '["GST and business registrations as per your structure.","Resin and powder handling needs ventilation and safety kit.","Intellectual-property rules for customer designs - set terms of use."]', '[{"role":"Print technician","skills":"Machines and materials"},{"role":"Designer","skills":"Prepares files"},{"role":"Packer","skills":"Finish and ship"}]', 'print on demand 3d', 0, 10, '3D print-on-demand studio - how it works', 'Make it when it is ordered - no stock, no minimum run. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'), t.* FROM (
SELECT 1 AS step_no, 'Choose your niche' AS title, 'Spares, gifts, dental, prototypes.' AS body, 'You + Sky' AS role, 'Niche sheet' AS tool, 'manual' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Pick printers', 'Size, speed and material.', 'Print technician', 'Comparison', 'manual', '1-2 weeks'
UNION ALL SELECT 3, 'Set up the studio', 'Power, ventilation, shelves.', 'Print technician', 'Checklist', 'assisted', '1-2 weeks'
UNION ALL SELECT 4, 'Build the order flow', 'Upload, instant quote, pay.', 'Sky specialist', 'Quote tool', 'automated', '1-2 weeks'
UNION ALL SELECT 5, 'Queue and print', 'Auto-nest parts, start jobs.', 'Print technician', 'Slicer queue', 'automated', 'ongoing'
UNION ALL SELECT 6, 'Finish and ship', 'Check, finish, pack.', 'Packer', 'Checklist', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, '3D printers' AS name, 'Right size and material' AS detail, '2-6' AS qty
UNION ALL SELECT 2, 'equipment', 'Filament or resin shelf', 'Dry storage', '1'
UNION ALL SELECT 3, 'equipment', 'Post-processing bench', 'Sanding, curing, painting', '1'
UNION ALL SELECT 4, 'software', 'Quote and order site', 'Instant pricing', '1'
UNION ALL SELECT 5, 'software', 'Print queue software', 'Job nesting', '1'
UNION ALL SELECT 6, 'utility', 'Ventilation and power backup', 'Prints run for hours', '1'
UNION ALL SELECT 7, 'people', 'Technician', 'Machines and quality', '1-2'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'), t.* FROM (
SELECT 1 AS sort_order, 'Starter studio' AS name, 'First two printers' AS best_for, 'Set-up and a simple order page.' AS summary, 'Niche and printer advice
Studio set-up
Order page
First customers' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'Print farm', 'A row of printers', 'More printers, queue software.', 'Everything in Starter studio
Queue software
Post-processing bench
Pricing model', 800000, 1600000
UNION ALL SELECT 3, 'Studio network', 'Multiple studios', 'Shared designs and queue.', 'Everything in Print farm
Second studio
Central order flow
Quarterly review', 1600000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-workshops.jpg' AS src, NULL AS poster, 'Designs, not stock' AS caption
UNION ALL SELECT 2, 'video', '/media/video/workspace.mp4', '/media/video/workspace.jpg', 'Placeholder clip: workspace'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'print-on-demand-3d'));

-- Solar as a service
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('solar-as-a-service', (SELECT id FROM sky_venture_categories WHERE slug = 'clean-energy'), 'Solar as a service', 'Put panels on the roof and pay for the power, not the panels.', 'available', 'Many roofs would suit solar, but the upfront cost stops people. In a service model, a business funds, installs and maintains the system and the roof owner pays a monthly rate for the power produced - or a lease. It turns a one-time sale into long-term, serviced relationships.', 'High upfront cost, uncertainty about performance, and nobody who stays to service the plant.', 'We help design the offer: site survey, system design, financing partners, monitoring and a cleaning and repair plan.', 'rooftop-solar-installer', 'One-time rooftop solar sales', 'green-energy', 'solar', '/media/hero/hero-green-energy.jpg', '/media/video/solar.mp4', '/media/video/solar.jpg', 'Typically 6-16 weeks per site (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Sites","band":"Factories, shops, schools, housing societies"},{"label":"Monitoring","band":"Remote production tracking"},{"label":"Service","band":"Scheduled cleaning and inspection"},{"label":"Finance","band":"Tie-ups with lenders or investors"}]', '[{"title":"Power bill avoided","body":"Compare your tariff with the solar rate over the contract."},{"title":"Roof and sun","body":"Shade and direction decide output."},{"title":"Contract risk","body":"Long contracts need clear terms."},{"title":"Subsidies change","body":"Check current schemes."}]', '[{"q":"Who owns the panels?","a":"Depends on the contract: the service provider or the roof owner."},{"q":"What if it does not produce?","a":"Monitoring shows output; contracts should say what happens."},{"q":"Is it available?","a":"Yes, as design and partner introduction."}]', '["Net-metering and grid rules vary by state utility.","Electrical contractor licences apply to installers.","Subsidy schemes have eligibility rules."]', '[{"role":"Solar designer","skills":"Layout, yield estimate"},{"role":"Installer crew","skills":"Mounting and wiring"},{"role":"Service technician","skills":"Cleaning, inspection"}]', 'solar as a service', 0, 11, 'Solar as a service - how it works', 'Put panels on the roof and pay for the power, not the panels. Workflow, equipment and stages explained - a available idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'), t.* FROM (
SELECT 1 AS step_no, 'Survey the roof' AS title, 'Area, shade, direction, load.' AS body, 'Solar designer' AS role, 'Survey app' AS tool, 'assisted' AS automation, '1 week' AS duration
UNION ALL SELECT 2, 'Design and estimate', 'Layout and yield estimate.', 'Solar designer', 'Design tool', 'automated', '1 week'
UNION ALL SELECT 3, 'Agree the contract', 'Rate, term, ownership.', 'Sky specialist', 'Contract template', 'manual', '1-3 weeks'
UNION ALL SELECT 4, 'Arrange finance', 'Lender or investor.', 'Sky specialist', 'Finance partners', 'manual', '2-6 weeks'
UNION ALL SELECT 5, 'Install and connect', 'Mount, wire, grid approval.', 'Installer crew', 'Checklist', 'manual', '2-6 weeks'
UNION ALL SELECT 6, 'Monitor and service', 'Remote tracking, cleaning.', 'Service technician', 'Monitoring dashboard', 'automated', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, 'Solar panels and inverter' AS name, 'Sized to roof and load' AS detail, 'As designed' AS qty
UNION ALL SELECT 2, 'equipment', 'Mounting structure', 'Roof-suited', 'As designed'
UNION ALL SELECT 3, 'equipment', 'Meters and monitoring', 'Production tracking', '1 per site'
UNION ALL SELECT 4, 'software', 'Design and proposal tool', 'Yield estimates', '1'
UNION ALL SELECT 5, 'equipment', 'Cleaning kit', 'Scheduled washes', '1'
UNION ALL SELECT 6, 'people', 'Installer and technician', 'Licensed electrician', '2+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'), t.* FROM (
SELECT 1 AS sort_order, 'Offer design' AS name, 'Installers wanting a service model' AS best_for, 'Pricing and contract design.' AS summary, 'Offer and contract design
Finance partner intro
Pilot site plan' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'First sites', 'Several roofs', 'Design, finance and install support.', 'Everything in Offer design
Site designs
Install support
Monitoring', 800000, 2000000
UNION ALL SELECT 3, 'Portfolio', 'A growing portfolio', 'Portfolio monitoring and service.', 'Everything in First sites
Portfolio dashboard
Service rota
Quarterly review', 2000000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/business/biz-solar.jpg' AS src, NULL AS poster, 'Pay for the power, not the panels' AS caption
UNION ALL SELECT 2, 'video', '/media/video/solar.mp4', '/media/video/solar.jpg', 'Placeholder clip: solar'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'solar-as-a-service'));

-- Unmanned smart store
INSERT IGNORE INTO sky_ventures (slug, category_id, name, tagline, status, story, problem, solution, replaces_slug, replaces_label, replaces_sector, motif, hero_image, hero_video, hero_poster, timeline_text, capabilities, roi, faqs, compliance, team, tags, is_featured, sort_order, seo_title, seo_description)
VALUES ('unmanned-smart-store', (SELECT id FROM sky_venture_categories WHERE slug = 'smart-retail'), 'Unmanned smart store', 'A neighbourhood shop that opens with an app, not a shutter.', 'roadmap', 'An unmanned store lets customers walk in with an app or code, pick what they need, and pay on their way out. Cameras, shelf sensors and smart locks do the watching. It suits places where staffing long hours is hard: housing societies, hospitals, campuses and factories.', 'Long opening hours, staff costs, shrinkage and low late-night footfall.', 'Start with a small cabinet or a locked room: smart lock, camera, weight-sensing shelves, self-checkout and a remote support desk.', 'kirana-and-grocery-store', 'Staffed neighbourhood shops', 'retail-ecommerce', 'store', '/media/hero/hero-shopping.jpg', '/media/video/shopping.mp4', '/media/video/shopping.jpg', 'Typically 8-16 weeks (planning estimate, depends on site, approvals and supplier lead times)', '[{"label":"Format","band":"Smart cabinet or small room"},{"label":"Entry","band":"App or code unlocks"},{"label":"Checkout","band":"Scan or sensor-based"},{"label":"Support","band":"Remote help"}]', '[{"title":"Hours open","body":"More hours without more staff."},{"title":"Shrinkage risk","body":"Theft and errors need measuring."},{"title":"Location matters","body":"Needs steady footfall."},{"title":"Restocking","body":"A person still restocks."}]', '[{"q":"Is it fully automatic?","a":"No. People restock and support remotely."},{"q":"Is it safe?","a":"Cameras and locks help; privacy notices are required."},{"q":"Is it available?","a":"On our roadmap; cabinet formats are easiest to start."}]', '["Camera use needs visible notices and privacy care.","Food items need FSSAI compliance.","Payment rules for self-checkout - use compliant gateways."]', '[{"role":"Store operator","skills":"Restock and support"},{"role":"Technician","skills":"Sensors, locks"},{"role":"Remote support","skills":"Help desk"}]', 'unmanned smart store', 0, 12, 'Unmanned smart store - how it works', 'A neighbourhood shop that opens with an app, not a shutter. Workflow, equipment and stages explained - a roadmap idea from Sky Brand.');

INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'), t.* FROM (
SELECT 1 AS step_no, 'Pick the location' AS title, 'Footfall, hours and permissions.' AS body, 'You + Sky' AS role, 'Location sheet' AS tool, 'manual' AS automation, '1-2 weeks' AS duration
UNION ALL SELECT 2, 'Choose the format', 'Cabinet or small room.', 'Sky specialist', 'Format comparison', 'manual', '1 week'
UNION ALL SELECT 3, 'Stock the range', 'A short, fast-moving range.', 'Store operator', 'Range sheet', 'assisted', '1-2 weeks'
UNION ALL SELECT 4, 'Install the tech', 'Lock, cameras, sensors, checkout.', 'Technician', 'Install checklist', 'assisted', '2-4 weeks'
UNION ALL SELECT 5, 'Open and support', 'Remote help and visit rota.', 'Remote support', 'Support desk', 'automated', 'ongoing'
UNION ALL SELECT 6, 'Refine the range', 'Look at sales and shrinkage.', 'Store operator', 'Weekly report', 'assisted', 'ongoing'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_stages x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'));

INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'), t.* FROM (
SELECT 1 AS sort_order, 'equipment' AS kind, 'Smart cabinet or room' AS name, 'Lockable, ventilated' AS detail, '1' AS qty
UNION ALL SELECT 2, 'equipment', 'Smart lock and entry app', 'Customer entry', '1'
UNION ALL SELECT 3, 'equipment', 'Cameras', 'Entry and shelves', '2-4'
UNION ALL SELECT 4, 'equipment', 'Weight shelves or scanner', 'Item detection', 'As designed'
UNION ALL SELECT 5, 'software', 'Checkout and stock app', 'Payment, stock', '1'
UNION ALL SELECT 6, 'utility', 'Power and network backup', 'Stays online', '1'
UNION ALL SELECT 7, 'people', 'Operator and remote support', 'Restock and help', '1+'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_infra x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'));

INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'), t.* FROM (
SELECT 1 AS sort_order, 'Location study' AS name, 'Testing a site' AS best_for, 'Footfall study and format pick.' AS summary, 'Location study
Format choice
Range plan' AS includes, 500000 AS price_min, 800000 AS price_max
UNION ALL SELECT 2, 'First store', 'One smart store', 'Install and launch support.', 'Everything in Location study
Tech sourcing
Launch support
60-day review', 800000, 1800000
UNION ALL SELECT 3, 'Several stores', 'A small chain', 'Shared stock and support desk.', 'Everything in First store
Second and third store
Central dashboard
Quarterly review', 1800000, 3000000
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_plans x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'));

INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption)
SELECT (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'), t.* FROM (
SELECT 1 AS sort_order, 'image' AS kind, '/media/hero/hero-shopping.jpg' AS src, NULL AS poster, 'Open when the neighbourhood needs it' AS caption
UNION ALL SELECT 2, 'video', '/media/video/shopping.mp4', '/media/video/shopping.jpg', 'Placeholder clip: shopping'
) t WHERE (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_venture_media x WHERE x.venture_id = (SELECT id FROM sky_ventures WHERE slug = 'unmanned-smart-store'));

-- guide: GST registration
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('gst-registration', 'GST registration', 'registrations', 'Help someone get a GSTIN: who needs it, what to collect, what happens next.', 'gst gstin tax registration sales invoice composition', NULL, 'Say: Thanks for calling Sky Brand, this is {your name}. I can help you get your GST number sorted. A few quick questions, then I will send this to a registered professional who files it with you.', 'Say: Thank you. A professional will pick this up and message you in your Sky Brand chat. You will not get calls from strangers, and your phone number is never shown to them.', 'gst', 'gst', 'Registrations lead', '[{"q":"turnover","op":"gte","v":"4000000","note":"Turnover looks above the usual threshold - tell them GST may be compulsory and mark the request urgent."},{"q":"interstate","op":"eq","v":"yes","note":"Interstate or online sales usually need GST regardless of turnover - verify the current rule."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'gst-registration'), t.* FROM (
SELECT 10 AS sort_order, 'business_type' AS q_key, 'What the business does' AS label, 'Tell me a little about what you sell or do.' AS say, 'Goods, services or both.' AS help, 'textarea' AS type, NULL AS options, 1 AS required, 'min=5' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'constitution', 'Business structure', 'Is it a proprietorship, partnership or a company?', 'If unsure choose Not sure.', 'choice', 'prop|Proprietorship
firm|Partnership or LLP
company|Private limited company
unsure|Not sure', 1, NULL, NULL
UNION ALL SELECT 30, 'turnover', 'Expected yearly turnover (INR)', 'Roughly how much do you expect to sell in a year?', 'A rough number is fine.', 'number', NULL, 0, 'min=0;max=1000000000', NULL
UNION ALL SELECT 40, 'interstate', 'Sells to other states or online?', 'Do you sell to other states or on online marketplaces?', NULL, 'yesno', NULL, 1, NULL, NULL
UNION ALL SELECT 50, 'docs_ready', 'Documents ready', 'Do you have your PAN, Aadhaar, a shop address proof and a bank account?', 'These are the usual documents; the professional will confirm the list.', 'multi', 'pan|PAN card
aadhaar|Aadhaar
address|Address proof
bank|Bank account', 0, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'gst-registration') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'gst-registration'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'gst-registration'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Who needs GST?' AS title, 'It depends on turnover, the kind of business and whether you sell across states or online. Thresholds are different for goods and services and by state. A professional will confirm for your case.' AS body, 'threshold need' AS keywords
UNION ALL SELECT 20, 'faq', 'How long does it take?', 'Often a week or two after documents are complete, but the department decides. Never promise a date.', 'time days'
UNION ALL SELECT 30, 'objection', 'If they say: It is too expensive', 'Explain that Sky shows the professional fee up front and you can compare. Registration itself is free at the government side; the fee is for the professional''s work. Avoid quoting a number you have not seen on screen.', 'price cost fee'
UNION ALL SELECT 40, 'objection', 'If they say: I will do it myself', 'That is fine. Offer the document checklist and say the professional is there if they get stuck.', 'self diy'
UNION ALL SELECT 50, 'warning', 'Do not', 'Do not say GST is optional or compulsory for their case. Do not promise a registration date or give tax advice. Send it to a professional.', 'advice'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'gst-registration') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'gst-registration'));

-- guide: MSME / Udyam registration
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('msme-udyam', 'MSME / Udyam registration', 'registrations', 'Free Udyam badge: eligibility, documents and next step.', 'udyam msme registration subsidy loan certificate', NULL, 'Say: Hello, this is {your name} from Sky Brand. Udyam registration is free on the government site, and I can have a professional help you do it correctly.', 'Say: Great - a professional will message you in your chat. If you ever see a site asking you to pay for the Udyam certificate itself, do not - ask us.', 'licences', 'licences', 'Registrations lead', '[{"q":"employees","op":"gte","v":"250","note":"Larger than the usual micro/small range - check category with a professional."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'msme-udyam'), t.* FROM (
SELECT 10 AS sort_order, 'activity' AS q_key, 'Manufacturing or services' AS label, 'Do you make goods, provide services or trade?' AS say, NULL AS help, 'choice' AS type, 'mfg|Manufacturing
svc|Services
trade|Trading' AS options, 1 AS required, NULL AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'employees', 'Number of employees', 'How many people work with you?', NULL, 'number', NULL, 0, 'min=0;max=100000', NULL
UNION ALL SELECT 30, 'has_pan', 'Has PAN and Aadhaar', 'Do you have a PAN and an Aadhaar linked to a mobile number?', 'Aadhaar-linked mobile is needed for the OTP.', 'yesno', NULL, 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'msme-udyam') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'msme-udyam'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'msme-udyam'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Is Udyam free?' AS title, 'Yes, registering on the official portal does not carry a government fee. Beware of sites that charge for the certificate itself. Our professionals charge for their help, not for the registration.' AS body, 'free fee' AS keywords
UNION ALL SELECT 20, 'faq', 'Why register?', 'It can help with some loans, subsidies and tenders. Benefits depend on schemes in force - do not promise any.', 'benefit'
UNION ALL SELECT 30, 'objection', 'If they say: I am too small', 'Micro businesses are exactly the target of the scheme. Size is based on investment and turnover, not on having a shop.', 'small'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'msme-udyam') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'msme-udyam'));

-- guide: Trademark & brand protection
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('trademark', 'Trademark & brand protection', 'brand', 'Protect a brand name or logo: clearance, filing and what to say.', 'trademark brand logo name ip registration', NULL, 'Say: Hello, this is {your name} from Sky Brand. Let us protect your brand name properly. I will ask a few questions and a trademark professional will take it from there.', 'Say: Thank you. A professional will check whether your name is already taken and message you in your chat.', 'trademark', 'licences', 'Brand desk', '[{"q":"already_using","op":"eq","v":"yes","note":"If already selling under the name, ask since when; a professional will advise on prior use."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'trademark'), t.* FROM (
SELECT 10 AS sort_order, 'brand' AS q_key, 'Brand name' AS label, 'What is the name you want to protect?' AS say, 'Spell it back.' AS help, 'text' AS type, NULL AS options, 1 AS required, 'min=2' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'kind', 'Word, logo or both', 'Is it only a name, a logo or both?', NULL, 'choice', 'word|Name only
logo|Logo
both|Name and logo', 1, NULL, NULL
UNION ALL SELECT 30, 'already_using', 'Already using the name', 'Are you already selling under this name?', NULL, 'yesno', NULL, 1, NULL, NULL
UNION ALL SELECT 40, 'goods', 'What it will be used for', 'What products or services will carry the name?', NULL, 'textarea', NULL, 1, 'min=5', NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'trademark') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'trademark'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'trademark'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'How long does a trademark last?' AS title, 'Registration is generally valid for ten years and can be renewed. The process itself takes time and outcomes are decided by the registry.' AS body, 'years renew' AS keywords
UNION ALL SELECT 20, 'faq', 'Can you guarantee approval?', 'No. A professional checks for conflicts first, but approval is up to the registry.', 'guarantee'
UNION ALL SELECT 30, 'warning', 'Do not', 'Do not tell them the name is safe to use or free. Say a professional will search first.', 'safe'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'trademark') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'trademark'));

-- guide: Loans & funding
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('loan-funding', 'Loans & funding', 'money', 'First conversation about a business loan: what they need, what to collect.', 'loan funding credit mudra working capital', NULL, 'Say: Hello, this is {your name} from Sky Brand. I will ask a few questions so we can point you to the right kind of funding. I cannot promise approval - the lender decides.', 'Say: Thank you. A funding specialist will contact you through your Sky Brand account. Never share your OTP or bank password with anyone, including us.', 'funding', 'other', 'Lender desk', '[{"q":"amount","op":"gte","v":"5000000","note":"Large ask - route to a senior funding specialist."},{"q":"existing_loans","op":"eq","v":"yes","note":"Ask about repayments; senior review."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'loan-funding'), t.* FROM (
SELECT 10 AS sort_order, 'purpose' AS q_key, 'Purpose of the loan' AS label, 'What will you use the money for?' AS say, NULL AS help, 'choice' AS type, 'wc|Working capital
equip|Machines or equipment
stock|Stock
expand|Expansion
other|Something else' AS options, 1 AS required, NULL AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'amount', 'Amount needed (INR)', 'Roughly how much do you need?', NULL, 'number', NULL, 1, 'min=10000;max=1000000000', NULL
UNION ALL SELECT 30, 'vintage', 'Business age', 'How long has the business been running?', NULL, 'choice', 'new|Not started yet
lt1|Under 1 year
1to3|1 to 3 years
gt3|More than 3 years', 1, NULL, NULL
UNION ALL SELECT 40, 'existing_loans', 'Has existing loans', 'Do you have any loans running now?', NULL, 'yesno', NULL, 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'loan-funding') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'loan-funding'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'loan-funding'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Will I get the loan?' AS title, 'We cannot promise approval. The lender checks documents and credit history.' AS body, 'approve' AS keywords
UNION ALL SELECT 20, 'faq', 'Do I pay to apply?', 'Never pay anyone to guarantee a loan. Ask the lender desk what fees, if any, a lender charges.', 'fee'
UNION ALL SELECT 30, 'warning', 'Do not', 'Do not ask for OTPs, bank passwords or card numbers. Do not quote interest rates from memory.', 'otp password'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'loan-funding') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'loan-funding'));

-- guide: MLM plan design
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('mlm-plan-design', 'MLM plan design', 'network', 'Help a brand set up its own network plan on Sky.', 'mlm network binary plan brand members payout', NULL, 'Say: Hello, this is {your name} from Sky Brand. I will help you think through your network plan. We do not promise earnings to anyone.', 'Say: Thank you. A specialist will walk through your plan draft with you in your Engine.', 'operations', 'other', 'Network desk', '[{"q":"promises_income","op":"eq","v":"yes","note":"They want income promises in marketing - escalate to compliance; do not proceed."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design'), t.* FROM (
SELECT 10 AS sort_order, 'brand' AS q_key, 'Brand or product' AS label, 'What product or service will your network sell?' AS say, NULL AS help, 'text' AS type, NULL AS options, 1 AS required, 'min=3' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'members', 'Expected team size', 'How many members do you expect in the first six months?', NULL, 'number', NULL, 0, 'min=0;max=1000000', NULL
UNION ALL SELECT 30, 'promises_income', 'Wants to advertise income', 'Will you advertise income or earnings in your marketing?', NULL, 'yesno', NULL, 1, NULL, NULL
UNION ALL SELECT 40, 'product_led', 'Product-led', 'Is the product useful on its own, even without recruiting?', 'A real product with real customers is the safest base.', 'yesno', NULL, 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Is the plan guaranteed to earn?' AS title, 'No. Earnings depend on real sales. Never promise income.' AS body, 'earn income' AS keywords
UNION ALL SELECT 20, 'faq', 'Where is the plan built?', 'In Engine under NICI engine / MLM. Open it with them if they are on a plan that includes it.', 'engine'
UNION ALL SELECT 30, 'warning', 'Compliance', 'Network marketing rules and the law on pyramid schemes apply. Stay product-led and transparent.', 'law'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'mlm-plan-design'));

-- guide: Storefront setup
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('storefront-setup', 'Storefront setup', 'storefront', 'Help someone launch their first Sky storefront.', 'store storefront domain design products setup engine', NULL, 'Say: Hello, this is {your name} from Sky Brand. Let us get your store ready. I will ask what you sell and what stops you from starting.', 'Say: Thank you. Your Engine will walk you through the next step; I have noted what you told me.', 'other', 'seller', 'Onboarding desk', '[]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'storefront-setup'), t.* FROM (
SELECT 10 AS sort_order, 'sells' AS q_key, 'What they sell' AS label, 'What will you sell?' AS say, NULL AS help, 'textarea' AS type, NULL AS options, 1 AS required, 'min=3' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'has_products', 'Has products ready', 'Do you have products and photos ready?', NULL, 'yesno', NULL, 1, NULL, NULL
UNION ALL SELECT 30, 'has_gst', 'Has GST', 'Do you have a GST number?', NULL, 'yesno', NULL, 0, NULL, NULL
UNION ALL SELECT 40, 'blocker', 'Biggest blocker', 'What is stopping you from going live?', NULL, 'choice', 'docs|Documents
time|Time
tech|Technology
money|Money
idea|Not sure what to sell', 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'storefront-setup') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'storefront-setup'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'storefront-setup'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'How much does it cost?' AS title, 'Plans start from the price shown on the YOU page. Read the live price there rather than from memory.' AS body, 'price plan' AS keywords
UNION ALL SELECT 20, 'faq', 'Can I use my own domain?', 'Yes - domain is step two of the Engine journey.', 'domain'
UNION ALL SELECT 30, 'objection', 'If they say: I have no time', 'Offer the Sky team to do the set-up with them in short sessions. Ask when a good ten minutes would be.', 'time busy'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'storefront-setup') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'storefront-setup'));

-- guide: Plan upgrade
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('plan-upgrade', 'Plan upgrade', 'plans', 'Help an existing member choose the right plan - without pushing.', 'plan upgrade spark ignite ascend summit titan empire billing', NULL, 'Say: Hello, this is {your name}. Let us see what you need from your plan, and I will only suggest a change if it helps.', 'Say: Thank you. You can change your plan from Engine > Plan & billing at any time.', 'other', 'plan_interest', 'Accounts lead', '[{"q":"issue","op":"eq","v":"refund","note":"Refund requests go to the accounts lead, not the sales desk."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade'), t.* FROM (
SELECT 10 AS sort_order, 'current_plan' AS q_key, 'Current plan' AS label, 'Which plan are you on now?' AS say, NULL AS help, 'choice' AS type, 'spark|Spark
ignite|Ignite
ascend|Ascend
summit|Summit
titan|Titan
empire|Empire
unsure|Not sure' AS options, 1 AS required, NULL AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'need', 'What they want to do', 'What do you want to be able to do that you cannot do now?', NULL, 'textarea', NULL, 1, 'min=3', NULL
UNION ALL SELECT 30, 'issue', 'Reason for the call', 'Is this about a new feature, a limit, or a payment issue?', NULL, 'choice', 'feature|A feature
limit|A limit
payment|A payment issue
refund|A refund', 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'What is in each plan?' AS title, 'Open the plan comparison on the YOU page and read it out; do not quote from memory.' AS body, 'compare' AS keywords
UNION ALL SELECT 20, 'faq', 'Can I downgrade?', 'Check Plan & billing in their Engine and read the current rules.', 'downgrade'
UNION ALL SELECT 30, 'warning', 'Do not', 'Do not promise results from a higher plan.', 'promise'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'plan-upgrade'));

-- guide: Drone delivery (future venture)
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('drone-delivery', 'Drone delivery (future venture)', 'ventures', 'First call for someone interested in drone delivery.', 'drone delivery future venture uav logistics', 'drone-delivery', 'Say: Hello, this is {your name} from Sky Brand. Drone delivery is a concept on our roadmap - I can tell you honestly where it stands and take your details so a specialist can study your routes.', 'Say: Thank you. A specialist will review your routes and message you. Details and pricing are shared once our team approves your request.', 'venture', 'other', 'Ventures desk', '[{"q":"route_km","op":"gte","v":"30","note":"Long routes - flag to the specialist; range may not suit."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 10 AS sort_order, 'what_move' AS q_key, 'What they want to deliver' AS label, 'What would you like to deliver?' AS say, 'Medicines, spares, documents, samples.' AS help, 'text' AS type, NULL AS options, 1 AS required, 'min=3' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'route_km', 'Typical distance (km)', 'How far, roughly, is a typical trip?', NULL, 'number', NULL, 1, 'min=0;max=500', NULL
UNION ALL SELECT 30, 'per_day', 'Parcels per day', 'How many parcels a day would you move on that route?', NULL, 'number', NULL, 0, 'min=0;max=100000', NULL
UNION ALL SELECT 40, 'timeline', 'When', 'When are you hoping to start?', NULL, 'choice', 'now|As soon as possible
q|This quarter
6m|Within 6 months
explore|Just exploring', 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'drone-delivery'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'drone-delivery'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Is it legal?' AS title, 'Drone rules are set by the DGCA and change. We help check what applies; we do not give legal advice.' AS body, 'legal dgca' AS keywords
UNION ALL SELECT 20, 'faq', 'Can you give a price?', 'Details and pricing are shown after our team approves a request. Take the details and send it.', 'price cost'
UNION ALL SELECT 30, 'objection', 'If they say: Is this real or hype?', 'It is a concept on our roadmap. We study routes and prepare a plan - we do not claim a running Sky drone network.', 'real hype'
UNION ALL SELECT 40, 'warning', 'Do not', 'Do not promise delivery dates, weights or savings.', 'promise'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'drone-delivery') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'drone-delivery'));

-- guide: Dark factory (future venture)
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('dark-factory', 'Dark factory (future venture)', 'ventures', 'First call for someone interested in lights-out manufacturing.', 'dark factory automated manufacturing robot cell lights out', 'dark-factory', 'Say: Hello, this is {your name} from Sky Brand. A dark factory is a roadmap idea: one automated cell for one product. I will ask about what you make and a specialist will take it forward.', 'Say: Thank you. A specialist will review your product and message you. Pricing is shared after our team approves the request.', 'venture', 'other', 'Ventures desk', '[{"q":"changes","op":"eq","v":"often","note":"Product changes often - poor fit for full automation; mention partial automation."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'dark-factory'), t.* FROM (
SELECT 10 AS sort_order, 'product' AS q_key, 'What they make' AS label, 'What do you manufacture?' AS say, NULL AS help, 'text' AS type, NULL AS options, 1 AS required, 'min=3' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'volume', 'Monthly volume', 'How many units do you make in a month?', NULL, 'number', NULL, 1, 'min=0;max=100000000', NULL
UNION ALL SELECT 30, 'changes', 'How often the design changes', 'How often does the product design change?', NULL, 'choice', 'never|Almost never
yearly|About yearly
often|Often', 1, NULL, NULL
UNION ALL SELECT 40, 'shifts', 'Current shifts', 'How many shifts do you run?', NULL, 'choice', '1|One
2|Two
3|Three', 0, NULL, NULL
UNION ALL SELECT 50, 'budget', 'Budget band', 'Do you have a budget in mind?', 'Optional.', 'choice', 'lt5|Under 5 lakh
5to10|5 to 10 lakh
10to30|10 to 30 lakh
gt30|Above 30 lakh
unsure|Not sure', 0, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'dark-factory'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'dark-factory'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Will it remove my staff?' AS title, 'People still plan, set up, maintain and inspect. The machines take the repeat work.' AS body, 'staff jobs' AS keywords
UNION ALL SELECT 20, 'faq', 'How much does it cost?', 'Plans are in planning bands shared after our team approves a request. Do not quote numbers.', 'price cost'
UNION ALL SELECT 30, 'objection', 'If they say: My volume is small', 'Say so honestly - small or changing volume may suit partial automation first. A specialist will say.', 'small'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'dark-factory') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'dark-factory'));

-- guide: Automate an existing business
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('automate-old-business', 'Automate an existing business', 'ventures', 'For owners of running businesses who want to modernise.', 'automation old business modernise ai back office process', NULL, 'Say: Hello, this is {your name} from Sky Brand. Tell me about your business and where the daily work eats your time; I will note it and a specialist will follow up.', 'Say: Thank you. You can also fill the longer questionnaire at Automate my business; a specialist reviews it.', 'venture', 'other', 'Automation desk', '[{"q":"staff","op":"gte","v":"100","note":"Large team - senior specialist."}]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'automate-old-business'), t.* FROM (
SELECT 10 AS sort_order, 'business' AS q_key, 'What the business does' AS label, 'What does your business do?' AS say, NULL AS help, 'text' AS type, NULL AS options, 1 AS required, 'min=3' AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'staff', 'Number of people', 'How many people work in the business?', NULL, 'number', NULL, 0, 'min=0;max=100000', NULL
UNION ALL SELECT 30, 'slow', 'Slowest or most repeated work', 'Which job takes the most time every day?', NULL, 'textarea', NULL, 1, 'min=5', NULL
UNION ALL SELECT 40, 'systems', 'Tools used today', 'What do you use today - paper, spreadsheets, software?', NULL, 'choice', 'paper|Paper and WhatsApp
sheet|Spreadsheets
soft|Billing or ERP software', 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'automate-old-business') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'automate-old-business'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'automate-old-business'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Will it replace my people?' AS title, 'It takes repeat work away. People move to checking and customers.' AS body, 'replace' AS keywords
UNION ALL SELECT 20, 'faq', 'Where do I start?', 'One chore, one month, measure the time saved.', 'start'
UNION ALL SELECT 30, 'warning', 'Do not', 'Do not promise savings. Ask them to time the chores first.', 'savings'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'automate-old-business') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'automate-old-business'));

-- guide: Future ventures - general first call
INSERT IGNORE INTO sky_guides (slug, name, category, summary, keywords, venture_slug, intro_script, closing_script, enquiry_category, lead_interest, escalate_team, escalation, status, version) VALUES ('venture-first-call', 'Future ventures - general first call', 'ventures', 'Use when the caller is interested in ventures but has not chosen one.', 'future venture ideas modern business interest', NULL, 'Say: Hello, this is {your name} from Sky Brand. Let me ask what kind of future business excites you, and I will point you to the right page.', 'Say: Thank you. Tell them to visit Future ventures on the site to choose what they care about; pricing is shown after approval.', 'venture', 'other', 'Ventures desk', '[]', 'published', 1);

INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if)
SELECT (SELECT id FROM sky_guides WHERE slug = 'venture-first-call'), t.* FROM (
SELECT 10 AS sort_order, 'interest' AS q_key, 'What interests them' AS label, 'Which of these sounds closest: moving goods, making things, growing food, AI for the office, clean power, or smart shops?' AS say, NULL AS help, 'choice' AS type, 'move|Moving goods
make|Making things
food|Food and farming
ai|AI for the office
power|Clean power
shop|Smart shops' AS options, 1 AS required, NULL AS rule_text, NULL AS show_if
UNION ALL SELECT 20, 'stage', 'Where they are', 'Do you already run a business in that area?', NULL, 'choice', 'running|Yes, running
starting|Planning to start
explore|Just exploring', 1, NULL, NULL
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'venture-first-call') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_questions x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'venture-first-call'));

INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords)
SELECT (SELECT id FROM sky_guides WHERE slug = 'venture-first-call'), t.* FROM (
SELECT 10 AS sort_order, 'faq' AS kind, 'Are these ready today?' AS title, 'Each one is labelled Concept, Roadmap or Available on its page. Read the label to them.' AS body, 'ready' AS keywords
UNION ALL SELECT 20, 'faq', 'Can I see prices?', 'Prices are shared after our team approves a request. This protects serious buyers from misleading numbers.', 'price'
) t WHERE (SELECT id FROM sky_guides WHERE slug = 'venture-first-call') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sky_guide_answers x WHERE x.guide_id = (SELECT id FROM sky_guides WHERE slug = 'venture-first-call'));

INSERT IGNORE INTO sky_automation_questions (sector, grp, q_key, label, help, type, options, show_if, sort_order) VALUES
('','processes','manual_work','Which jobs take most of your team''s day?','Choose all that apply.','multi','orders | Taking and entering orders by hand | 12 | ai-back-office,micro-fulfilment
billing | Billing, invoices and accounts | 10 | ai-back-office
stock | Counting and moving stock | 12 | micro-fulfilment,unmanned-smart-store
delivery | Deliveries and dispatch | 10 | drone-delivery,ev-fleet-operations
customer | Answering customer calls and messages | 10 | ai-customer-care
production | Making or packing the product | 12 | dark-factory,print-on-demand-3d
cold | Keeping goods cold or fresh | 8 | cold-chain-automation
reports | Reports, reminders and follow-ups | 8 | ai-back-office',NULL,10),
('','pain','pain','What hurts most right now?','Choose all that apply.','multi','slow | Things are slow or late | 8 | 
mistakes | Too many mistakes | 8 | 
costs | Costs keep rising | 8 | 
staff | Hard to find or keep staff | 8 | 
growth | Cannot grow past a point | 6 | 
waiting | Customers waiting on us | 6 | ',NULL,20),
('','volume','volume','Roughly how many orders, jobs or customers a day?','A rough guess is fine.','choice','u10 | Under 10 | 2 | 
u50 | 10 to 50 | 6 | 
u200 | 50 to 200 | 10 | 
o200 | More than 200 | 14 | ',NULL,30),
('','systems','systems','What do you use today to run the business?',NULL,'choice','paper | Paper, phone and WhatsApp | 5 | 
sheet | Spreadsheets | 8 | 
soft | Billing or accounting software | 10 | 
erp | ERP or custom software | 12 | ',NULL,40),
('','systems','team','How many people work in the business?',NULL,'choice','t5 | 1 to 5 | 3 | 
t20 | 6 to 20 | 6 | 
t100 | 21 to 100 | 9 | 
t100p | More than 100 | 12 | ',NULL,50),
('','goal','goal','What do you want most from automation?',NULL,'choice','cost | Cut cost | 8 | 
volume | Handle more volume | 10 | 
errors | Fewer mistakes | 8 | 
speed | Faster delivery or service | 8 | 
new | Open a new automated line | 6 | ai-back-office,dark-factory',NULL,60),
('','goal','budget','What range do you have in mind for the first step?','This only helps us route you; it is not a quote.','choice','lt5 | Under 5 lakh | 2 | 
5to10 | 5 to 10 lakh | 6 | 
10to30 | 10 to 30 lakh | 10 | 
gt30 | Above 30 lakh | 12 | 
unsure | Not sure yet | 4 | ',NULL,70),
('','goal','timeline','When would you like to start?',NULL,'choice','now | As soon as possible | 10 | 
q | Within three months | 8 | 
6m | Within six months | 5 | 
explore | Just exploring | 2 | ',NULL,80),
('','goal','notes','Anything else we should know?',NULL,'textarea',NULL,NULL,90),
('retail-ecommerce','processes','channels','Where do you sell?',NULL,'multi','own | Own website or app | 4 | 
market | Marketplaces | 4 | 
wa | WhatsApp or social | 3 | 
shop | A physical shop | 3 | unmanned-smart-store',NULL,110),
('retail-ecommerce','pain','returns','How many orders come back?',NULL,'choice','low | Few | 2 | 
mid | Some | 5 | ai-customer-care
high | Many | 8 | micro-fulfilment',NULL,120),
('manufacturing','processes','qc','How do you check quality?',NULL,'choice','eye | By eye, by hand | 10 | dark-factory
gauge | Gauges and samples | 7 | dark-factory
auto | Some automatic checks | 4 | ',NULL,110),
('manufacturing','volume','shifts','How many shifts do you run?',NULL,'choice','s1 | One | 4 | 
s2 | Two | 8 | dark-factory
s3 | Three | 12 | dark-factory',NULL,120),
('food-restaurants','processes','kitchen_type','What kind of kitchen is it?',NULL,'choice','dine | Dine-in restaurant | 4 | 
cloud | Delivery-only | 10 | automated-cloud-kitchen
cater | Catering | 6 | ',NULL,110),
('food-restaurants','pain','peak','What goes wrong at peak time?',NULL,'choice','orders | Orders get mixed up | 8 | automated-cloud-kitchen,ai-back-office
waste | Ingredients get wasted | 8 | automated-cloud-kitchen
none | Nothing much | 1 | ',NULL,120),
('logistics','processes','deliveries_day','How many deliveries a day?',NULL,'choice','d20 | Under 20 | 3 | 
d100 | 20 to 100 | 8 | ev-fleet-operations
d100p | Over 100 | 12 | ev-fleet-operations,micro-fulfilment',NULL,110),
('logistics','processes','cold_needed','Do any goods need to stay cold?',NULL,'choice','yes | Yes | 8 | cold-chain-automation
no | No | 0 | ',NULL,120),
('logistics','processes','cold_load','How do you track temperature now?','Shown only if goods must stay cold.','choice','none | We do not | 10 | cold-chain-automation
manual | A person writes it down | 8 | cold-chain-automation
sensor | Sensors already | 3 | ','cold_needed=yes',130),
('agriculture','processes','farm_type','What do you grow or raise?',NULL,'choice','veg | Vegetables and greens | 8 | vertical-farm
field | Field crops | 3 | 
dairy | Dairy or poultry | 4 | cold-chain-automation',NULL,110),
('pharmacy-healthcare','processes','cold_meds','Do you store medicines or samples that must stay cold?',NULL,'choice','yes | Yes | 8 | cold-chain-automation
no | No | 0 | ',NULL,110),
('professional-services','processes','docs_volume','How many documents or filings a month?',NULL,'choice','f20 | Under 20 | 3 | 
f100 | 20 to 100 | 8 | ai-back-office
f100p | More than 100 | 12 | ai-back-office',NULL,110),
('finance-billing','processes','docs_volume','How many documents or filings a month?',NULL,'choice','f20 | Under 20 | 3 | 
f100 | 20 to 100 | 8 | ai-back-office
f100p | More than 100 | 12 | ai-back-office',NULL,110),
('tax-legal','processes','docs_volume','How many documents or filings a month?',NULL,'choice','f20 | Under 20 | 3 | 
f100 | 20 to 100 | 8 | ai-back-office
f100p | More than 100 | 12 | ai-back-office',NULL,110);

INSERT INTO sky_automation_routes (name, team_key, team_label, sectors, min_score, pro_offer, note, sort_order)
SELECT * FROM (
SELECT 'Strong fit - senior specialist' AS c0, 'senior' AS c1, 'Senior automation specialist' AS c2, '' AS c3, 70 AS c4, 0 AS c5, 'Any sector with a high score gets a senior review first.' AS c6, 1 AS c7
UNION ALL SELECT 'Factory and food processing', 'factory_auto', 'Factory automation team', 'manufacturing,food-processing', 0, 0, 'Dark-factory and print-on-demand cells.', 2
UNION ALL SELECT 'Logistics, fleets and cold chain', 'logistics_auto', 'Logistics automation team', 'logistics,ev-mobility,automobile,agriculture,pharmacy-healthcare', 0, 0, 'Fleets, cold chains, warehousing and drone studies.', 3
UNION ALL SELECT 'Back-office and AI', 'ai_backoffice', 'Back-office and AI team', 'professional-services,finance-billing,tax-legal,software-apps,education,marketing,insurance-finance', 0, 1, 'Also offered (anonymised) to professional partners.', 4
UNION ALL SELECT 'Retail and food', 'retail_auto', 'Retail and kitchen automation team', 'retail-ecommerce,b2b-wholesale,food-restaurants,fashion,home-living', 0, 0, 'Micro-fulfilment, kitchens and smart stores.', 5
UNION ALL SELECT 'General automation desk', 'general', 'General automation desk', '', 0, 0, 'Everything else.', 9
) t WHERE NOT EXISTS (SELECT 1 FROM sky_automation_routes);
