# BantayTab

A Chrome and Brave browser extension by Clarence Apat for blocking common ads and trackers and hiding unwanted page elements. **v0.2.11 is a test build**, not a Chrome Web Store release.

## Screenshots

| Standard | Strict with Advanced expanded |
| --- | --- |
| ![BantayTab Standard popup](docs/popup-standard.png) | ![BantayTab Strict popup and Advanced controls](docs/popup-strict.png) |

Screenshots use the actual v0.2.11 popup with sample counts, not live browsing data or performance scores.

## Features

- **Standard and Strict:** Standard is the default. Strict adds more third-party ad and tracker rules, but can affect some site features.
- **Page counters:** See ad and tracker requests blocked on the current page. A dash means the browser did not return a count; a zero means no matching blocks were reported. Pop-ups shows a setting, not a count.
- **Filters:** Toggle ads and trackers globally. Pop-up blocking is per site and asks for browser settings permission.
- **Block element:** Pick an element to hide on that site, then use **Undo last** or **Clear all** to restore it.
- **Automatic hiding:** With site access, hide supported cookie banners, some Weather.com ad spaces, and explicit Filipino ad labels. BantayTab does not click to accept or reject cookies.
- **Advanced:** **Stop video autoplay** and **Disable JavaScript** are opt-in. Disabling JavaScript can break interactive features.
- **Experimental YouTube filtering:** Strict mode with Ads on targets selected ad requests. Additional filtering requires YouTube-only access. Live playback is not verified; the build does not promise ad-free videos.

## Install the test build

1. Download the source via **Code > Download ZIP** and extract it.
2. In Chrome, open **Extensions > Manage extensions** or enter **chrome://extensions**. In Brave, enter **brave://extensions**.
3. Disable any older BantayTab build. Turn on **Developer mode**, select **Load unpacked**, and choose the extracted folder containing **manifest.json**.
4. Pin BantayTab if you want one-click access. Reload the site you want to test and leave **Standard** on for your first test.
5. Grant site access only where you need visual hiding. If Strict causes a problem, switch back to Standard and reload.

See [START-HERE.txt](START-HERE.txt) for additional testing and troubleshooting. v0.2.11 fixes an error when applying or clearing the Brave Pop-ups and Disable JavaScript settings. The reported lag and live YouTube playback need further testing.
