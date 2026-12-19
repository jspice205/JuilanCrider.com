# Google Ads plan (Dec 19, 2026)

Julián: "do whatever you think needs to be done to better my Google ads." Adspirer (the connector Claude uses to read and change
the account) is on its free plan: 15 calls a month, used up until Jan 9, 2027. So the account itself is reviewed on Jan 9; this
is the plan to apply then. Nothing spends money without a cost estimate and his yes (spending rule).

## Done now (site side)
- Every lead that started from an ad is now labeled. A Google Ads click (gclid, auto-tagging) or an ad link with utm_medium
  cpc/paid is remembered 90 days; forms and bookings carry "Ad: google · <campaign> · <keyword>"; Follow Up Boss gets source
  "Google Ads" + tags Google Ads, Paid Ad. This is how we know cost per lead from real people, not just Google's count.
- Google Analytics already fires `generate_lead` on every form (loads only after the visitor accepts cookies, so Google's count
  runs low; Follow Up Boss is the true count).

## Jan 9 checklist (Claude, via Adspirer)
1. Read both accounts (6446620366 active, 2945379870): campaigns, spend, search terms, conversions for 90 days.
2. Pause anything spending with no leads; add the negative keywords below; keep what produces leads.
3. Conversions: import GA4 `generate_lead` as the primary conversion (Google Ads > Goals > Conversions > New > Import > GA4).
   Auto-tagging on (Admin > Account settings > Auto-tagging).
4. Turn off Search Partners and Display on the Search campaign (cheap clicks, few buyers).

## Campaign shape (Search only, small, measured)
- Housing rules: Google's housing policy blocks targeting by age, gender, parental/marital status and ZIP code. Target by
  what people search, not who they are. Fair Housing wording in ads.
- Location: Relocation = a separate campaign targeting the United States minus Nevada ("Presence": people located there);
  Luxury local = Las Vegas + Henderson ("Presence or interest", so out-of-state searchers for these areas count too). Ad groups:
  - Relocation (people outside Nevada): moving to Las Vegas, moving to Henderson NV, relocating to Las Vegas, Las Vegas realtor
    for relocation, best neighborhoods in Henderson. Landing: juliancrider.com/?relocate (or ?quiz).
  - Luxury local: luxury homes Henderson, guard gated communities Las Vegas, Lake Las Vegas homes for sale, The Ridges homes,
    MacDonald Highlands homes, Anthem Country Club homes. Landing: juliancrider.com/?book.
  - Sellers (later): what is my home worth Henderson, sell my house Las Vegas realtor. Landing: ?value.
- Match types: phrase and exact only (no broad match until there are 30+ conversions).
- Bidding: Maximize clicks with a max CPC cap for the first 2-4 weeks, then Maximize conversions once leads come in.
- Budget: start small (for example $15-20/day) for 30 days, judged on cost per lead and replies, not clicks. His yes first.
- Ad schedule: 6am-10pm Pacific (leads get an answer the same day).

## Negative keywords (account level)
rent, rental, rentals, apartment, apartments, lease, room, roommate, jobs, job, career, salary, license, course, school, exam,
classes, free, cheap, foreclosure, auction, hud, section 8, low income, mobile home, manufactured, timeshare, hotel, airbnb,
zillow, redfin, realtor.com, trulia, homes.com, craigslist, cash for houses, we buy houses, sell house fast, diy, fsbo,
salary, commission, how to become, reddit

## Ad copy rules
- Facts only (no invented stats, "#1", or guaranteed results); Boeckle & Co. named; no phone number in Google Business posts.
- Lead with what they get: a relocation plan, community shortlist, private search, a call to set it up.
- Sitelinks: Moving to Vegas (?relocate), Book a free call (?book), Home value (?value), Neighborhoods (?relocate).
