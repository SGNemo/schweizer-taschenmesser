**English** | [Deutsch](module-profiles.de.md)

# Module profiles

Short portraits of modules that the [module overview](modules.md) lists in one line. Each says what the module is for, where the main things are, and what leaves your device (usually nothing). Turn modules on and off in the module library.

## Pantry

What is in the fridge, the freezer and the cupboard, with quantity, unit and an optional **best-before date**. Off by default.

- The page filters **All**, **Expiring soon** and **Restock**. **Add pantry item**, or **Scan** a barcode with the camera (or type the number).
- Give an item a “Restock at” count and it lands on the shopping list when it runs low; **Add to shopping list** sends what you pick. This needs the **Lists** module.
- Best-before dates show up in the calendar and as a reminder (default: 1 day before, at 18:00); “expiring soon” starts 3 days before. All adjustable in the module’s settings.
- Nothing goes online.

## Routines

Recurring sequences of steps to tick off – morning, evening, weekly clean, weekly shop – with no backlog that piles up. On for new installations.

- **Add routine**, or **Start from** a template. Set how often (every day, certain days, weekly, every two weeks, monthly), the time of day, the steps, the room and who takes turns (plain names).
- **Due** shows what is up today, **All by room** the rest. **Start** walks through the steps; **Later** puts it off without a mark against you.
- A routine can appear in the [planner](modules.md) and remind you (quiet hours apply). Goals to count (“8 glasses”) belong to **Habits**.
- Nothing goes online.

## Feeds

The news, blogs and podcasts you follow, in one place. Off by default.

- **Add feed:** search, paste an address, or pick from the **starter catalogue** (German or English; news, tech, science, sport, gaming, regional). Sort feeds into groups; **Export as OPML** takes them elsewhere ([import from another app](modules.md)).
- Feeds load **only when you ask**: opening a feed, **Refresh**, or **Preview** while adding. Never in the background, and nothing is stored but the list of feeds; headlines live in memory.
- **Save to list** sends an article link to **Saved**.
- In the Windows and Android apps the app asks the feed host directly; in a browser the request goes through your own [sync server](sync.md), and without one Feeds says it needs the app or a server.

## Fitness (in progress)

A rough log of training (exercises, sets, repetitions, kilograms) and food (kilocalories). Off by default; not a coach.

- Tabs **Training**, **Food** (hidden if you turn calorie tracking off), **Week**, **Exercises**. **Add session** or **Start a session** for a live view with a rest timer between sets (default 90 s, quiet end, 0 = no timer).
- **Training plan** puts sessions on weekdays, with presets; planned sessions show in the planner and the calendar. **Daily goal** estimates a kilocalorie goal; it is not saved unless you set one.
- Quick capture understands “workout bench press 3×8 60” and “kcal 650 kebab”.
- Nothing goes online.

## Clock (in progress)

The time elsewhere: add places and always see their time, the time difference and whether it is night, morning, day or evening there. Off by default.

- **Add place** searches a built-in list of cities and time zones, offline. Per place: edit, move, remove, “Remind at …”, and that place’s working hours.
- **Plan** finds hours that fit everywhere (your working hours default to 9–17) and creates a calendar event. **Timer** opens the timer from Tools.
- Optional **Show weather at places** (off): sends each place’s position rounded to about 10 km, never the name, to open-meteo.com, at most once an hour per place and only while the clock page is open. It also needs “Weather on the Overview” switched on under *Settings → Connections → Weather*.

## Weather

A page for the weather at your place: now, the next hours, seven days, air and pollen, moon and sky events, a weekend row and a “Rain in the next two hours” card. On by default, but it asks for nothing until you choose a place.

- Place and switches are under *Settings → Connections → Weather*: “Weather on the Overview”, “Official warnings (Germany)”, “Moon and sky events” and the picture in the head (with motion, still or plain). **Add place** keeps up to four more places as chips.
- Module setting “Notify about severe weather” (off): one notice for storm, heavy rain, ice, heat or frost at your main place – computed from the forecast, **not** an official warning; works while the app runs.
- What leaves the device is listed in [Privacy and security](security.md): open-meteo.com (place name when you search, then the rounded position, about every 30 minutes while the Overview or the weather page is open), the German weather service for official warnings (only if your place is in Germany), and one general NOAA file for the aurora (no place sent).

