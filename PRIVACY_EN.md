# Privacy Policy

This Privacy Policy describes how user information is handled in the Chrome extension "Riatai!" (リアタイ！; hereinafter referred to as "this Extension").

## 1. Information Handled
If you do not sign in with a Google account, all information saved by this Extension stays only on this device.
The words you search for are sent to Yahoo! Real-time Search to get the results (see "4. Access to External Services").
Signing in is optional. You can use all features without signing in, except syncing with other Chrome browsers.
Only when you sign in with a Google account, your account information and certain data are saved on a server so you can use the same settings across multiple Chrome browsers.
This Extension does not sell your information, use it for advertising, or share it with any third party not listed in this Policy.

## 2. Information Stored on This Device
This Extension saves the following information on this device (within your browser's storage area).

* **Settings:** Language, auto-refresh on/off and interval, which trend tabs are shown and their order, number of trends, theme color, background mode, font size, post count graph period, best posts refresh interval, "Open new windows on top", and "Save displayed posts"
* **Items you register:** Saved words, folders, and block settings (words and user IDs)
* **Search history:** History of words you searched
* **Side-by-side panels (version 2.0.0 and later):** Side-by-side panels, and the search words and time range open in each
* **Screen and sign-in state:** The tab you last opened, whether you have finished the welcome screen, your sign-in state, and similar information that lets you pick up where you left off

### Displayed Posts (version 2.0.0 and later)
* **What is saved:** Search words, post text, post ID, date and time, link, author's name and ID, links to icons and images, reply target, repost and like counts, and hashtags
* **Purpose:** To let you view posts older than 30 days—which are no longer shown by the search source—under "Past posts".
* **No external transmission:** Saved posts are never sent externally.
* **Storage limit:** Up to 1 million posts (about 900 MB). Beyond this limit, the oldest posts are deleted first.
* **How to start or stop:** The first time you search, this Extension asks whether to save posts. Nothing is saved until you choose "Save". You can change your choice anytime under "Save displayed posts" in "Settings".
* **How to delete:** You can delete all saved posts from "Save displayed posts" in "Settings" via "Delete saved posts" ("Delete all"). You can also export them to a file with "Export saved posts" and load them in another browser with "Import saved posts".
* **Removing this Extension:** Removing this Extension deletes all saved posts.

## 3. When Signed In with a Google Account
Signing in with a Google account is optional. If you do not sign in, none of the information below is saved on a server.

* **Storage destination:** Firebase (a cloud service provided by Google), using Firebase Authentication (which manages sign-in) and Cloud Firestore (which stores data).
* **Account information:** Email address, name, profile image link, account identifier, and the dates and times of sign-ins and syncs
* **Synced data:** Settings (excluding those listed under "Not synced" below), saved words, folders, block settings, and search history
* **Information used for syncing:** The date and time the data was updated, and a number that identifies which Chrome made the update (the number is randomly generated and contains no information about your device)
* **Information Firebase handles:** When you sign in, Firebase Authentication also uses your IP address and browser type (user agent) to prevent abuse. For details, see [Privacy and Security in Firebase](https://firebase.google.com/support/privacy).
* **Purpose and access control:** The sole purpose is to let you use the same settings across multiple Chrome browsers. The data can be read and written only while signed in to your own account; other users cannot read or write it. The developer looks at this information only when handling a request from you, such as deleting your data.
* **Not synced:** Displayed posts, side-by-side panels, and the "Open new windows on top" and "Save displayed posts" settings
* **Sign out and deletion:** Selecting "Sign out" stops syncing. Data saved on the server remains after you sign out. If you wish to delete the data on the server, please choose "その他" (Other) in the bug report form listed in "8. Contact" and include the email address you sign in with. Please do not write your email address on GitHub, where anyone can read it.

## 4. Access to External Services
All communications with the external services below are made directly from the user's browser.

* **Yahoo! Real-time Search (`search.yahoo.co.jp`):** Sends your search words and the date and time selected in "Past posts", and receives search results and trends (ranking, popular posts, and train delays). While the "Entertainment", "Sports", or "Anime & games" trend tab is open, this Extension automatically sends words it has preset (such as the Japanese words for "drama" and "professional baseball") and receives posts.
* **Yahoo!'s suggestion service (`assist-search.yahooapis.jp`):** Only when you grant permission, sends the text being typed in the search box and receives search suggestions (without permission, this communication does not take place).
* **Image servers (such as X's `twimg.com`, Yahoo!'s `yimg.jp`, and YouTube's `img.youtube.com`):** Requests images and receives post and trend images, author icons, and preview images for links in posts. Which servers are used depends on the results from Yahoo! Real-time Search.
* **GitHub (`api.github.com`):** Connects when you open the "Settings" screen and receives the latest update information.
* **Google (Firebase):** Only when you sign in with a Google account, sends and receives the information described in "3. When Signed In with a Google Account", and loads your profile image.

In addition, clicking a share button or a link in the "Settings" screen opens the destination website.

## 5. Purpose of Use and Disclosure to Third Parties
Information handled by this Extension is used solely to provide its features on this device and, when signed in, to sync your settings across multiple Chrome browsers.

* This Extension does not sell your information, use it for advertising, or share it with anyone other than the external services listed in this Policy.
* This Extension does not collect your browser viewing history, the contents of pages you view, or cookies.
* This Extension does not include usage analytics or advertising mechanisms.

The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## 6. Changes to This Policy
When the contents of this Privacy Policy change, this page will be updated along with the Last Updated date at the bottom.
When there is a major change in how user information is handled, a notice will also be shown on this Extension's screen.

## 7. Disclaimer
This Extension is an unofficial tool developed by an individual. It has no relationship with Yahoo! JAPAN or LINE Yahoo Corporation.
The developer assumes no responsibility for any damages resulting from the use of this Extension.

## 8. Contact
For inquiries regarding this Privacy Policy or to report bugs, please contact us via the following GitHub repository or the bug report form.

* [GitHub Repository](https://github.com/keigoly/Liatai)
* [Bug Report Form](https://docs.google.com/forms/d/e/1FAIpQLSeUlF5s7vgcG0RrISNrAwLKhMQTvJpndH8e31Z_WHF081McEA/viewform)

---
Last Updated: 2026-12-25
