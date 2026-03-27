# EditAccel by Benzi

A Premiere Pro CEP panel plugin for batch timeline operations using markers.

## Features

- **Batch MOGRT Inserter** — Insert motion graphics templates at marker positions with auto-populated text fields
- **Batch Video Inserter** — Download videos from URLs in markers, trim, and insert on timeline
- **Batch Image Inserter** — Download images from URLs in markers with optional AI background removal
- **Keyword Recommendations** — Search free stock APIs (Pexels/Pixabay) and batch-insert results

## Requirements

- Adobe Premiere Pro 24.0.0+ (2024)
- macOS or Windows
- **yt-dlp** (for YouTube downloads): `brew install yt-dlp` or [download binary](https://github.com/yt-dlp/yt-dlp)
- **Python 3.8+** (for background removal): `brew install python3`
- **rembg** (for background removal): `pip3 install rembg`
- **Free API keys** (for Recommend tab):
  - Pexels: https://www.pexels.com/api/ (sign up, free)
  - Pixabay: https://pixabay.com/api/docs/ (sign up, free)

## Installation

### Step 1: Enable unsigned CEP extensions

**macOS:**
```bash
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
```

**Windows (Run as Administrator):**
```cmd
reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
```

> Restart Premiere Pro after running this command.

### Step 2: Copy the extension

**macOS:**
```bash
cp -r com.benzi.editaccel ~/Library/Application\ Support/Adobe/CEP/extensions/
```

**Windows:**
```cmd
xcopy /E /I com.benzi.editaccel "%APPDATA%\Adobe\CEP\extensions\com.benzi.editaccel"
```

### Step 3: Install external dependencies

```bash
# macOS (using Homebrew)
brew install yt-dlp python3
pip3 install rembg

# Windows
# Download yt-dlp.exe from https://github.com/yt-dlp/yt-dlp/releases
# Install Python from https://python.org
pip install rembg
```

### Step 4: Open in Premiere Pro

1. Launch (or restart) Premiere Pro
2. Go to **Window → Extensions → EditAccel**
3. Click the gear icon to open **Settings**
4. Configure your API keys, yt-dlp path, and Python path
5. Click **Save Settings**

## Usage Guide

### Marker Convention

All features use Premiere Pro timeline markers. The marker **Name** and **Comments** fields carry different data depending on the tab:

| Tab | Marker Name | Marker Comments |
|---|---|---|
| MOGRT | Text for primary field | (unused) |
| Video | Video URL | Trim range, e.g. `1:23-2:45` |
| Image | Image URL | (unused) |
| Recommend | Search keyword | (unused) |

### MOGRT Tab

1. Click **Browse** and select your `.mogrt` file
2. The plugin auto-detects text fields — the first text field maps to the marker name by default
3. Add additional field mappings with **+ Add Field** if needed
4. Select a **marker color** and **target track**
5. Click **Preview** to see all markers that will receive the template
6. Click **Insert All** to execute

### Video Tab

1. Add markers to your timeline where you want videos inserted
2. Put the video URL in the marker **Name**, and the trim range in the marker **Comments** (e.g., `0:30-1:15`)
3. Select **marker color** and **target track**
4. Click **Scan Markers** to preview
5. Click **Download & Insert** to process

### Image Tab

1. Add markers with image URLs in the **Name** field
2. Toggle **Remove Background** if you want AI-powered background removal
3. Set the image **duration** on timeline
4. Click **Scan Markers**, then **Download & Insert**

### Recommend Tab

1. Add markers with search **keywords** in the Name field (e.g., "sunset beach")
2. Choose **Image** or **Video** mode
3. Click **Search & Match** — the plugin queries Pexels + Pixabay and shows one recommendation per marker
4. Use **Next** to cycle through alternatives, **Discard** to skip
5. Click **Download & Insert All** when satisfied

## Troubleshooting

### Panel doesn't appear in Window → Extensions
- Ensure PlayerDebugMode is set (Step 1)
- Verify the extension folder is in the correct path
- Restart Premiere Pro

### "No active sequence" in header
- Open or create a sequence in your Premiere Pro project before using EditAccel

### yt-dlp errors
- Verify yt-dlp is installed: `yt-dlp --version`
- Update to latest: `brew upgrade yt-dlp` or `pip install -U yt-dlp`
- Check the path in Settings matches your installation

### rembg errors
- Verify: `python3 -m rembg --help`
- Install: `pip3 install rembg`
- The first run downloads the AI model (~170MB) — this may take a minute

### Stock API errors
- Verify your API keys are correct in Settings
- Pexels: Check at https://www.pexels.com/api/
- Pixabay: Check at https://pixabay.com/api/docs/

## Project Structure

```
com.benzi.editaccel/
├── CSXS/manifest.xml        — CEP extension manifest
├── .debug                   — Debug configuration (port 8088)
├── client/
│   ├── index.html           — Main panel HTML
│   ├── css/styles.css       — Premiere-themed dark UI
│   ├── js/
│   │   ├── main.js          — Tab controller & init
│   │   ├── cep-bridge.js    — ExtendScript + Node.js bridge
│   │   ├── settings.js      — Settings persistence
│   │   ├── mogrt-tab.js     — MOGRT batch inserter
│   │   ├── video-tab.js     — Video batch inserter
│   │   ├── image-tab.js     — Image batch inserter
│   │   └── recommend-tab.js — Stock media recommendations
│   └── lib/CSInterface.js   — Adobe CEP interface library
├── host/
│   └── premiereBridge.jsx   — ExtendScript (Premiere Pro API)
└── node/
    ├── package.json
    ├── downloader.js         — yt-dlp + HTTP download
    ├── rembg-runner.js       — Background removal wrapper
    └── stock-api.js          — Pexels + Pixabay API client
```

## License

Internal team use. Not for public distribution.