## Browser (in progress, Windows and Android apps)

A simple browser with tabs, bookmarks and a private mode. It is not meant for online banking – use your system browser for that. Off by default.

- **Windows app:** built-in browser with tabs, a **Private** tab, **Reader mode**, history, zoom and an ad and tracker blocker (on; pause it per site or add rules). The start page shows bookmarks and recent pages. **Save to Saved**, **Save as note**, **Open in system browser**.
- **Android app:** addresses open in the device browser; Nemo keeps only bookmarks and history.
- Settings: search engine (DuckDuckGo by default; Startpage, Brave Search, Ecosia or your own), save history (on), warn before unencrypted HTTP pages (on), preview pictures for tabs (off). **Delete browser data** removes cookies, cache, site data and preview pictures and closes all tabs; bookmarks and history stay.
- Bookmarks, history and previews stay on this device and are not synced. Browsing contacts the sites you visit; Reader mode loads the page once more without login or cookies. A file a page offers can go to **Downloads**.

## Downloads and torrent (Windows app)

A download manager: progress, pause and resume, speed limit and checksum check. It saves only into folders you pick and never opens anything by itself. On for new installations of the Windows app.

- **Add a download:** address, folder, optional SHA-256 or SHA-512 checksum. Sections **Arriving**, **Did not arrive**, **Arrived**; filter by **From the web** and **From the phone** (files that came through [Device drop](exchange.md)). Per file: **Show in folder**, **Compare checksum**, **To Documents**, remove from the list or delete with the file. Addresses in your home network or on this PC are refused.
- **BitTorrent on this PC** is **off by default**, a switch on the Downloads page that applies to this PC only and is not synced. A notice comes first: while it is on, you upload as you download, and other users of the torrent network see your IP address and what you load. Nemo searches for nothing and recommends no sites; you add magnet links or `.torrent` files you already have.
- Limits for speed and upload; “stop sharing at this ratio” (1 by default) or after a time.
- “Show IP address” asks api.ipify.org, only when you click it.

## Device status

One page about **this device**: backup, sync, storage and updates, with a fact sheet. On for new installations. It changes nothing; every line leads to the setting.

- The top figure counts the lines that **need a look**. Cards for **Backup** (including the next backup), **Sync** (including the home network), **Storage** and **App**. **Download backup** gives you the backup file.
- **Windows app:** also live readings (processor, memory, network, battery, drives), read every three seconds only while the page is open; you can pause it. A link leads to **This PC** for cleaning up. **Android:** facts about the phone.
- The page sends nothing.

## Subscriptions

Subscriptions and recurring payments: the next charge, the notice period, the monthly and yearly total and the end of a trial. On by default.

- **Add subscription:** price, interval, “Notice period (days before the charge)”, “Trial ends on”, type of service, paid with. The list sorts by **Due**, **Per year** or **Name**; the **Overview** tab shows totals, **Next 30 days** what comes up.
- **Cancel …** guides you through ending one; **Pause**, **Mark as hardly used**, and the price history. A price rise is announced once.
- Reminders before the notice period ends and before a trial ends (3 days by default, 09:00) come as notifications; deadlines also show in the planner and calendar.
- **Finances** counts subscriptions in “Still to come”, and can book the charges as expenses (setting “Book subscription charges as expenses”, off by default). A bank-file import can offer “Take it over in the subscription?”.
- Nothing goes online.

## Invoices

Open invoices with payee, amount, due date and reference. On by default; needs **Finances**.

- Tabs **Open**, **Paid**, **All**, **Overview** (past due, paid per month and per payee), with search and select-several. **Add invoice**, optionally repeating monthly, quarterly or yearly.
- **Mark as paid** (part payments are possible) books the expense in Finances – unless a matching booking is already there. Setting “Book a paid invoice as an expense” (on).
- IBAN and BIC with **Copy payment details**; **Attach a PDF or photo** – the file stays on this device. A mail you found an invoice in can be opened again from the invoice.
- Reminder before the due date (default 2 days, 09:00); open invoices show in the planner as “Pay …” and in the calendar.
- Nothing goes online.
