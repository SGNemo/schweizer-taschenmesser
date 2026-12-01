**English** | [Deutsch](exchange.de.md)

# Device drop: notes, links, the clipboard and files between phone and PC

With Device drop (German: „Austausch“) you send yourself a note, a link, the phone's clipboard, photos and other files between your Android phone and your Windows PC – at home on the same Wi-Fi, over the pairing you already have. No server, no cloud, no mobile data.

Device drop is still work in progress. To see it, turn on _Settings → Appearance → Show work in progress_ **on the PC and on the phone**.

## What you need

- Nemo on a Windows PC and on an Android phone, paired on your home network: [Sync → On your home network with your PC](sync.md#on-your-home-network-with-your-pc-no-server-needed).
- Nemo runs on the PC, and phone and PC are on the same Wi-Fi.

## Switching it on

1. **PC:** turn on _Device drop_ in the module library and open it.
2. **PC:** _Turn on Device drop_, with a tick at your phone. Windows asks once more in a window of its own.
3. **Phone:** turn on _Device drop_ in the module library.

Pairing alone is not enough: only a phone you allowed at the PC may send to it. You can pause it there with one click.

## Sending

| What                  | How                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A note or a link      | Type it into the field on the _Device drop_ page → _Send_. From _Notes_, _Bookmarks_ and the browser: menu „⋯“ → _Send to your phone_ / _Send to your PC_.                                             |
| The phone's clipboard | Phone: _Device drop_ → _Send clipboard_ (one tap). The PC shows it as a card with _Copy_.                                                                                                              |
| Photos and files      | Phone: in the gallery or file manager _Share_ → _Nemo_ → _Send to your PC_; or on the page the plus. PC: drag files onto the page, or _File_. Several at once get one line (“3 files go to your PC.”). |

What cannot go out yet waits: the card says when it goes (“as soon as you are on your home network …”). Cards stay for 30 days; files stay in their folder.

## Where files land

- **PC:** in `Downloads\Nemo` (another folder: on the page, _Change folder …_). _Show in folder_ always works; _Open_ only for common types such as photos, music, video, PDF and Office files.
- **Phone:** inside Nemo. _Share_ hands a file to another app, _Save as …_ puts it where you choose. Received files may take up to 2 GB on the phone; when it gets tight, the page says so. _Remove card and file_ on the phone deletes the file there – save first what you want to keep.

## Notifications

On the PC Device drop can tell you when something arrives: _Notify when something arrives_ in the module settings or under _Settings → Notifications → Calm reminders_. It is **off** until you switch it on. Several things in a short time make one notification; it says only how many (“New from your phone: 2 files”), never a text or a file name. Quiet hours and the hourly limit apply. The phone shows news on the page and in the widget, without a notification.

## Limits

- A file may be up to 4 GB. Over 100 MB, or after 1 GB from the same device on one day, the receiving side asks first (_Accept_).
- Up to 20 files at once from the share menu. Folders do not go: pack them as a ZIP.
- Only on your home Wi-Fi, only between the PC and its paired phones.

## What never happens

- Nemo never opens or runs a received file by itself. Programs, scripts, shortcuts and unknown types only get _Show in folder_.
- The clipboard is read only when you tap _Send clipboard_ – never in the background. If the app you copied from marked it confidential, Nemo asks first. A password Nemo copied itself is never sent. The PC never writes its clipboard by itself: you click _Copy_. Copied phone text stays there for one minute and stays out of the clipboard history.
- Nothing goes over a server, the internet or mobile data. Nothing from the password vault can be sent. Contents and file names never go into a log, a bug report or the AI assistant.
