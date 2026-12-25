# Liatai (Real-time!)

[![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)](https://github.com/keigoly/Liatai/releases)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[日本語](README.md) | English

---

## 🆕 v2.0.0 Updates

### New Features
* **📑 Side-by-side panels**: Pull the edge of the side panel wider and click "+" to line up to 6 panels side by side. The actual number depends on your window width.
* **🔥 Trend tabs**: The Trends screen now shows 6 tabs side by side: "Ranking", "Popular posts", "Train delays", "Entertainment", "Sports", and "Anime & games" (previously "Ranking" only). You can choose which tabs to show and change their order under "Trend tabs" in Settings.
* **🕒 Past posts**: Open "Past posts" on a search screen and pick a date and time range to read posts in newest-first order. You can go back up to 30 days.
* **💾 Save displayed posts**: Posts shown in searches can be saved on this device, and are never sent anywhere. You choose whether to save them the first time you search. Saved posts remain viewable under "Past posts" beyond 30 days.
* **📌 Keep new windows on top**: Windows opened with "Open in new window" can stay in front of other windows and apps. Switch it with "On top" next to Auto-refresh (Chrome 116 or later).

### Improvements
* **📈 More trends**: The trend ranking now shows the top 50 (up from 20). You can choose from the top 100, 50, 30, 20, or 10 under "Number of trends" in Settings. Click "Back to top" at the end of the list to return to No. 1.
* **🔽 More posts per "Load more"**: Clicking "Load more" on search results now loads up to 100 posts at a time (up from 10).
* **🔄 Loading and error displays**: Placeholder frames matching the final layout appear while loading, and failed loads show the reason with a "Try again" button.

### Fixes
* **📋 Search lists with many posts**: Fixed issues where posts in the middle of the list could go missing or new replies could disappear in searches receiving many posts at once. Also fixed an issue where the new-post count on the "Latest posts" button could show more than the actual number.
* **↕️ Trend scroll position**: Fixed an issue where scrolling down in Trends, opening Settings, and returning would show the list partway down instead of starting from No. 1.
* **🕒 Elapsed time of posts**: Fixed an issue where the elapsed time of a displayed post went back to an old value such as "3 minutes ago" once the post was more than an hour old.
* **☁️ Sync across Chrome browsers**: Fixed an issue where opening a Chrome you had not used for a while could also revert the settings on your other Chrome browsers signed in to the same account. Also fixed issues where saved words could disappear, for example when signing in on a new Chrome, where deleted block settings and search history came back, and where words saved first disappeared after saving from two open windows. "Reset" and "Clear" while signed in now also apply to your other Chrome browsers.
* **📊 Post count graph**: Fixed an issue where times and counts could be cut off at the edges of the graph, and an issue where "0" was shown when the count could not be loaded.
* **🔒 Unused permissions**: Removed unused permissions. The "Read your browsing history" message shown when installing this extension will no longer appear (this extension has never read your browsing history).
* **🧹 Unused account information**: When you sign in with a Google account, the extension no longer writes an unused copy of your email address, name, and picture link to the sync database. The existing copy is deleted the next time you open the extension. Signing in and syncing work as before.

---

## 🆕 v1.3.3 Updates

### New Features
* **🔎 Search suggestions**: Typing in the search box now shows the same suggestions as Yahoo! Real-time Search (e.g. "あ" → "アジア大会"), together with matching search history (up to 10 items). Pick one with the ↑/↓ keys and press Enter to search. On first use, the extension asks for permission to fetch suggestions (everything else works as before without it).

---

## 🆕 v1.3.2 Updates

### Fixes
* **⚡ Slowdown during long sessions**: Fixed an issue where elements that were no longer displayed stayed in memory after repeated searches or tab switches, making Chrome sluggish. New posts collected while scrolling no longer use excessive memory.
* **☁️ Folder sync**: Fixed moving words to another folder, removing words from a folder, and reordering not propagating to other environments (and reverting). Changes now settle within seconds on every device.

---

## 🆕 v1.3.1 Updates

### New Features
* **🎨 Folder sub colors**: Folders can now carry a second color for a two-tone label, so they stay easy to tell apart as they grow.

### Fixes
* **☁️ Saved words & folders sync**: Fixed an issue where changes to saved words and folders were not reflected in cross-device sync. Deletions now propagate correctly.
* **📱 Duplicated SNS share**: Fixed the SNS share section appearing twice at the bottom of the panel.

---

## 🆕 v1.3.0 Updates

### New Features
* **🔐 Google Account Integration**: Sign in with Google to sync settings, saved words, block settings, and search history to the cloud.
* **☁️ Cross-Device Sync**: Real-time sync via Firestore. Share the same settings across multiple Chrome environments.
* **👋 Welcome Screen**: Animated welcome screen on first launch. Choose to register a Google account or skip.

### Improvements
* **#️⃣ Improved Hashtag Parsing**: Uses Yahoo JSON hashtag data for precise hashtag identification instead of regex guessing.
* **📱 SNS Share Moved to Common Footer**: Now always visible across Trends, Saved, and Settings tabs.
* **🛡️ Security Enhancements**: User data protection via Firestore Security Rules, secure authentication via Chrome Identity API.

---

## 🆕 v1.2.6 Updates

### Improvements
* **📁 Show All Folder Words**: Removed the 10-item limit. 11+ items are now scrollable with a bottom gradient indicator.
* **🔄 Up/Down Button Reordering**: Replaced drag & drop with reliable up/down buttons for word reordering.
* **➕ New Words Added to Bottom**: Newly added words now appear at the end of the list.
* **📝 Menu Position Fix**: Context menu opens upward for items near the bottom of the list.

---

## 🆕 v1.2.5 Updates

### Improvements
* **🎯 Faster Data Fetching**: Now fetches tweets directly from `__NEXT_DATA__` JSON for faster and more accurate results compared to DOM parsing.
* **📊 Post Count Graph**: Displays post count trends in search results. Supports 6h/24h/7d/30d period switching.
* **📄 Load More**: You can now scroll back through older posts.

---

## 🆕 v1.2.4 Updates

### Fixes
* **#️⃣ Hashtag Display Fix**: Fixed an issue where multiple hashtags were concatenated. `#tag1#tag2` is now correctly split into individual links.
* **🔗 Hashtag + URL Separation**: Fixed an issue where a URL immediately following a hashtag (`#taghttps://...`) was merged into the hashtag.

### Improvements
* **📁 Drag & Drop Word Reordering**: Replaced up/down buttons with grip handle drag & drop in folder word list, with a swap animation.
* **📝 Word 3-dot Menu**: Added a context menu (Edit word, Move to another folder, Delete) to folder words. Moving uses a dedicated confirmation screen for safe operation.
* **🌍 Chrome Web Store Localization**: Extension name and description are displayed in Japanese or English based on your browser's language settings.

---

## 🆕 v1.2.2 Updates

### Improvements
* **🎨 Search Animation Improvements**: Improved the search results display animation for a smoother experience.
* **🔄 Natural Best Post Flow**: Best posts now flow naturally into the list during background updates.
* **🖼️ Media Display Fix**: Fixed an issue where some media were not displayed correctly.

---

## 🆕 v1.2.1 Updates

### New Features
* **⭐ Best Post Refresh Interval Setting**: You can now choose the best post refresh interval from 1 min / 5 min / 10 min / 30 min.
* **🔄 Natural Best Post Display**: When the best post is updated, it is now naturally added to the list instead of reloading the entire list.
* **📊 Graph Auto-Refresh**: The post count graph now supports auto-refresh.

---

## 🆕 v1.2.0 Updates

### New Features
* **📊 Post Count Graph**: Visualize the trend of post counts for your search keyword. Supports 6-hour, 24-hour, 7-day, and 30-day period switching. Also displays sentiment analysis (positive/negative ratio).
* **📄 Load More**: You can now scroll back through older posts. Click the "Load More" button at the bottom to fetch additional posts.
* **🔗 SNS Share**: Share buttons added to Trends, Registered Words, and Settings screens. Share via X, LINE, Facebook, Threads, Reddit, and Chrome Web Store.
* **🌍 Chrome Web Store Localization**: Extension name and description are displayed in Japanese or English based on your browser's language settings.

### Improvements
* **🎯 Accurate Data from Yahoo**: Improved to accurately fetch Best Post and Timeline from `__NEXT_DATA__` JSON.
* **🪟 Improved New Window**: Now carries over your current search state when opening a new window. Window size automatically adjusts to your screen height.
* **📁 Folder State Persistence**: Folder open/close state is now preserved across screen transitions.
* **⭐ Best Post Refresh**: Fixed to reliably re-display the Best Post at the top every 5 minutes.
* **⚙️ Settings UI Improvements**: Moved latest update info position, added NG filter item count display, added default graph period setting.

---

## 🆕 v1.1.1 Updates

### Fixes
* **🔧 Chrome Web Store Policy Compliance**: Removed unused `storage` permission to fully comply with store policies.

---

## ◇ Overview

Check "What's happening now?" instantly without stopping your work.
The ultimate tool for staying updated and monitoring trends, bringing real-time search to your Chrome side panel.

"Liatai" allows you to view real-time search results (X/Twitter trends and posts) in the side panel without switching browser tabs. While watching videos, reading articles, or working... you can follow the world's reactions in real-time "on the side" of any task.

---

## 【Core Features】

### 1. Unobtrusive "Side Panel" Display
No need to open a new tab to search. It appears smoothly on the side of your browser, allowing you to "watch" trending topics and keyword excitement without interrupting your main work.

### 2. Comprehensive "Auto-Refresh" Customization
Equipped with auto-refresh features so you don't miss the latest info. Refresh intervals can be finely tuned to suit your needs.

* **Trend Refresh**: 1 min / 3 min / 5 min / 10 min
* **Search Results Refresh**: 1 sec / 3 sec / 5 sec / 10 sec
  * (*Ultra-fast second-level updates ensure you don't miss the flow of live commentary*)

### 3. Powerful "NG Filter" Function
Block unwanted information before it enters your view. Create a comfortable timeline.

* **NG Words**: Hide posts containing specific words.
* **NG Users**: Hide posts from specific user IDs (@...).
* **Regex Support**: Advanced filtering using regular expressions is supported for power users.

### 4. 🗂️ Saved Words & Folders
Save the words you follow often and search them with a single click. Group related words into folders.

* **Saved words**: Store frequently used words and tags. Click to search, or pin one to keep it at the top.
* **Folders**: Organize words by theme. Open a folder to see its words, and click any of them to search.
* **Color labels**: Choose from 12 colors, and add a "sub color" for a two-tone label so folders stay easy to tell apart as they grow.
* **Reordering**: Rearrange folders freely, and reorder the words inside a folder with the up/down buttons.
* While signed in with a Google account, your saved words and folders are shared across your Chrome environments.

### 5. 📊 Post Count Graph
View the post count trend for your search keyword. Switch between 6-hour, 24-hour, 7-day, and 30-day periods. Sentiment analysis (positive/negative) is also displayed.

### 6. 🌐 Multi-language Support
Switch between Japanese and English from the settings screen. Chrome Web Store also auto-displays based on your browser language.

### 7. 🪟 Popup Window
Click "Open in new window" to switch from the side panel to an independent window, carrying over your search state and side-by-side panel layout. The window can stay in front of other windows and apps so it doesn't get hidden while you watch videos or work (Chrome 116 or later). Always-on-top is on by default and can be toggled with "On top" next to Auto-refresh, or changed under "Open new windows on top" in Settings.

### 8. 📑 Side-by-Side Panels
Pull the edge of the side panel wider to see "Pull a little wider" on the right, and once there is room for another panel it changes to "+". Click "+" to line up to 6 panels side by side (the actual number depends on your window or display width).

* **Independent views**: Open separate searches, trends, saved words, or settings in each panel to follow multiple topics at once, such as sports games or your favorite topics. Close any panel you don't need with "×".
* **Saved layout**: When 2 or more panels are open, closing and reopening the side panel restores your layout and search words. "Open in new window" carries the layout over too.
* **Per-panel auto-refresh**: Auto-refresh runs for each panel and slows down as more panels are searching (up to once per second across all panels) to keep the load on Yahoo! Real-time Search down.

### 9. 🕒 Past Posts
Pick a date and time range under "Past posts" on a search screen to read posts from that period in newest-first order. You can go back up to 30 days; beyond 30 days, only posts displayed and saved on this device are shown.

* **Open from the graph**: Click a point on the post count graph to open posts from that time window directly.
* **Move through time**: Use the "Earlier" and "Later" buttons to move to the previous or next time window.
* **Load in bulk**: Click "Load the rest" to load up to 1,000 posts at once.

### 10. 💾 Save Displayed Posts
Posts shown in your searches can be saved on this device (inside your browser) along with the search words. Because only posts shown from now on are saved, installing v2.0.0 won't immediately show posts older than 30 days, but once 30 days pass you can look back at your saved posts under "Past posts". Saved posts are never sent anywhere.

* **Control and delete**: You choose whether to save posts the first time you search (nothing is saved until you choose). You can switch it on or off, or delete all saved posts, anytime under "Save displayed posts" in Settings.
* **Storage limit**: Holds up to 1 million posts (about 900 MB), deleting the oldest ones once full (removing this extension deletes them all).
* **Export and import**: Use "Export saved posts" to save a file and "Import saved posts" to load it in another browser.

### 11. 🔥 Trend Tabs
The Trends screen displays 6 tabs side by side: "Ranking", "Popular posts", "Train delays", "Entertainment", "Sports", and "Anime & games". When using side-by-side panels, you can open a different tab in each panel.

* **"Ranking"**: Choose from the top 100, 50, 30, 20, or 10 under "Number of trends" in Settings (top 50 by default). Click "Back to top" at the end of the list to return to No. 1.
* **"Popular posts"**: Lists posts with images that are currently getting a lot of engagement.
* **"Train delays"**: Lists conventional lines, private railways, and subways in Japan that are currently delayed, grouped by region. Click a line to search for posts about it.
* **"Entertainment", "Sports", and "Anime & games"**: Automatically searches for posts containing terms in each category and sorts them by most likes. The search terms are shown at the top of the list, and posts matching your "Block Settings" are hidden.
* **Show, hide, and reorder tabs**: Toggle each tab on or off under "Trend tabs" in Settings. Drag a row or click the arrows to change the order. The top tab appears on the far left and opens first.

---

## ◇ Customize Your Design

We've enriched the design settings so you don't get tired even after watching for a long time.

* **Background Mode**: Choose from 3 types: "Default", "Dark Blue", and "True Black (for OLED)".
* **Theme Color**: Change the accent color from 6 options to match your mood or favorite color.
* **Font Size**: Adjustable in 5 stages from 13px to 18px for best readability.

---

## ◇ Privacy First Design

Your settings, saved words, search history, displayed posts, and similar data are stored on this device. Only when you sign in with a Google account does this extension save your email address, name, profile image, settings, saved words, folders, block settings, and search history to Google's cloud service (Firebase) for sync; displayed posts are not synced. This extension does not collect browsing history or cookies, and never sells your data or uses it for ads.

For details, please see our [Privacy Policy](PRIVACY_EN.md).

---

## ◇ From the Developer

I developed this because "it's troublesome to open a search screen every time" and "I want to watch TV commentary comfortably on my PC".
We always welcome bug reports and feature requests via the link in the settings screen.

---

## ◇ Links

* [Chrome Web Store](https://chromewebstore.google.com/detail/indeiidgljnaokghbdogclapjjngmnkb)
* [Developer's Extensions](https://keigoly.jp/apps)
* [Developer's Official Site](https://keigoly.jp/)
* [GitHub Repository](https://github.com/keigoly/Liatai)
* [Bug Report Form](https://docs.google.com/forms/d/e/1FAIpQLSeUlF5s7vgcG0RrISNrAwLKhMQTvJpndH8e31Z_WHF081McEA/viewform)
