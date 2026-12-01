# WhatsApp integration

Two parts:

1. **Click-to-chat** (website + installable app): a floating WhatsApp button on every page, "Chat on WhatsApp" buttons on the Contact page, country panel and route planner, with messages pre-filled from what the visitor is looking at. Free, no Meta account needed.
2. **Auto-reply bot** (alert server, optional): Meta's official **WhatsApp Business Cloud API**. It answers with a menu (1 Today's market brief, 2 Talk to a person, 3 Business hours), hands over to a person on request, and lets you reply from the private `/inbox` page.

Only official methods are used: `https://wa.me/<number>?text=…` links and Meta's Graph API. Tokens live only on the Cloudflare Worker, never in the website or app.

## Files

| File | What it does |
|---|---|
| `src/whatsapp/config.js` | Number, default message, business hours, reply-time note, pages without the floating button |
| `src/whatsapp/hours.js` | Business-hours check (shared by website and bot) |
| `src/whatsapp/whatsapp.js` | `waLink()`, context-aware messages, anonymous click count |
| `src/whatsapp/WhatsApp.jsx` | `<WhatsAppFloat>`, `<ChatOnWhatsApp>`, `<WhatsAppIconLink>`, `<WhatsAppIcon>` |
| `src/site/SiteLayout.jsx`, `src/App.jsx` | Floating button on the site and the dashboard; dashboard sets the message context |
| `src/site/pages/Contact.jsx`, `src/components/DetailPanel.jsx`, `src/components/RoutePlanner.jsx` | Inline WhatsApp buttons |
| `src/site/pages/InboxWhatsApp.jsx` | `/inbox` → WhatsApp tab: click stats, conversations, reply box |
| `server/src/whatsapp.js` | Webhook (verification + signature check), bot, sending with retries, click counter, inbox data |
| `server/.dev.vars.example`, `.env.example` | Settings templates |
| `.github/workflows/deploy.yml` | Copies the WhatsApp secrets to Cloudflare; passes the number to the build |

## How it behaves

