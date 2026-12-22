# Launch Guard

A GO / NO-GO check for marketing launches, inside Jira. Built on Atlassian Forge for Codegeist 2026.

[Install in Jira](https://developer.atlassian.com/console/install/bd4db0d9-6f0a-40a8-979c-1a4f68f00db0?signature=AYABeHAVbA%2FR7yM8jCuKk%2Bab9vAAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB337cKxFRax3w2GJflUU3IwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE1QzpZzlu%2BZiawB7wIBEIA7RdzUyP5APddVj7tOv72VwWyB7c12diJPPQ6X8AuL6S7qZBeN3wR1AME40SmyD0eVbm%2FlDkDyGk3SalkAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHVNWBuT7EU2eSCKvT6OVPrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMOCwMSHsHaBs%2BNFhxAgEQgDuk7I88jrIvCFdGSSzyE6KtEPskQ89G04BFmLqMAMwNi5CD2CnkfDTTp5KO8JqfqYVwkD053CzjHn6JkgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVggQ%2BA9EvU6OO6MdH3sZ8QAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw9Gb91Ma7j7eirM%2BwCARCAOwj0DN2LYmtbLjBBJuF%2F0hEOUlcmPtDQXcKu8a148TEXtZren%2F2WzKA6GtI%2FWw7YoqvCLhfrVGoNBP3lAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKPfYy9yHvh8uhPtQWG%2FrBT%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJUkco0NqBqZTQEfuGj4jCmxUqPY%2B0l3iHr2uDKIQXUaEhW8CiyhCvWIuENAxd2hhe3aeM5ZKVaQO6kNXPj4KJUPQs%3D&product=jira) | [Watch the demo](https://youtu.be/Qg91CVbj9j8) | [Website](https://muhamed-kanapiya.github.io/launchguard/)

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
