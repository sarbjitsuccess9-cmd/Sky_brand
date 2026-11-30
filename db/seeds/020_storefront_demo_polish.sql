-- Demo storefront polish: Halo Decor (a lighting brand) opens on its own walnut lamp instead of the generic plinth shot.
UPDATE user_websites
SET settings = JSON_SET(settings, '$.heroImage', '/media/products/p-desk-lamp.jpg')
WHERE subdomain = 'halo-decor' AND JSON_VALID(settings);