- **Phone browser and installed app:** `wa.me` opens the WhatsApp app with the message ready. **Desktop:** it opens WhatsApp Web or the desktop app. **No WhatsApp installed:** the `wa.me` page explains how to get it or use WhatsApp Web.
- **Context messages:** *"Hi, I have a question about Pakistan on the Global Market Pulse live map."*, *"Hi, I need help with the route Karachi → Dubai (Jebel Ali) (Sea)…"*, a page-specific message on each website page, and *"Hi, I need help with the Weather section…"* elsewhere in the dashboard.
- **Business hours:** Mon–Fri 9:00–18:00 Pakistan time. Outside them, buttons say *"We usually reply within 12 hours"*. Change both in `src/whatsapp/config.js`.
- **Layout:** bottom-right, 56 px tall. In the dashboard, alert toasts sit above it and side panels cover it (they have their own WhatsApp icon). The site has no cookie banner. Hidden on `/inbox`.
- **Click counting:** an anonymous count per button per day on your own server (no cookies, no Google Analytics), shown in `/inbox` → WhatsApp.
- **Bot replies are free:** it only replies to people who wrote first, inside WhatsApp's 24-hour customer-service window. It never starts conversations, so no templates or opt-in list are needed. (Meta does not charge for these replies at the time of writing; check [Meta's pricing page](https://developers.facebook.com/docs/whatsapp/pricing) for your country.)
- **Talk to a person:** the bot goes quiet for that chat for 24 hours, and the chat shows *Waiting for you* in `/inbox`. Your inbox replies keep it with you. *Hand back to the bot*, or the customer typing *menu*, returns it to the bot.
- **Privacy:** conversations are kept for 90 days, then deleted automatically. The privacy section on `/about` says so.

## Setup

### A. Click-to-chat (5 minutes)

Set the number in **one** of these places (international format, digits only, e.g. `923001234567`):

- `src/whatsapp/config.js` → `const NUMBER = '923001234567';`, or
- GitHub → repository **Settings → Secrets and variables → Actions → Variables → New repository variable**: name `WHATSAPP_NUMBER`.

Then push (or re-run the **Deploy** workflow). Until a number is set, every WhatsApp button stays hidden.

### B. Auto-reply bot (Meta WhatsApp Business Cloud API, about 30–60 minutes)

> **Which number?** A number connected to the Cloud API is normally not usable in the regular WhatsApp app at the same time. Either use a **separate number** for the bot (and set the same number for click-to-chat), or connect your existing **WhatsApp Business app** number with Meta's *coexistence* onboarding, if Meta offers it for your number.

1. **Business portfolio.** At [business.facebook.com](https://business.facebook.com) create (or pick) a business portfolio. Business verification is recommended: it raises your messaging limits and lets your display name show.
2. **Meta app.** At [developers.facebook.com](https://developers.facebook.com) → **My Apps → Create app**. Choose the WhatsApp use case (*Connect with customers through WhatsApp*), app type **Business**, and connect it to your business portfolio.
3. **Phone number.** In the app: **WhatsApp → API Setup**. Meta gives you a free test number to try things. To go live: **Add phone number**, enter the display name (*Global Market Pulse*) and verify the number by SMS or call. Copy its **Phone number ID** (a long number shown under the phone number; it is *not* the phone number).
4. **Permanent access token.** In [Business settings](https://business.facebook.com/settings) → **Users → System users → Add** (role: Admin). Then:
   - **Assign assets**: your app (full control) and your WhatsApp account (full control).
   - **Generate new token** for your app, with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`, and expiry **Never**.
   - Copy the token straight into GitHub (step 6). Don't paste it anywhere else.

   The temporary token on the API Setup page expires after 24 hours, so use it only for quick tests.
5. **App secret.** In the app: **App settings → Basic → App secret → Show**.
6. **GitHub secrets.** Repository **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Add four:

   | Name | Value |
   |---|---|
   | `WHATSAPP_TOKEN` | the permanent token (step 4) |
   | `WHATSAPP_PHONE_NUMBER_ID` | the Phone number ID (step 3) |
   | `WHATSAPP_APP_SECRET` | the App secret (step 5) |
   | `WHATSAPP_VERIFY_TOKEN` | a long random string you make up, e.g. from a password generator |

   Then open **Actions → Deploy → Run workflow**. The workflow copies these into Cloudflare Worker secrets. The **server** job's log shows `Set WHATSAPP_…` for each one.
7. **Webhook.** In the Meta app: **WhatsApp → Configuration → Webhook → Edit**:
   - **Callback URL:** `https://gmp-alerts.rameen-malik22.workers.dev/api/whatsapp/webhook`
   - **Verify token:** the same random string as `WHATSAPP_VERIFY_TOKEN`
   - Press **Verify and save** (this only works after step 6 has deployed). Then under **Webhook fields**, **Subscribe** to **messages**.
8. **Go live.** In the app: **App settings → Basic**:
   - **Privacy policy URL:** `https://rondacon22.github.io/global-market-pulse/about/#privacy`
   - Pick a category, then switch **App mode** to **Live**.

   Without this, only the test recipients you added on the API Setup page get replies.

### C. Message templates (only if you later want to message people first)

The bot does not need templates. If you later want to send updates people didn't ask for (e.g. alerts or reminders), each needs:

- an approved **template**: WhatsApp Manager → **Message templates → Create template**, category *Utility*, with variables like `{{1}}`. Approval usually takes minutes to a day.
- the person's recorded **opt-in** ("Receive updates on WhatsApp", stored with a timestamp).

Meta also charges per template message. Ask if you want this added.

## Local testing

```bash
cp server/.dev.vars.example server/.dev.vars   # fill in test values
cd server && npx wrangler dev                  # webhook at http://127.0.0.1:8787/api/whatsapp/webhook
```

To receive real webhooks locally, expose port 8787 with a tunnel and use that URL in step 7. To test with no Meta account at all, set `WHATSAPP_API_BASE` to a local mock server and post webhooks signed with HMAC-SHA256 of the raw body using your test `WHATSAPP_APP_SECRET`.

## Testing checklist

**Website, desktop (Chrome, Edge, Safari, Firefox)**
- [ ] The green button shows bottom-right on Home, Features, Use cases, Insights, About, Contact and 404, and not on `/inbox`.
- [ ] Hover or keyboard focus shows "Chat on WhatsApp" (plus the reply-time note outside hours).
- [ ] Clicking opens WhatsApp Web or the desktop app in a new tab, with the page's message pre-filled.
- [ ] Contact page: the "Prefer WhatsApp?" card works. After sending the form, "Follow up on WhatsApp" mentions the topic.
- [ ] Dashboard: the floating button's message follows the tab. Opening a country gives a "question about <country>" message. The route planner's icon names the route.
- [ ] Alert toasts appear above the button, and side panels cover it without a gap.
- [ ] Keyboard: Tab reaches the button, a focus ring is visible, and Enter opens it. A screen reader announces "Chat with us on WhatsApp (opens WhatsApp)".
- [ ] `/inbox` → WhatsApp shows the click count going up.

**Website, phone (Android Chrome, iPhone Safari)**
- [ ] The round icon button doesn't cover page content or the "Open the dashboard" button at the end of the page.
- [ ] Tapping opens the WhatsApp app with the message ready. Without WhatsApp installed, the wa.me page offers to install it.
- [ ] Landscape and small screens (320 px wide) still work. On iPhones with a home bar, the button sits above the bar.

**Installed app (Android, iOS 16.4+ added to the home screen)**
- [ ] The button appears in the dashboard and on site pages.
- [ ] Tapping leaves the app and opens WhatsApp (Android) or opens it via Safari (iOS). Returning goes back to the same screen.
- [ ] Opening the app from a notification and then tapping WhatsApp gives the country message.

**Bot (after setup B)**
- [ ] Meta's webhook **Verify and save** succeeds. A wrong verify token is refused.
- [ ] Sending "hi" returns the menu with three buttons. "1" or **Market brief** returns live numbers and links.
- [ ] "3" shows the hours and says whether you're open now.
- [ ] "2" gives the hand-over message, and the bot stays quiet for later messages.
- [ ] `/inbox` → WhatsApp shows *Waiting for you*. A reply arrives on the phone, and the ticks update (sent, delivered, read).
- [ ] **Hand back to the bot**, or the customer typing "menu", returns the chat to the menu.
- [ ] The same message delivered twice by Meta gets only one reply.
- [ ] After 24 hours without a customer message, the reply box is disabled with an explanation.
