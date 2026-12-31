# My Sports Year: implementation plan

## Context

A mobile web app that turns a person's Strava year into an interactive recap they can export as a video. It has two modes:

- **Individual:** connect Strava, tap through your year, export a video.
- **Team (party):** friends join with a code or link. The host starts, which unlocks a joint recap that everyone plays on their own phone at their own pace.

It is for a group of friends (10 people at most), not a public launch. The project folder is empty, so everything is built from scratch.

### Strava constraints that shape the design

| Rule | Effect on the app |
|---|---|
| 10 connected athletes without a review | Party maximum is 10, including you. Login needs an invite or party link, so strangers can't use up slots |
| Unclear whether one user's data can be shown to others (Policy 2.3 against 6.1 and 5.13) | Explicit consent before joining a party, and leaving removes your data. **Some risk remains: Strava could object and revoke access** |
| Data cached for 7 days at most | Imported activities are deleted within 2 days and fetched again when the recap is opened. A team recap is deleted as soon as any copy behind it is deleted or replaced (D28). The party, members and consent stay, and the recap is rebuilt from Strava when a member next opens it |
| Deletions reflected within 48 hours | Strava webhook triggers a re-import or deletion |
| No use of Strava data with AI | Recap text comes from templates. Development uses made-up data, never real Strava responses |
| Branding | Strava's own "Connect with Strava" button and "Powered by Strava" logo files, unchanged and never animated, less prominent than the app name. On every slide, so also in every video. No "Strava" in the app name, no imitation of its look |
| Garmin credit (Policy 4.4) | When a Garmin device recorded any activity, every slide has a small footer (D30) saying "Garmin [model]", or "Includes data from…" when it is one of several sources |
| Consent and contact (Policy 2.1, 2.4, 7.3) | The landing page lists what is read, how long it is kept and how to delete it before connecting. There is a privacy page with a contact, a "View on Strava" link, and a written confirmation after deletion |

### What you need to do

1. Have a paid Strava subscription, which is required to create an API app.
2. Create the app in Strava's API settings and raise its capacity from 1 to 10.
3. Create free Vercel and Supabase projects and add the keys I list in `.env.example`.
4. Recommended: email developers@strava.com to ask whether consent-based sharing between up to 10 friends is allowed.

## What gets built

### Individual recap
- Covers one full calendar year, 1 January to 31 December, set by a single `RECAP_YEAR` setting (2026 now, changed once for next year). There is no year picker, and no year is hard-coded in slides or stats.
- If someone opens it before the year ends, it is labelled "so far". Data is re-imported when a recap is opened after 31 December and when a host starts a party, so late activities aren't missed.
- Slides:
  1. Intro
  2. Totals: activities, time, distance, climbing
  3. Sport breakdown
  4. Year calendar, active days and longest streak
  5. Biggest month
  6. Favourite day and time
  7. Biggest activity
  8. Most kudos
  9. Places map
  10. Type of athlete
  11. Summary

  Added later (D22 to D25): comparisons after the totals; extremes, best times and races before the biggest activity.
- Slides without data are skipped, for example the map when nothing has GPS.
- Tap to move forward or back, hold to pause, tap chart items for details. Switch between km and miles.

### Places map
- A plain world map with no streets or labels, drawn from bundled shapes, so no map provider is involved.
- Start points are grouped within 50 km. Any group visited over more than two weeks counts as a usual place and is **never marked**. If there is no such place, no trips are shown, because home can't be told from away. This also means a stay of more than two weeks isn't highlighted.
- Activities more than 100 km from every usual place are grouped into trips. The map shows up to 8 (see D24). The 3 furthest get their own slide, with the route as a line, 200 m trimmed off each end, and the place as the title.
- Place names come from a bundled GeoNames city list, so coordinates are never sent to another service.
- Virtual activities are excluded, because Zwift reports fake locations.

### Party
1. The host creates a party and gets a 6-character code, a link and a share button.
2. Friends open the link, connect Strava and see a consent screen. It lists what is shared and says **any member can export and post the team video**.
3. The lobby shows each person as importing, ready or failed. The host can remove people.
4. The host can start with 2 or more ready, after a warning if someone isn't. Joining then closes, and the host can reopen the lobby.
5. Every phone unlocks the recap within a few seconds.
6. Anyone can leave at any time. Their data is removed and the recap is rebuilt.
7. The host can delete the party for everyone. If the host leaves, the member who joined earliest becomes host.

