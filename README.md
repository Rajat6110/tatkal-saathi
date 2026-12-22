# Tatkal Saathi

A Chrome extension that fills your saved journey and passenger details into IRCTC's booking forms, so you spend less time typing when Tatkal opens.

You stay in control. It does not log in, solve CAPTCHAs, enter OTPs, click Search, Book or Continue, or make payments.

<img src="docs/panel.png" width="272" alt="The panel on IRCTC, showing a Tatkal countdown, a fill button and a list of fields to check">

## Features

- Save passengers once and reuse them across trips: name, age, gender, berth, food, nationality and ID
- Save trips: stations, date, train, class, quota, mobile number, insurance and payment type
- Countdown to Tatkal opening (10:00 IST for AC, 11:00 IST for non-AC)
- Highlights your train and class in the results
- Lists every field it could not fill, so you can fix it by hand
- Keeps your details in your own Chrome profile, with no server and no tracking

## Set up the extension

1. On this GitHub page, click **Code**, then **Download ZIP**.
2. Unzip it and keep the folder somewhere permanent. Chrome loads the extension from there, so don't delete it.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode** at the top right.
5. Click **Load unpacked** and select the `extension` folder inside the unzipped folder.
6. The setup page opens. To return to it later, click the extension's icon. You can pin the icon from Chrome's puzzle-piece menu.

If IRCTC was already open, reload that tab.

## Add your details

1. Click **Add passenger** and enter each traveller.
2. Click **Add trip**. Use station codes, such as `NDLS` for New Delhi or `MMCT` for Mumbai Central.
3. Select the passengers for that trip. Tatkal allows up to 4.
4. Fix anything shown in red. Changes save automatically.

<img src="docs/setup.png" width="720" alt="The setup page with example passengers and a trip">

If your train leaves its first station on an earlier day than you board, set **Train leaves its first station**. Tatkal opens based on that date.

## Book a ticket

1. Log in at [irctc.co.in](https://www.irctc.co.in/nget/train-search). The panel appears at the bottom right.
2. Choose your trip in the panel.
3. On the search page, press **Fill journey details**, check it, then click Search yourself.
4. On the train list, press **Find my train**, then choose the class and click Book Now yourself.
5. On the passenger page, press **Fill passenger details**, check everything, then continue yourself.
6. Complete the CAPTCHA, OTP and payment yourself.

`Alt+Shift+F` does the same as the panel's button.

Try it with a GENERAL quota trip first, going as far as the passenger page without paying.

## Troubleshooting

| Problem | Try this |
|---|---|
| The panel doesn't appear | Reload the IRCTC tab, and check the extension is on in `chrome://extensions` |
| "No exact match" for a station | Use the station code instead of the name |
| ID number isn't filled | Use the **Copy ID** button in the panel and paste it |
| "Field not found" | IRCTC may have changed its page. Update `SELECTORS` in `extension/filler.js`, then reload the extension |
| The countdown is wrong | It uses your computer's clock, so check that the time is correct |

## Privacy

Details are stored **unencrypted** in your Chrome profile, and only filled into IRCTC's page. Leave ID numbers blank on a shared computer. Never store your IRCTC password or payment details in the extension.

## Disclaimer

This is an unofficial project for personal use. It is not affiliated with IRCTC or Indian Railways. IRCTC restricts automated booking and may act against accounts it flags, so use it at your own risk. It does not guarantee a confirmed ticket.

## Development

There is no build step. Edit the files in `extension`, then press reload in `chrome://extensions`.

To run the tests against a mock IRCTC page:

```bash
npm install --no-save playwright
npx playwright install chromium
node test/run.js
```
