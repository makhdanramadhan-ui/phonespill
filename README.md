# PhoneSpill

Find out which data breaches exposed a phone number, and since when. Works with numbers from any country, with no account or API key.

**[phonespill.lynx-akhdan.workers.dev](https://phonespill.lynx-akhdan.workers.dev)**

![PhoneSpill showing results for a sample number and email](docs/screenshot.png)

## Features

- Searches a number in its international, national and prefix-less formats, because breaches store them differently.
- Checks an email address alongside the number, with separate results.
- Shows the source, date and a link to the breach record where one exists.
- Links to the free Have I Been Pwned dashboard when an email appears in malware logs, so its owner can see which logins were stolen.

## Running locally

Requires [Node.js](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/makhdanramadhan-ui/phonespill.git
cd phonespill
npm install
npm start
```

Open http://localhost:4170. No Cloudflare account is needed for local use.

## Deploying your own

PhoneSpill runs on Cloudflare Workers, including the free plan.

```bash
npx wrangler login
npm run deploy
```

## Understanding the results

| Result | Meaning |
| --- | --- |
| Found | The full international number, or the email, is in the listed breaches. |
| Possible | Only the number without its country code matched. It may belong to someone in another country. |
| Not found | None of the sources list it. This does not prove it was never leaked: privately traded data is not visible to any public source. |

Dates come from the sources and describe the breach, not the moment a particular caller obtained the number.

## Privacy

- The phone number is sent to LeakCheck through this app's own server, because LeakCheck does not accept requests from browsers. The email address, if provided, is sent the same way, and from the browser directly to XposedOrNot.
- PhoneSpill does not store or log the numbers and emails you check. The browser only remembers the selected country.
- Leaked values are never displayed, and sources that Have I Been Pwned marks as sensitive are not named.
- Lookups are rate limited per visitor to prevent bulk searches.

Only check numbers and addresses that are yours, or that you have permission to check.

## Development

```bash
npm run lint
npm test
```

| Path | Purpose |
| --- | --- |
| `src/` | Interface, number parsing, source clients and result merging |
| `worker/` | Cloudflare Worker that queues lookups and forwards them to LeakCheck, which allows one request per second |
| `public/` | HTML, styles, fonts and response headers |
| `test/` | Tests for the lookup logic and the Worker |

## Data sources

- [LeakCheck](https://leakcheck.io) public API
- [XposedOrNot](https://xposedornot.com) API
- [Have I Been Pwned](https://haveibeenpwned.com) breach catalogue, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

PhoneSpill is not affiliated with these services.

## License

[MIT](LICENSE). The bundled Hanken Grotesk and Source Serif 4 fonts are licensed under the SIL Open Font License; see `public/fonts`.