Team slides:
- Line-up, with race bibs instead of profile photos, which could block video export
- Team hours, activities, distance and climbing
- Hours each person added, in line-up order, as one bar that each person continues
- Hours in every sport
- Distance in each sport that 2 or more people do, with what each person added
- Side by side: races and activities that 2 or more people did together, and how many had the whole team (D34)
- Best team time at each running distance, with who ran it
- Fun awards: everyone gets at least one positive award (Early Bird, Weekend Warrior, Globetrotter, Sole Specialist and so on), and some also get a teasing one such as "Sofa Specialist"
- Inseparable: the pair with the most outings together
- Team places map
- **It all adds up:** joint totals, plus one 100% stacked bar per category showing who contributed what. Segments carry bib numbers, because ten people can't have ten tellable-apart colours. Tap a segment or a name for exact values.
- **Final screen:** "Are we ready for [next year]?"

There are no leaderboards, ranks or winners (D33).

### What counts (individual and party)
- **Outdoor rides:** ranked by distance.
- **Virtual and indoor trainer rides:** a separate "Indoor cycling" sport ranked by **time only**. Their distance and climbing are left out of every total. Virtual runs follow the same rule.
- **E-bike rides:** a separate sport, not counted for climbing. Downhill skiing and snowboarding climbing is left out too, because lifts do the work.
- **Manual entries:** count.
- **Same workout recorded twice:** when one person's recordings overlap by 80% or more, only the longer one counts.
- A "How we count" note explains why totals can differ from Strava.

### Video export
- **Main button:** automatic highlight of about 30 seconds, using a fixed set of positive slides. Team videos run up to about 50 seconds.
- **Secondary option:** pick slides, 4 seconds each, with no limit (D35).
- **Team videos are kinder than the app**, whichever option is used: teasing awards are left out.
- 1080×1920 H.264 MP4 at 30 fps, made on the phone and never uploaded.
- Sharing needs a second tap after rendering, because browsers block the share menu after a long wait. There is always a Save option.
- If a phone can't encode video, it offers the slides as images.
- No soundtrack. Users add music in Instagram or TikTok, which avoids licensing problems.

### Look
Race poster: huge condensed numbers, a flat bold colour per slide, race-bib and finish-line details. It avoids Strava's orange and respects reduced-motion settings.

### Language
- Portuguese (Portugal) for visitors in Portugal, English everywhere else, based on the country Vercel reports for each request. In local development, the browser language decides.
- Stats and saved recaps hold facts only, never sentences, so each party member reads the same recap in their own language. All wording lives in `src/lib/i18n.ts`.

## Technical design

**Stack:** Next.js (App Router, TypeScript), Tailwind, Supabase Postgres, Vercel, Mediabunny (MP4 export), d3-geo with world-atlas, Vitest, Playwright.

**Key decision: one renderer.** Each slide is a pure function, `draw(ctx, data, t)`, on a canvas. The on-screen player and the video exporter use the same function, so they look the same apart from the deliberate team video differences above. Buttons and tap areas are HTML on top, and each slide has a text version for screen readers.

```
Strava API → normalise → imports (2 days) → stats functions → recap JSON → slides → player / MP4
```

| Path | Purpose |
|---|---|
| `src/lib/strava/` | OAuth, API client (base URL in config, as Strava plans to change it), normalising, sport groups |
| `src/lib/stats/` | Pure functions: `individual`, `party`, `awards`, `places` |
| `src/lib/recap/` | Slide types, theme, `slides/*`, player |
| `src/lib/video/export.ts` | Highlight and picked-slides export |
| `src/lib/fixtures/` | Generator for made-up athletes |
| `src/app/` | `/`, `/recap`, `/party/new`, `/party/[code]`, `/demo`, `/privacy` |
| `src/app/api/` | `auth/strava`, `import`, `parties`, `me`, `strava/webhook/[secret]`, `cron/purge` |
| `supabase/migrations/` | Database schema |

**Tables**
- `users`: athlete ID, name, surname, encrypted tokens, units
- `imports`: user, year, minimal activity fields, `expires_at`
- `parties`: code, host, year, status, recap JSON, `recap_expires_at` (only the recap is cleared)
- `party_members`: bib number, consent time, import status
- `rate_limits`

**Import:** `GET /athlete/activities` at 200 per page, usually 1 to 5 calls per person. The date range is padded by a day and then filtered by local date, so New Year activities land in the right year. Route lines are kept only for trips.

**Lobby:** phones poll every 2 to 3 seconds. Own-pace playback doesn't need a realtime service.

