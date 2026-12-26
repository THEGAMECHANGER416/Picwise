# Play Store listing and Play Console answers

Copy-paste texts for Google Play. Everything here describes what the app does today: update it when the app changes. Sections marked **Not yet** need work first.

## Store listing

**App name** (max 30)

```text
Picwise: Photo Cleaner
```

**Short description** (max 80)

```text
Swipe away photo clutter. On-device AI finds it; your photos stay on your phone.
```

**Full description** (max 4000)

```text
Your gallery is full of screenshots, old memes, forwarded images and blurry shots. Picwise finds them, and you clear them with a swipe.

HOW IT WORKS
1. Picwise checks your photos with an AI model that runs on your phone.
2. It shows you likely clutter as cards, starting with what could free the most space.
3. Swipe left to mark a photo for deletion, or right to keep it.
4. Review your picks and delete them together. Android asks you to confirm.

PRIVATE BY DESIGN
• Your photos are never uploaded. All checking happens on your phone.
• No account, no ads, no tracking.
• Works offline once the AI model is downloaded.

YOU DECIDE
• Picwise deletes nothing by itself.
• See why each photo was suggested.
• Swiped the wrong way? Undo it.
• Move photos to the trash, where you can restore them until Android removes them, or delete them for good.

EASY ON YOUR BATTERY
• On battery, Picwise checks only as many photos as you need for now. While charging, it can check them all.
• It pauses when your battery is low.
• You can pause the scan at any time, and it runs in the background only when you ask.

ALSO INCLUDED
• A gallery to browse your photos, and to select and delete several at once.
• Light and dark themes.

GOOD TO KNOW
• The first time you use it, Picwise downloads its AI model (about 670 MB). Wi-Fi is recommended.
• Checking a large gallery takes a while. You can start swiping as soon as the first photos are ready.
• The AI can be wrong, so look before you delete.
• Picwise works with photos, not videos.
```

**Release notes for 0.1.0** (max 500)

```text
The first release of Picwise. Find photo clutter with AI that runs on your phone, swipe to keep or delete, and free up space.
```

| Field          | Answer                                                            |
| -------------- | ----------------------------------------------------------------- |
| App or game    | App                                                               |
| Category       | Tools                                                             |
| Free or paid   | Free (a free app can't be made paid later)                        |
| Contact email  | architkohli321@gmail.com                                          |
| Privacy policy | https://github.com/THEGAMECHANGER416/Picwise/blob/main/PRIVACY.md |

The policy link works once `PRIVACY.md` is on `main`.

### Artwork

- **App icon:** [`icon-512.png`](play-store/icon-512.png), 512 × 512 PNG (up to 1 MB). From `icon.svg`, the same drawing as the launcher icon: change both together.
- **Feature graphic:** [`feature-graphic.png`](play-store/feature-graphic.png), 1024 × 500, no transparency. From `feature-graphic.html`.
- **Phone screenshots:** the five in [`screenshots`](play-store/screenshots), 1080 × 1920, in that order. Real screens of the app with sample pictures (made for this, or CC0 photos from StockSnap); the totals are example numbers, edited in. Never use private photos: screenshots are public.

To render the first two again, run this in `docs/play-store` for each (Chrome needs full paths):

```sh
chrome --headless=new --hide-scrollbars --allow-file-access-from-files --window-size=1024,500 --screenshot="<full path>/feature-graphic.png" "file:///<full path>/feature-graphic.html"
```

## App content

| Question                                     | Answer                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Ads                                          | No                                                                                                                                   |
| App access                                   | All functionality is available without special access (no login). Add the reviewer note.                                             |
| Advertising ID                               | No                                                                                                                                   |
| Target age                                   | 13 and over. Including under-13s brings in the Families policy.                                                                      |
| News, health, government, financial features | No to each                                                                                                                           |
| Content rating                               | Category: utility. No violence, sexual content, language, drugs or gambling. No user interaction, no location sharing, no purchases. |

**Reviewer note**

```text
No login is needed. On first use, tap "Download the AI model" (about 670 MB, Wi-Fi recommended). The scan needs photos on the device, for example a few screenshots. The first cards appear once enough clutter is found, or once every photo has been checked.
```

### Data safety

| Question                                                     | Answer |
| ------------------------------------------------------------ | ------ |
| Does your app collect or share any required user data types? | No     |

Why: Google counts data as collected when it leaves the phone, and photos are only processed on it. There are no analytics, crash reporting or ad libraries. The only request is the model download from Hugging Face, which carries nothing about the user or their photos. Hugging Face sees the IP address, as with any download; Google's guidance doesn't cover that case by name, and the privacy policy says it openly.

### Photo and video permissions (READ_MEDIA_IMAGES)

Core purpose: managing the user's whole photo library (gallery / photo management).

```text
Picwise is a photo gallery and cleanup app. Its core feature checks the user's whole photo library on the device to find clutter, such as old screenshots, memes and blurry shots, and lets the user keep or delete each photo. It needs ongoing access to all photos, including new ones.
```

If asked why the photo picker isn't enough:

```text
With the photo picker, the user would have to find and pick each unwanted photo first, which is the work Picwise does for them. It also can't show the whole gallery. Users can still share only selected photos, and Picwise then works with those. Photos never leave the device.
```

### Foreground service (dataSync)

Google accepts `dataSync` for local processing only as "user-initiated work", and the video "must show direct user initiated action, not automatic background tasks". The service only starts when the user taps **Keep scanning in the background**.

- **Use case:** Local processing: Other
- **Description:**

  ```text
  When the user taps "Keep scanning in the background", Picwise checks their photos for clutter with an on-device AI model. The service lets that scan continue while the app is minimized. An ongoing notification shows its progress and has a Pause button. It stops when the scan is done or paused.
  ```

- **If it is deferred or interrupted:**

  ```text
  The scan the user asked for stops when they leave the app, so the photos they are waiting to review are not ready. Progress is saved, and the scan continues when they open the app again.
  ```

- **Video** (a link, e.g. unlisted on YouTube): open the app, tap **Keep scanning in the background** during a scan, leave the app, show the notification and its progress, tap Pause.

## Before going public

- New personal developer accounts need a closed test with at least 12 testers, opted in for 14 days in a row, before they can apply for production. Google then asks how testers used the app, what they said and what changed, so keep notes.
- Memory and code-size limits apply from 15 February 2027; the wake lock limit already does. See "Play vitals" below.

### Play vitals

| Rule                                                                                                                    | Picwise                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Wake locks: 2 hours or more in 24 hours, in over 5% of sessions, can hurt visibility                                    | At most 1 hour per run, but several runs in a day can add up                                                                                   |
| Memory (anonymous + swap, 90th percentile) with a service running: 1 GB on 4 GB phones, 1.25 GB on 6 GB, 1.5 GB on 8 GB | About 0.9 GB while scanning, steady over 12 minutes on an 8 GB phone; 0.2 GB once paused. Close to the 4 GB phone limit, and not tested on one |
| Over 10 MB of DEX code: must be shrunk, optimized and obfuscated (25% each), from 15 February 2027                      | 5.3 MB, shrunk by R8 (it was 31 MB)                                                                                                            |

Sources: [photo permissions](https://support.google.com/googleplay/android-developer/answer/14115180), [foreground services](https://support.google.com/googleplay/android-developer/answer/13392821), [data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [artwork](https://support.google.com/googleplay/android-developer/answer/9866151), [testing](https://support.google.com/googleplay/android-developer/answer/14151465), [memory](https://support.google.com/googleplay/android-developer/answer/18852573), [wake locks](https://developer.android.com/topic/performance/vitals/excessive-wakelock).
