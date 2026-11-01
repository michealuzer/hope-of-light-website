UPDATE campaigns
SET title = 'Help for Medical Treatment',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE slug = 'desperate-call-for-hope';
