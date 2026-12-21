# Launch Guard

A GO / NO-GO check for marketing launches, inside Jira. Built on Atlassian Forge for Codegeist 2026.

Marketing teams often switch ads on while the landing page still has a missing pixel, a broken form or placeholder text. Launch Guard checks the page and the open blockers in Jira, then gives one clear verdict with reasons.

## What it does

- **Jira issue panel:** enter the landing page URL, press **Check launch**, get GO, REVIEW or NO-GO.
- **Fix tasks:** one click creates a Jira task for every failed check and links it as a blocker of the campaign. Running it again does not create duplicates.
- **Rovo agent:** ask "Is this campaign ready to launch?" in chat.
- **MCP tools:** `check-launch`, `audit-landing-page` and `create-fix-tasks` are exposed through the `rovo:mcp` module.

## What it checks

| Critical | Warning |
|---|---|
| Page opens, HTTPS | Ad pixel (Google Ads, Meta, TikTok, LinkedIn) |
| Redirects keep click IDs and UTM tags | UTM tags on the campaign link |
| GA4 or Tag Manager installed | H1 headline |
| Form or contact link present | Privacy policy link |
| Mobile viewport, no placeholder text | Server response time |

Commented-out tracking code does not count as installed. If a page is drawn by JavaScript, checks that cannot be verified are marked **Check by hand** instead of being passed or failed.

## Run it

Requires Node.js 24 and the Forge CLI.

```
cd launch-guard
npm install
npm test
forge deploy
forge install
```

To use your own copy, run `forge register` first.

## Try it

1. Open any Jira issue and add the **Launch Guard** panel.
2. Check `docs/bad.html`, a demo page that is broken on purpose: NO-GO.
3. Press **Create fix tasks**.
4. Move the created tasks to Done and check `docs/good.html` with UTM tags: GO.

Both demo pages can be hosted with GitHub Pages from the `docs` folder. The shop in them is fictional.

## Data and permissions

- Jira calls run as the current user, so Jira permissions always apply.
- The app requests only the landing page URL the user enters. No Jira data is sent to it.
- The last report is stored as a property of the Jira issue.

## License

MIT