### Security and privacy
- Strava scope is `read,activity:read_all`, so "Only me" activities are included. If someone unticks that permission on Strava's screen, the app still works with their visible activities only.
- "Only me" activities **count** in totals, active days, streaks and contribution shares. They are **never highlighted**: not in biggest activity, most kudos, the map, the "Inseparable" pair or time-of-day awards, and their names are never stored. If all of someone's activities in a sport are private, it shows as "Other". The consent screen explains this.
- Tokens are encrypted with AES-256-GCM. Sessions use HttpOnly, Secure cookies, and the OAuth `state` value is checked.
- Row-level security is on with no public policies. Only the server reads the database, and it checks membership on every party request.
- Join, login and import endpoints are rate limited.
- "Delete my data" revokes Strava access and deletes everything. A daily job purges expired data and accounts unused for 90 days, and should also stop Supabase pausing.
- Webhook calls use a secret URL, because Strava doesn't sign them. The daily job creates the subscription and replaces it if the URL changes. Any change on Strava deletes our copy; removing the app there deletes the person.
- New people need an invite link, shown at the end of every recap, because Strava allows 10 people in total. Only the very first login works without one.
- Routes near usual places are dropped before saving. Titles and places of "Only me" activities are never saved.
- The database is reached directly with `POSTGRES_URL`, which the Supabase integration adds to Vercel.

### Failure cases

| Case | Behaviour |
|---|---|
| Strava's athlete limit is reached | Clear "group is full" message |
| Login loses its cookie in an in-app browser | "Open in Safari or Chrome" screen that keeps the party code |
| Strava is down or rate limited | Import shows as failed with a retry, and the host can start without that person |
| No activities that year | Friendly empty recap. In a party they still get an award |
| Party opened after its recap was deleted | "Lining everyone up" screen, then the rebuilt recap. The party keeps its original year even after `RECAP_YEAR` changes |
| A member revoked access before a refresh | Recap is rebuilt without them, with a short notice |
| Phone locks during export | Keeps the screen awake, and restarts if interrupted |

## Dependency Graph & Implementation Order

```
1 Setup → 2 Video test → 4 Slides and player → 5 Export ─┐
       └→ 3 Stats ─────→ 4                               ├→ 8 Polish and launch
       └→ 6 Strava login and import → 7 Party ───────────┘
```

1. **Setup:** git, Next.js, tests, made-up athletes. Save this plan as `spec-sports-year-recap.md`.
2. **Video test, the biggest technical risk:** export one animated slide on a real iPhone and Android phone. Uses the Vercel deployment, because video encoding needs HTTPS. If it fails, revisit the export approach before building more.
3. **Stats:** individual, places, party and awards, written test-first.
4. **Slides and player:** theme and all slides, viewable at `/demo` without Strava.
5. **Export:** highlight, slide picker, sharing, image fallback.
6. **Strava:** login, import, individual recap with real data, webhook, deletion, purge job.
7. **Party:** create, join, consent, lobby, start, leave, team recap.
8. **Polish and launch:** failure screens, accessibility, privacy page, branding check, production deploy.

Steps 1 to 5 don't need Strava or Supabase.

## Verification

- **Unit tests:** private activities counted but never highlighted, indoor cycling left out of distance and climbing, duplicate recordings, no teasing awards in export data, streaks, New Year boundaries, sport groups, usual places and trips, virtual activities, ties, at least one award each, contribution shares adding up to 100%.
- **Browser tests (Playwright, mobile size, fake Strava server):** individual flow, and a party with 3 sessions: join, consent, start, everyone unlocks, one leaves, recap rebuilds. Also check that non-members can't read a party.
- **Export:** check duration, size and codec of the MP4, then play it on a real iPhone and Android phone and post it to Instagram as a draft.
- **Privacy:** confirm usual places never appear in recap data, expired rows are purged, and "Delete my data" leaves nothing behind.
- **Final check:** you and at least one friend run a real party on the live site and compare the totals with Strava.

## Not included

Native app, public launch, synchronised playback, overall winner, music, profile photos, AI-written text, comparison with previous years, languages other than English and Portuguese, a manual language switch.

## Decisions Log

