**English** | [Deutsch](google.de.md)

# Google: your own client ID (calendar and mail)

Nemo can show your Google calendars and read your mail (Mail module, search for invoices, subscriptions, events and contracts). It ships **no Google key of its own**: you create a free “app” in your own Google account, once, and Nemo signs in through it. That way nothing runs through anybody else’s account, and you decide what it may do. Works in the **Windows app** only for now (the sign-in needs a loopback address on your PC); the connection itself is still in progress.

A few minutes, once:

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and sign in with the Google account whose calendar and mail you want to use. Create a **new project** (any name, for example “Nemo”).
2. Open **APIs & Services → Library**, search for **Google Calendar API** and **Gmail API** and click *Enable* on both. Enable only what you want to use: without the Gmail API, mail does not work; without the Calendar API, the calendar does not.
3. Set up the **consent screen** (called *Google Auth Platform* in newer consoles): type **External**, any app name, your own e-mail address as contact. Under *Audience* (older consoles: *Test users*) **add your own Google account**. A project that is not published only works for the accounts listed there.
4. Open **Credentials → Create credentials → OAuth client ID**, choose the type **Desktop app**, any name. Copy the **Client ID** and the **Client secret**. For desktop apps Google asks for the secret too, but does not treat it as confidential.
5. In Nemo: *Settings → Connections → Google*, paste both values and press **Save**. Both stay on this device, in the secret store of your system, and are never part of a backup or sync.
6. Choose what Nemo may do (see below) and click **Connect**. Your browser opens Google. Because your app is not verified by Google, a warning appears (“Google hasn’t verified this app”): that is your own app, click *Advanced* and continue. Allow access; Nemo then shows your calendars or mail.

## What Nemo may do

You pick the permissions per feature before you connect, and you can change them later:

- **Calendar:** show events of your Google calendars. Read-only.
- **Emails:** read mail in the Mail module and search on demand for bills, subscriptions, events and contracts. Read-only.
- **Manage mail** (off by default): mark as read, archive, label, move to the trash, save drafts – each time only after you confirm; nothing is deleted for good. Note: with this permission Google technically also allows sending; Nemo still sends only with “Send mail” switched on and after you confirm.
- **Send mail** (off by default): send new mail, replies and forwards in your name, only when you confirm “Send”, with a short time to take it back.

“Permissions of this connection” (in the setup assistant, step *Link accounts*) lists the exact Google scopes per feature. If a permission is missing later, use **Sign in again**.

## Good to know

- **“Testing” runs out after 7 days.** If your project is in the status *Testing* on the consent screen, Google ends the sign-in after 7 days. Set the project to **In production** (“Publish app”) so you do not have to sign in every week. You do not have to submit it for verification for your own use; the warning in step 6 stays.
- **Several accounts** are possible: *Add another account* in the Google card. They share the same client ID.
- **Disconnect** revokes the access at Google and deletes the stored sign-in data from this device. Your own Google app stays; you can delete it in the Cloud Console.
- **What leaves the device:** only calls to Google, for the permissions you gave. Of your mail, Nemo reads sender, subject, date and the preview line for the search; the text of a mail only when you open it. The mail text is never saved by the search and never sent to an AI.
- **Errors:** “The service does not know this client ID” means a typo or a client that was deleted; enter the ID again. “Access blocked” on Google’s page: step 3 – your account must be in the list of test users.

On your phone and in the browser the sign-in does not work; events arrive there through sync or a calendar subscription (an iCalendar link, no login).

Related: [Modules](modules.md) · [Privacy and security](security.md) · [Spotify](spotify.md) (same idea, own Client ID)
