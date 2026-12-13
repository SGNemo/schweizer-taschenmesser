**English** | [Deutsch](passwords.de.md)

# Passwords: the vault

The **Passwords** module is a vault for your logins: user name, password, website, notes, folders and an optional one-time code (TOTP). Everything in it is encrypted with a **master password** (Argon2id, AES-256). The master password and the keys never leave the device; sync and backup contain only encrypted data. The AI assistant, the search, the widgets of other modules and the local interface never see anything from the vault.

The module is optional (switch it on in the module library). It works in the installed apps and in the browser version.

## Master password

- On first opening you set the master password (at least 10 characters) and repeat it. A weak one is accepted if you confirm; Nemo can also suggest several easy-to-remember words instead.
- **It cannot be reset.** Without it nobody can open the entries, not even Nemo. Write it down and keep it apart from the device.
- **Change it** under *Import, export & security → Change master password* (needs the current one).
- **Forgot it?** The only way is *Reset vault*: it deletes the vault on this device and on every device that syncs with it, then you start a new one.

## Locking

The vault locks by itself. Under *Settings → Security*:

- **Lock vault after inactivity:** 1, 5 (default), 15 or 30 minutes.
- **Lock vault when the app is in the background:** immediately (default) or after 30 seconds.
- **Clear copied items from the clipboard:** 10, 30 (default), 60 or 120 seconds after you copy a password, user name or code. If you copied something else meanwhile, that is left alone.

The **Lock** button locks at once.

**Biometric unlock** (fingerprint or face on Android, Windows Hello on Windows; installed apps only) is switched on under *Import, export & security* or while you set up the vault. The master password is not stored for this and always works too; if your fingerprints change, unlock with the master password and turn it on again.

## Entries, folders and one-time codes

- **Add login:** name, user name, password (with strength rating and the *Generator*), website, notes, folders (tags, separated by commas), favourite.
- **Generator:** characters or words (passphrase), length, lowercase, uppercase, digits, symbols, no similar characters (Il1O0), separator. Recently generated passwords are kept only in memory until the vault locks.
- **One-time code (TOTP):** paste the secret key (Base32) or the `otpauth://` link from the website’s setup page. Nemo shows the current code with a countdown; **Copy code** copies it.
- **Keys** on an open entry: U user name, P password, T code, O open website.
- **Search** and the groups *All*, *Favourites* and your folders.

## Check passwords

*Check passwords* looks at all entries on the device and lists passwords that are **weak**, **used more than once** or **older than a year**. No password is shown, sent or stored. The strength check needs the internet once to load its dictionaries; reuse and age work without.

**Leak check (off by default):** if you switch on *Compare passwords with known data leaks* in *Settings → Security*, the check also asks api.pwnedpasswords.com. Only the **first 5 characters of the SHA-1 hash** of each password are sent, never the password.

## Import, export and backup

Under *Import, export & security*:

- **Import CSV** from Bitwarden, KeePass or 1Password. Entries that are already in the vault are skipped, and the result tells you how many were added.
- **Export as Bitwarden CSV** is **plain text**: it contains all passwords unencrypted. Confirm the warning, keep the file only as long as needed and delete it safely afterwards.
- **Export encrypted backup / Import encrypted backup:** a file protected by its own password (separate from the master password). Without that password it cannot be opened. This is the right way to move the vault or to keep a safe copy; see also [Backup](backup.md).

The **Emergency sheet** is a printable page with the steps for an emergency (new device, lost password). It contains no passwords.

## Browser extension

The extension for Brave and other Chromium browsers (Windows app) fills in logins and saves new ones in this vault. It has no vault of its own and does nothing while the vault is locked. Setup: [Browser extension](browser-extension.md); the switch is under *Passwords → Browser extension*. In *Settings → Security* you choose whether it offers logins for the same domain or exactly the same host, and the length and characters of the passwords it suggests.

## Sync and several devices

The vault syncs like everything else, but only as ciphertext. On a second device you unlock it with the same master password. If two devices create a vault at the same time, entries of the second one cannot be read: Nemo shows how many and offers to delete them. See [Sync](sync.md).

Related: [Privacy and security](security.md) · [Modules](modules.md)
