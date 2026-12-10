# First-time onboarding

What a new visitor sees the first time they open the dashboard (`/app/`). The website pages stay uninterrupted.

1. **Welcome screens.** Four screens: full-screen and swipeable on phones, a dialog on wider screens. Each has Skip, Back/Next and progress dots. The last screen offers **Show me around** (starts the tour) or **Explore on my own**.
2. **Guided tour.** Six steps, each spotlighting a real control: the map, the section tabs, search, the watchlist (☆), alerts (🔔) and Ask AI.
   - Each step has Back, Next, *Skip tour* and "Step X of Y".
   - Any step whose control isn't on screen at the current size is skipped automatically.
   - If the page reloads mid-tour, it resumes at the same step.
3. **Getting-started checklist.** A card at the top of the dashboard with five items: open a country, star a country, turn on phone alerts, plan a route, ask the AI helper.
   - Items tick themselves, and a progress bar fills up.
   - Tapping an item takes you there.
   - Completing all five shows a "You're all set!" message, then the card folds away. It can be hidden at any time.
4. **Contextual help.**
   - "?" tips on the map, alert feed, weather impact, route comparison, avoid zones, custom alerts and phone alerts.
   - Friendlier empty screens.
   - A **Help** page (`/help/`) with five step-by-step guides with screenshots, phone install steps and the FAQ.
   - A **?** menu in the dashboard header: *Replay the tour*, *Show the welcome screens*, *Show the checklist*, *Help and guides*.
5. **Before asking for notifications.** "Turn on phone alerts" first shows a short screen explaining why. The browser's own "Allow?" prompt appears only after **Turn on alerts**; **Not now** closes it.

No other permissions are used. Onboarding progress is saved per device (localStorage) and nothing is tracked or sent anywhere. (Optional accounts sync the watchlist, alerts, routes and settings, not onboarding progress.)

## Files

| File | Purpose |
|---|---|
| `src/onboarding/content.js` | **All the words**: welcome screens, tour steps, checklist, permission screen, "?" tips, empty states, help menu |
| `src/onboarding/state.js` | Saved progress, resume, reset |
| `src/onboarding/Welcome.jsx`, `Tour.jsx`, `Checklist.jsx`, `InfoTip.jsx`, `PermissionPrompt.jsx`, `Onboarding.jsx` | The components; `Onboarding.jsx` also ticks checklist items and holds the header's help menu |
| `src/site/pages/Help.jsx`, `public/help/*.jpg` | Help page and its screenshots |
| `src/App.jsx`, `src/components/Header.jsx`, `GlobalSearch.jsx`, `ui.jsx`, `PhoneAlerts.jsx`, `AssistantPanel.jsx`, … | `data-tour` targets, help menu, "?" tips, empty states, pre-permission screen |

To change a tour step's text, edit `TOUR.steps` in `content.js`. To point a step at another control, add `data-tour="name"` to that element and use the same `target` name in the step.

## Reset onboarding for testing

Use any one of these:

- Open **`/app/?onboarding=reset`** (for example `https://rondacon22.github.io/global-market-pulse/app/?onboarding=reset`).
- In the browser console, run `gmpResetOnboarding()`.
- Clear the site's data in the browser settings. This also clears the watchlist and other settings.
- To re-run only parts: use the dashboard's **?** menu (*Replay the tour*, *Show the welcome screens*, *Show the checklist*) or the buttons on `/help/`.

## Testing checklist

**First visit (desktop Chrome/Edge/Firefox/Safari, Android Chrome, iPhone Safari, and the installed app)**
- [ ] Website pages show no onboarding. The first visit to `/app/` shows the welcome screens.
- [ ] Phone: the screens fill the screen and can be swiped left and right. Desktop: a centred dialog; arrow keys move between screens.
- [ ] The progress dots show the current screen, and tapping a dot jumps to it.
- [ ] **Show me around** starts the tour at "This is the live map".
- [ ] Each tour step highlights the right control, and the tooltip stays fully on screen (check 320 px wide, landscape, and 1440 px).
- [ ] On a phone, steps for hidden controls are skipped, and the step count adjusts.
- [ ] **Finish** on the last step closes the tour and shows the checklist.

**Skip**
- [ ] **Skip** on any welcome screen, or Esc, closes it with no tour, and it doesn't come back on reload.
- [ ] **Explore on my own** skips the tour, and the checklist offers "Take the 1-minute tour".
- [ ] **Skip tour**, the ✕ button, or Esc ends the tour at any step.

**Resume**
- [ ] Reload during step 3: the tour comes back at step 3.
- [ ] Close the tab half-way through the checklist: it keeps its ticks after reopening.

**Checklist ticks**
- [ ] Opening a country (on the map, from search or from a notification) ticks the first item.
- [ ] Starring a country *that wasn't already starred* ticks the second.
- [ ] Turning phone alerts on ticks the third. Opening Routes ticks the fourth. Asking the AI helper a question ticks the fifth.
- [ ] With all five done, "You're all set!" shows, then the card hides itself. ✕ hides it sooner. **? → Show the checklist** brings it back.

**Replay and help**
- [ ] **? → Replay the tour** starts from step 1 on the Live map tab, even from another tab.
- [ ] `/help/`: **Take the 1-minute tour** opens the dashboard with the tour running; the guide links open the right tabs.
- [ ] "?" tips open on hover, keyboard focus and tap, and close with Esc or a tap elsewhere.

**Notifications pre-prompt (Android Chrome, desktop, installed iPhone app)**
- [ ] **Turn on phone alerts** shows the explanation first; the browser prompt does *not* appear yet.
- [ ] **Turn on alerts** then triggers the browser prompt. **Not now** closes without asking.
- [ ] If notifications were already allowed, the alerts turn on straight away. If blocked, the card explains how to unblock.

**Guest vs. returning visitor:** onboarding progress isn't part of accounts. A returning visitor on the same browser sees no welcome. A new browser, device or private window starts fresh. Private windows forget everything when closed.

**Accessibility**
- [ ] Keyboard only: Tab moves within the open welcome screen, tour step or permission screen without escaping it. Esc closes each. Focus returns to where it was.
- [ ] Screen reader: announces "Welcome to Global Market Pulse", each screen title, and "Step X of Y" with the step text.
- [ ] With "Reduce motion" on: no sliding, fading or smooth scrolling.
- [ ] Dark and light themes both readable (checked with axe: no WCAG 2.1 AA issues).