| ID | Topic | Decision | Rationale | Source | Date |
|---|---|---|---|---|---|
| D1 | Audience | Friends only, 10 at most | Avoids Strava review and scaling work | Interview | 2026-12-29 |
| D2 | Data sharing | Strava login with explicit party consent | Strava's rules are unclear; the remaining risk is stated above | Interview | 2026-12-29 |
| D3 | Platform | Mobile web app | Friends join from a link with nothing to install | Interview | 2026-12-29 |
| D4 | Party playback | Host unlocks, everyone plays at their own pace | User preferred this to live sync; spoilers accepted | Interview | 2026-12-29 |
| D5 | Competition | Leaderboards, sport champions and awards, no overall winner | User wants a joint final screen with contributions | Interview | 2026-12-29 |
| D6 | Video | Automatic highlight, slide picking as secondary | One tap by default, control when wanted | Interview | 2026-12-29 |
| D7 | Location | Unlabelled world map highlighting far-away trips | Shows travel without revealing home | Interview | 2026-12-29 |
| D8 | Hosting | Next.js, Vercel, Supabase | Well documented, fits free tiers | Interview | 2026-12-29 |
| D9 | Style | Race poster | Readable on phones and stands out in feeds | Interview | 2026-12-29 |
| D10 | Year and timing | Full calendar year from one setting, 2026 first; full scope with no fixed deadline | Reusable next year by changing one value | Interview | 2026-12-29 |
| D11 | Group size | 10 or fewer in total, across all parties | Fits Strava's limit without review | Interview | 2026-12-29 |
| D12 | Private activities | Counted in stats, never highlighted | Complete totals without exposing hidden activities | Interview | 2026-12-29 |
| D13 | After 6 days | Activity data is deleted, party stays, recap is rebuilt when a member opens it | Keeps links alive within Strava's 7-day limit | Interview | 2026-12-29 |
| D14 | Virtual rides | Separate type ranked by time; only outdoor rides count distance | Simulated distance isn't comparable | Interview | 2026-12-29 |
| D15 | E-bikes, manual entries, duplicates | Separate sport; counted and labelled; longer recording kept | Recommended defaults; user's answer covered rides only, so not explicitly confirmed | Interview | 2026-12-29 |
| D16 | Tone | Teasing in the app, only top 3 and positive awards in videos | Banter between friends without public mockery | Interview | 2026-12-29 |
| D17 | Host powers | Remove, reopen, delete; host role passes on if they leave | Default chosen without asking | Interview | 2026-12-29 |
| D18 | Language | Portuguese in Portugal, English elsewhere, chosen by location | User request | Interview | 2026-12-29 |
| D19 | Hosting region | Paris for Vercel (`cdg1`), and for Supabase when it is created | User wants a European region; Paris is close to Portugal and offered by both | Interview | 2026-12-29 |
| D20 | Copies of activities | Deleted within 2 days instead of 6, and fetched again when needed | Meets Strava's 48-hour rule for deletions even if a notification is lost; nothing changes for people using the app | Implementation | 2026-12-29 |
| D21 | Who can connect | Invite link from anyone already in | Strangers could otherwise take the 10 places | Implementation | 2026-12-29 |
| D22 | Best times | Fastest 10 km, half, marathon and 50 km of the year, read from at most 12 runs per person | Strava only gives these one activity at a time and limits requests; a fast stretch inside a long slow run can be missed | User request | 2026-12-29 |
| D23 | Races | Anything marked as a race on Strava, listed with its elapsed time | User request; the markers 1 and 11 are undocumented, so check against real data | User request | 2026-12-29 |
| D24 | Places map | Starts with the world, zooms to where most places are, names on the pins, thin borders; places outside the view become arrows at the edge. Slides for the 3 furthest trips | A single far trip would otherwise stop the zoom | User request | 2026-12-29 |
| D25 | Fun slides | Comparisons, extremes and a type of athlete. No heart rate or calories | Heart rate is health data and calories cost one request per activity | Interview | 2026-12-29 |
| D26 | Team | A leaderboard per running distance when 2 or more people have a time, and an award for most races | User request | Interview | 2026-12-29 |
| D27 | Finding races | Race marker or a `Race` or `Competition` tag. All of them are listed, 7 per slide. Of two recordings of the same race, the marked one is kept. "Only you" races stay hidden (D12) | User reported missing races: the list stopped at 6 and dropped marked duplicates | User request | 2026-12-29 |
| D28 | Life of a team recap | Deleted by the database whenever a member leaves or their copy is deleted or replaced, then rebuilt on the next visit. Replaces the 6 days in D13 | No path can forget to do it, and it never outlives the data behind it | Implementation | 2026-12-29 |
| D29 | What the team receives | Bib numbers, names and results. No Strava ids, routes or activity titles. The host is whoever joined first. An open team's code also works as an invite to the app | Every member's phone receives the whole recap | Implementation | 2026-12-29 |
| D30 | Garmin credit | Small text in a footer under the content | User request; Garmin allows a header or footer for combined data and asks that it is visible in every image, but not hidden in a footnote | User request | 2026-12-29 |
| D31 | Best times | Each one shows the name of the activity it comes from, in the individual recap only | User request; titles aren't shared with the team (D29) | User request | 2026-12-29 |
| D32 | Same first name in a team | Letters of the surname are added until the names differ, or the bib number when the whole name is the same. The surname is stored for this only | User request | User request | 2026-12-29 |
| D33 | Team tone | Sums instead of rankings: no leaderboards, no top 3. What each person added is shown in line-up order, in the app and in videos. Replaces D5, D26 and the top 3 in D16 | User wants the team recap to be cumulative rather than competitive | User request | 2026-12-31 |
| D34 | Done together | Worked out, not reported by Strava: outings that start within 500 m and overlap for at least half of the shorter one. Two races only need to start within 2 km and overlap. "Only you" and virtual activities have no location, so they never count | User asked to infer it; races have big start areas and waves | User request | 2026-12-31 |
| D35 | Video length | No limit. Choosing slides starts with all of them | User request | User request | 2026-12-31 |
