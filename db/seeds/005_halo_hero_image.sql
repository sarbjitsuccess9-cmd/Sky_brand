-- Halo Decor sells lamps: use the walnut lamp shot as its storefront hero (the pedestal banner is a sneaker).
UPDATE user_websites
SET settings = JSON_SET(settings, '$.heroImage', '/media/products/p-desk-lamp.jpg')
WHERE subdomain = 'halo-decor' AND JSON_VALID(settings);
