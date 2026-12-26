<div align="center">

<img src="docs/play-store/feature-graphic.png" alt="Picwise: swipe away photo clutter" width="820">

# Picwise

**Swipe away photo clutter. On-device AI finds it; your photos stay on your phone.**

[![Release](https://img.shields.io/github/v/release/THEGAMECHANGER416/Picwise?include_prereleases&color=FF6B4A)](https://github.com/THEGAMECHANGER416/Picwise/releases)
![Android 11+](https://img.shields.io/badge/Android-11%2B-3DDC84?logo=android&logoColor=white)
![React Native 0.88](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

[**Download the APK**](https://github.com/THEGAMECHANGER416/Picwise/releases/tag/v0.1.0) · [Privacy policy](PRIVACY.md) · [Developer guide](docs/development.md)

</div>

Your gallery is full of screenshots, old memes, forwarded images and receipts. Picwise finds them with an AI model that runs on your phone, and you clear them with a swipe.

## Screenshots

<p align="center">
  <img src="docs/play-store/screenshots/1-find.png" alt="A deck of photos the AI thinks are clutter" width="19%">
  <img src="docs/play-store/screenshots/2-delete.png" alt="Swiping a card left to delete it" width="19%">
  <img src="docs/play-store/screenshots/3-keep.png" alt="Swiping a card right to keep it" width="19%">
  <img src="docs/play-store/screenshots/4-review.png" alt="The review screen with all photos marked for deletion" width="19%">
  <img src="docs/play-store/screenshots/5-gallery.png" alt="The photo gallery" width="19%">
</p>

<p align="center"><sub>Sample photos and example numbers.</sub></p>

## Features

- **AI on your phone:** finds screenshots, memes, posters, receipts and other clutter. Photos are never uploaded.
- **Biggest wins first:** photos that could free the most space are checked first, and shown in batches of 20.
- **Swipe to decide:** left to delete, right to keep. Swiped the wrong way? Undo it.
- **Nothing is deleted by surprise:** your picks wait in Review, and Android asks you to confirm. You can move them to the trash or delete them for good.
- **Easy on the battery:** on battery, it checks only as far ahead as you need, and it pauses when the battery is low.
- **Scans in the background** only when you ask, with a notification to pause it.
- **A gallery too:** browse, zoom, and select and delete several photos at once.
- **Private:** no account, ads or tracking. It works offline once the AI model is downloaded.

## Install

You need **Android 11 or later** on a **64-bit ARM phone** (most phones), and about 1 GB of free space: the app is a 143 MB download and the AI model about 670 MB more.

1. On your phone, download `picwise-0.1.0.apk` from the [release page](https://github.com/THEGAMECHANGER416/Picwise/releases/tag/v0.1.0).
2. Open it. If Android asks, allow your browser to install apps.
3. Open Picwise, give it access to your photos, and download the AI model. Wi-Fi is recommended.

This is an early release. The AI can be wrong, so look before you delete. New versions don't install themselves: download them from the [releases page](https://github.com/THEGAMECHANGER416/Picwise/releases).

## How it works

1. Picwise lists your photos and starts with those most likely to free up space, judging by size, file name and album.
2. [d1-omni-600M](https://huggingface.co/LiquidAI/d1-omni-600M-GGUF), a small vision model by Liquid AI, looks at each photo on the phone's processor, through [llama.rn](https://github.com/mybigday/llama.rn).
3. Simple rules turn its answers into a clutter score. Photos of people, pets and IDs are held to a stricter standard.
4. Likely clutter becomes cards for you to swipe.

## Built with

React Native 0.88 (New Architecture, Hermes) · TypeScript · Kotlin and Jetpack Compose · llama.rn · Reanimated · FlashList · Zustand and MMKV

## Development

```bash
git clone https://github.com/THEGAMECHANGER416/Picwise.git
cd Picwise
npm install
npm start          # terminal 1
npm run android    # terminal 2, with a phone connected
```

Run `npm run validate` before pushing: it checks types, lint and formatting, and runs the tests. The [developer guide](docs/development.md) covers the setup, project structure, architecture and releases.

## Privacy

Picwise uses the internet for one thing: downloading the AI model. Your photos and the scan's results stay on your phone. Read the [privacy policy](PRIVACY.md).

## Contact

Found a bug or have an idea? [Open an issue](https://github.com/THEGAMECHANGER416/Picwise/issues) or write to [architkohli321@gmail.com](mailto:architkohli321@gmail.com).
