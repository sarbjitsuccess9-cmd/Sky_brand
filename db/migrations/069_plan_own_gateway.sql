-- Plan comparison row "Your own payment gateway": Summit and above (Spark/Ignite/Ascend use Sky's checkout or cash on delivery).
UPDATE sky_plan_details SET matrix = JSON_SET(matrix, '$.ownGateway', 'Sky checkout / COD') WHERE plan_id IN ('spark', 'ignite', 'ascend') AND JSON_VALID(matrix);
UPDATE sky_plan_details SET matrix = JSON_SET(matrix, '$.ownGateway', 'Razorpay · Cashfree · Paytm') WHERE plan_id IN ('summit', 'titan', 'empire') AND JSON_VALID(matrix);
