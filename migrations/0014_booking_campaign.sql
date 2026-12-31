-- Ad campaign name (?utm_campaign) of the link that brought the customer; the source itself is in `referrer` (0005).
-- Names only: click identifiers (fbclid, gclid, ...) are never stored. The Worker keeps working before this is applied.
ALTER TABLE bookings ADD COLUMN campaign TEXT;
