//! The few texts the native shell shows before (or outside) the web app: the OAuth result page in
//! the browser and the "WebView2 missing" dialog. The web app's catalogs are not reachable there, so
//! each text exists here in the active UI languages (German, English); the language comes from the
//! browser's `Accept-Language` header or from the operating system. Spanish, French and Brazilian
//! Portuguese are frozen (docs/i18n/FROZEN.md): their texts stay below but are never picked, so a
//! device in one of them gets English, like the web app.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lang {
    De,
    En,
    #[allow(dead_code)] // frozen (docs/i18n/FROZEN.md)
    Es,
    #[allow(dead_code)] // frozen
    Fr,
    #[allow(dead_code)] // frozen
    Pt,
}

impl Lang {
    /// BCP 47 tag for `<html lang>`.
    pub fn tag(self) -> &'static str {
        match self {
            Lang::De => "de",
            Lang::En => "en",
            Lang::Es => "es",
            Lang::Fr => "fr",
            Lang::Pt => "pt-BR",
        }
    }

    /// The app language the page reports (`de`, `en`, or a longer tag); anything else is `None`
    /// and the caller falls back to the system language.
    pub fn from_app(tag: &str) -> Option<Lang> {
        let primary = tag.split('-').next().unwrap_or("").to_ascii_lowercase();
        Lang::from_primary(&primary)
    }

    fn from_primary(code: &str) -> Option<Lang> {
        match code {
            "de" => Some(Lang::De),
            "en" => Some(Lang::En),
            // es, fr, pt are frozen: not matched, the fallback is English.
            _ => None,
        }
    }
}

/// First supported language of an `Accept-Language` value ("de-CH,de;q=0.9,en;q=0.8"), else English.
/// Quality values are respected; ties keep the header order.
pub fn from_accept_language(header: &str) -> Lang {
    let mut best: Option<(f32, usize, Lang)> = None;
    for (index, part) in header.split(',').enumerate() {
        let mut pieces = part.trim().split(';');
        let tag = pieces.next().unwrap_or("").trim().to_ascii_lowercase();
        let q = pieces
            .find_map(|p| {
                p.trim()
                    .strip_prefix("q=")
                    .and_then(|v| v.parse::<f32>().ok())
            })
            .unwrap_or(1.0);
        let primary = tag.split('-').next().unwrap_or("");
        if let Some(lang) = Lang::from_primary(primary) {
            let better = match best {
                None => true,
                Some((bq, bi, _)) => q > bq || (q == bq && index < bi),
            };
            if better && q > 0.0 {
                best = Some((q, index, lang));
            }
        }
    }
    best.map(|(_, _, l)| l).unwrap_or(Lang::En)
}

/// `Accept-Language` of a raw HTTP request (headers are case-insensitive).
pub fn accept_language_of(request: &str) -> Lang {
    request
        .lines()
        .skip(1)
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            name.trim()
                .eq_ignore_ascii_case("accept-language")
                .then(|| value.trim().to_string())
        })
        .map(|v| from_accept_language(&v))
        .unwrap_or(Lang::En)
}

/// Windows primary language id (low 10 bits of a LANGID) → language.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn from_windows_langid(langid: u16) -> Lang {
    match langid & 0x3ff {
        0x07 => Lang::De,
        // Spanish (0x0a), French (0x0c), Portuguese (0x16) are frozen: English.
        _ => Lang::En,
    }
}

/// OAuth result page: (finished, not finished).
pub fn oauth_page(lang: Lang) -> (&'static str, &'static str) {
    match lang {
        Lang::De => (
            "Die Anmeldung ist abgeschlossen. Du kannst dieses Fenster schließen und zu Nemo zurückkehren.",
            "Die Anmeldung wurde nicht abgeschlossen. Du kannst dieses Fenster schließen und es in Nemo erneut versuchen.",
        ),
        Lang::En => (
            "You're signed in. You can close this window and go back to Nemo.",
            "The sign-in was not completed. You can close this window and try again in Nemo.",
        ),
        Lang::Es => (
            "Has iniciado sesión. Puedes cerrar esta ventana y volver a Nemo.",
            "No se completó el inicio de sesión. Puedes cerrar esta ventana e intentarlo de nuevo en Nemo.",
        ),
        Lang::Fr => (
            "Vous êtes connecté. Vous pouvez fermer cette fenêtre et revenir à Nemo.",
            "La connexion n'a pas abouti. Vous pouvez fermer cette fenêtre et réessayer dans Nemo.",
        ),
        Lang::Pt => (
            "Você entrou. Pode fechar esta janela e voltar ao Nemo.",
            "O login não foi concluído. Você pode fechar esta janela e tentar de novo no Nemo.",
        ),
    }
}

/// "WebView2 missing" dialog: (title, text).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn webview2_dialog(lang: Lang) -> (&'static str, &'static str) {
    match lang {
        Lang::De => (
            "Nemo – WebView2 fehlt",
            "Nemo braucht die Microsoft-Komponente „WebView2“, die auf diesem Computer nicht gefunden wurde.\n\nKlicke auf „OK“, um die Download-Seite zu öffnen. Installiere dort die „Evergreen Bootstrapper“-Version und starte Nemo danach erneut.",
        ),
        Lang::En => (
            "Nemo – WebView2 is missing",
            "Nemo needs the Microsoft component \"WebView2\", which was not found on this computer.\n\nClick \"OK\" to open the download page. Install the \"Evergreen Bootstrapper\" version there, then start Nemo again.",
        ),
        Lang::Es => (
            "Nemo – falta WebView2",
            "Nemo necesita el componente de Microsoft «WebView2», que no se encontró en este equipo.\n\nHaz clic en «Aceptar» para abrir la página de descarga. Instala allí la versión «Evergreen Bootstrapper» y vuelve a iniciar Nemo.",
        ),
        Lang::Fr => (
            "Nemo – WebView2 manquant",
            "Nemo a besoin du composant Microsoft « WebView2 », introuvable sur cet ordinateur.\n\nCliquez sur « OK » pour ouvrir la page de téléchargement. Installez-y la version « Evergreen Bootstrapper », puis relancez Nemo.",
        ),
        Lang::Pt => (
            "Nemo – falta o WebView2",
            "O Nemo precisa do componente da Microsoft \"WebView2\", que não foi encontrado neste computador.\n\nClique em \"OK\" para abrir a página de download. Instale lá a versão \"Evergreen Bootstrapper\" e inicie o Nemo de novo.",
        ),
    }
}

/// "Really quit?" question shown when the main window is closed: (title, text, quit, cancel).
pub fn quit_dialog(lang: Lang) -> (&'static str, &'static str, &'static str, &'static str) {
    match lang {
        Lang::De => (
            "Nemo beenden?",
            "Nemo wird komplett beendet; das Tastenkürzel zum schnellen Erfassen ist dann nicht mehr aktiv.",
            "Beenden",
            "Abbrechen",
        ),
        Lang::En => (
            "Quit Nemo?",
            "Nemo will close completely; the quick capture hotkey will no longer be active.",
            "Quit",
            "Cancel",
        ),
        Lang::Es => (
            "¿Cerrar Nemo?",
            "Nemo se cerrará por completo; el atajo de captura rápida dejará de estar activo.",
            "Cerrar",
            "Cancelar",
        ),
        Lang::Fr => (
            "Quitter Nemo ?",
            "Nemo sera complètement fermé ; le raccourci de saisie rapide ne sera plus actif.",
            "Quitter",
            "Annuler",
        ),
        Lang::Pt => (
            "Sair do Nemo?",
            "O Nemo será fechado por completo; o atalho de captura rápida deixará de funcionar.",
            "Sair",
            "Cancelar",
        ),
    }
}

// ---- remote control (src/remote.rs) ----
//
// German and English only: the frozen languages get English, like everywhere else.

use ::lan_sync::input::wire::Level;

fn german(lang: Lang) -> bool {
    lang == Lang::De
}

/// The confirmation at the PC before remote control is widened: (title, allow, cancel).
pub fn remote_dialog(lang: Lang) -> (&'static str, &'static str, &'static str) {
    if german(lang) {
        ("Fernsteuerung erlauben?", "Erlauben", "Abbrechen")
    } else {
        ("Allow remote control?", "Allow", "Cancel")
    }
}

/// The confirmation of a pairing at the PC (H6): (title, pair, cancel). Native, so the page
/// cannot answer it.
pub fn pair_dialog(lang: Lang) -> (&'static str, &'static str, &'static str) {
    if german(lang) {
        ("Gerät koppeln?", "Koppeln", "Abbrechen")
    } else {
        ("Pair device?", "Pair", "Cancel")
    }
}

/// A device that sent no name, in the middle of the pairing question.
pub fn pair_unnamed(lang: Lang) -> &'static str {
    if german(lang) {
        "Das Gerät"
    } else {
        "The device"
    }
}

/// The question: the device's name and the code to compare with the phone (groups of three).
pub fn pair_question(lang: Lang, name: &str, code: &str) -> String {
    let grouped: String = code
        .chars()
        .enumerate()
        .flat_map(|(i, c)| (i > 0 && i % 3 == 0).then_some(' ').into_iter().chain([c]))
        .collect();
    if german(lang) {
        format!("{name} möchte mit diesem PC abgleichen.\n\nCode: {grouped}\n\nKoppeln nur, wenn das Gerät genau diesen Code zeigt.")
    } else {
        format!("{name} wants to sync with this PC.\n\nCode: {grouped}\n\nPair only if the device shows exactly this code.")
    }
}

/// The confirmation before a device may exchange messages and links with this PC (device exchange):
/// (title, allow, cancel).
pub fn exchange_dialog(lang: Lang) -> (&'static str, &'static str, &'static str) {
    if german(lang) {
        ("Austausch erlauben?", "Erlauben", "Abbrechen")
    } else {
        ("Allow Device drop?", "Allow", "Cancel")
    }
}

/// The question itself, for one device or several (names joined).
pub fn exchange_question(lang: Lang, names: &str) -> String {
    if german(lang) {
        format!("{names} darf dir Nachrichten und Links schicken und bekommt, was du an dieses Gerät sendest. Nur im Heimnetz.")
    } else {
        format!("{names} may send you messages and links and receives what you send to it. Home network only.")
    }
}

/// A paired device without a name.
pub fn exchange_unnamed(lang: Lang) -> &'static str {
    if german(lang) {
        "Dein Handy"
    } else {
        "Your phone"
    }
}

/// The confirmation before the notice of a mouse/keyboard session is switched off:
/// (title, switch off, cancel).
pub fn remote_quiet_dialog(lang: Lang) -> (&'static str, &'static str, &'static str) {
    if german(lang) {
        ("Benachrichtigung ausschalten?", "Ausschalten", "Abbrechen")
    } else {
        ("Switch the notification off?", "Switch off", "Cancel")
    }
}

/// What switching the notice off means, and what stays.
pub fn remote_ask_quiet(lang: Lang) -> &'static str {
    if german(lang) {
        "Nemo meldet dann nicht mehr, wenn ein Gerät beginnt, Maus und Tastatur dieses PCs zu steuern.\n\nDas Symbol im Tray zeigt die Fernsteuerung weiterhin an, und dort lässt sie sich beenden."
    } else {
        "Nemo will then no longer tell you when a device starts to control this PC's mouse and keyboard.\n\nThe tray icon still shows remote control, and it can be ended there."
    }
}

fn remote_level(lang: Lang, level: Level) -> &'static str {
    match (german(lang), level) {
        (true, Level::Full) => "Maus und Tastatur, dazu Medien, Lautstärke und das Sperren des PCs",
        (true, _) => "Medien, Lautstärke und das Sperren des PCs",
        (false, Level::Full) => "mouse and keyboard, plus media, volume and locking the PC",
        (false, _) => "media, volume and locking the PC",
    }
}

/// A device that claimed no usable name; `id` is the start of its id.
pub fn remote_unnamed(lang: Lang, id: &str) -> String {
    if german(lang) {
        format!("Gerät ohne Namen ({id})")
    } else {
        format!("Device without a name ({id})")
    }
}

/// First line of the question for one device: the name alone behind a fixed label. `name` is
/// already plain text.
pub fn remote_ask_device(lang: Lang, name: &str) -> String {
    if german(lang) {
        format!("Gerät: {name}")
    } else {
        format!("Device: {name}")
    }
}

/// What that device may do afterwards.
pub fn remote_ask_level(lang: Lang, level: Level) -> &'static str {
    match (german(lang), level) {
        (true, Level::Full) => {
            "Dieses Gerät darf danach Maus und Tastatur dieses PCs steuern, dazu Medien, Lautstärke und das Sperren des PCs."
        }
        (true, _) => {
            "Dieses Gerät darf danach Medien und Lautstärke dieses PCs steuern und den PC sperren."
        }
        (false, Level::Full) => {
            "This device may then control the mouse and keyboard of this PC, plus media, volume and locking the PC."
        }
        (false, _) => "This device may then control media and volume of this PC and lock the PC.",
    }
}

pub fn remote_ask_unpause(lang: Lang) -> &'static str {
    if german(lang) {
        "Das Gerät ist zurzeit pausiert und wird wieder eingeschaltet."
    } else {
        "The device is paused right now and will be switched on again."
    }
}

pub fn remote_ask_no_unlock(lang: Lang) -> &'static str {
    if german(lang) {
        "Maus und Tastatur gehen dann auch, ohne das Handy vorher zu entsperren."
    } else {
        "Mouse and keyboard will then work without unlocking the phone first."
    }
}

/// The line in a device's question when it may switch the PC off afterwards.
pub fn remote_ask_power(lang: Lang) -> &'static str {
    if german(lang) {
        "Es darf diesen PC außerdem ausschalten, neu starten, in den Energiesparmodus schicken und abmelden – jedes Mal erst nach 10 Sekunden, in denen du hier abbrechen kannst."
    } else {
        "It may also switch this PC off, restart it, put it to sleep and sign out – each time only after 10 seconds in which you can cancel here."
    }
}

/// The line in a device's question when it may start programs of the PC's list afterwards.
pub fn remote_ask_programs(lang: Lang) -> &'static str {
    if german(lang) {
        "Es darf außerdem die Programme starten, die hier unter Einstellungen → Verbindungen → Fernsteuerung stehen."
    } else {
        "It may also start the programs listed here under Settings → Connections → Remote control."
    }
}

/// The file dialog for a new entry of the program list: (title, filter name).
pub fn remote_program_pick(lang: Lang) -> (&'static str, &'static str) {
    if german(lang) {
        ("Programm auswählen", "Programme und Verknüpfungen")
    } else {
        ("Choose a program", "Programs and shortcuts")
    }
}

/// Device exchange (package 2c): the titles of Rust's own dialogs at the PC.
pub fn exchange_pick_title(lang: Lang) -> &'static str {
    if german(lang) {
        "Dateien zum Senden auswählen"
    } else {
        "Choose files to send"
    }
}

pub fn exchange_folder_title(lang: Lang) -> &'static str {
    if german(lang) {
        "Ordner für empfangene Dateien"
    } else {
        "Folder for received files"
    }
}

/// The confirmation before an entry joins the program list: (title, allow, cancel).
pub fn remote_program_dialog(lang: Lang) -> (&'static str, &'static str, &'static str) {
    if german(lang) {
        ("Programm freigeben?", "Freigeben", "Abbrechen")
    } else {
        ("Allow this program?", "Allow", "Cancel")
    }
}

/// What adding an entry means: the sentence, the full path on a line of its own (so the owner
/// sees which file it really is) and, for a shortcut, what it starts with. `name` and `path` are
/// already plain text.
pub fn remote_ask_program(lang: Lang, name: &str, path: &str, shortcut: bool) -> String {
    let mut text = if german(lang) {
        format!("{name} kann danach von Handys mit der Freigabe gestartet werden.\n\n{path}")
    } else {
        format!("{name} can then be started by phones that are allowed to.\n\n{path}")
    };
    if shortcut {
        text.push_str("\n\n");
        text.push_str(if german(lang) {
            "Verknüpfung: startet mit den in ihr gespeicherten Angaben."
        } else {
            "Shortcut: starts with the details saved in it."
        });
    }
    text
}

/// The countdown's one sentence: who, what, in how many seconds. `name` is already plain text.
pub fn power_countdown(
    lang: Lang,
    name: &str,
    act: crate::remote_power::Act,
    seconds: u64,
) -> String {
    use crate::remote_power::Act;
    if german(lang) {
        let s = if seconds == 1 {
            "1 Sekunde".to_owned()
        } else {
            format!("{seconds} Sekunden")
        };
        match act {
            Act::ShutDown => format!("{name} schaltet diesen PC in {s} aus."),
            Act::Restart => format!("{name} startet diesen PC in {s} neu."),
            Act::Sleep => format!("{name} schickt diesen PC in {s} in den Energiesparmodus."),
            Act::Hibernate => format!("{name} schickt diesen PC in {s} in den Ruhezustand."),
            Act::SignOut => format!("{name} meldet dich in {s} ab."),
        }
    } else {
        let s = if seconds == 1 {
            "1 second".to_owned()
        } else {
            format!("{seconds} seconds")
        };
        match act {
            Act::ShutDown => format!("{name} will switch this PC off in {s}."),
            Act::Restart => format!("{name} will restart this PC in {s}."),
            Act::Sleep => format!("{name} will put this PC to sleep in {s}."),
            Act::Hibernate => format!("{name} will hibernate this PC in {s}."),
            Act::SignOut => format!("{name} will sign you out in {s}."),
        }
    }
}

/// The quiet line under it: what happens to open programs (nothing is forced).
pub fn power_note(lang: Lang, act: crate::remote_power::Act) -> &'static str {
    use crate::remote_power::Act;
    match (german(lang), act) {
        (true, Act::Sleep | Act::Hibernate) => "Offene Programme bleiben, wie sie sind.",
        (true, _) => "Fragt ein Programm noch nach dem Speichern, wartet Windows auf dich.",
        (false, Act::Sleep | Act::Hibernate) => "Open programs stay as they are.",
        (false, _) => "If a program still asks about saving, Windows waits for you.",
    }
}

pub fn power_cancel(lang: Lang) -> &'static str {
    if german(lang) {
        "Abbrechen"
    } else {
        "Cancel"
    }
}

/// The title of the countdown window before a power action.
pub fn power_title(lang: Lang) -> &'static str {
    if german(lang) {
        "Nemo – Fernsteuerung"
    } else {
        "Nemo – remote control"
    }
}

/// "Last contact" in whole days: no clock format, so no locale is needed.
pub fn remote_last_contact(lang: Lang, last_seen: Option<u64>, now: u64) -> String {
    let days = last_seen.map(|seen| now.saturating_sub(seen) / 86_400);
    match (german(lang), days) {
        (true, None) => "Letzter Kontakt: noch nie verbunden.".to_owned(),
        (true, Some(0)) => "Letzter Kontakt: in den letzten 24 Stunden.".to_owned(),
        (true, Some(1)) => "Letzter Kontakt: vor einem Tag.".to_owned(),
        (true, Some(n)) => format!("Letzter Kontakt: vor {n} Tagen."),
        (false, None) => "Last contact: never connected yet.".to_owned(),
        (false, Some(0)) => "Last contact: within the last 24 hours.".to_owned(),
        (false, Some(1)) => "Last contact: one day ago.".to_owned(),
        (false, Some(n)) => format!("Last contact: {n} days ago."),
    }
}

/// First line of the question for the master switch.
pub fn remote_ask_switch(lang: Lang) -> &'static str {
    if german(lang) {
        "Die Fernsteuerung dieses PCs wird eingeschaltet. Diese Geräte dürfen ihn dann steuern:"
    } else {
        "Remote control of this PC will be switched on. These devices may then control it:"
    }
}

/// One device of that list: the name alone on a labelled line (a name holds no line break), what
/// it may do on the line below.
pub fn remote_ask_switch_line(lang: Lang, name: &str, level: Level) -> String {
    format!(
        "{}\n      {}",
        remote_ask_device(lang, name),
        remote_level(lang, level)
    )
}

pub fn remote_ask_more(lang: Lang, more: usize) -> String {
    if german(lang) {
        format!("… und {more} weitere.")
    } else {
        format!("… and {more} more.")
    }
}

/// Longest device name in the notice; a longer one is cut. A toast shows about four short
/// lines, and the way to end it must stay in view.
pub const NOTICE_NAME_CHARS: usize = 24;

/// The notice when a device starts to control mouse and keyboard: (title, text). `name` is
/// already plain text; `named` = it is the device's own name (then it stands in quotes behind a
/// fixed label, so it cannot read as part of the sentence), not the label of a nameless device.
/// It says what happens and how to end it (the tray entry by its own label); no alarm.
pub fn remote_notice(lang: Lang, name: &str, named: bool) -> (&'static str, String) {
    let end = remote_end_label(lang);
    let mut short: String = name.chars().take(NOTICE_NAME_CHARS).collect();
    if !named {
        // our own label for a nameless device: short by construction
        short = name.to_owned();
    } else if name.chars().count() > NOTICE_NAME_CHARS {
        short.truncate(short.trim_end().len());
        short.push('…');
    }
    let german = german(lang);
    let who = match (named, german) {
        (true, true) => format!("Das Gerät „{short}“"),
        (true, false) => format!("The device “{short}”"),
        (false, _) => short,
    };
    if german {
        (
            "Fernsteuerung",
            format!("{who} steuert jetzt Maus und Tastatur. Beenden: Rechtsklick auf das Nemo-Symbol im Tray, dann „{end}“."),
        )
    } else {
        (
            "Remote control",
            format!("{who} now controls mouse and keyboard. To end it: right-click the Nemo icon in the tray, then “{end}”."),
        )
    }
}

/// The tray entry while a device controls this PC.
pub fn remote_end_label(lang: Lang) -> &'static str {
    if german(lang) {
        "Fernsteuerung beenden"
    } else {
        "End remote control"
    }
}

/// Tray entry while the torrent engine runs (DL2): visible with the window closed, one click stops it.
pub fn torrent_running_label(lang: Lang) -> &'static str {
    if german(lang) {
        "Torrent läuft – beenden"
    } else {
        "Torrent running – stop"
    }
}

/// Under that entry, not clickable: what the click also does.
pub fn remote_end_hint(lang: Lang) -> &'static str {
    if german(lang) {
        "Danach bleibt das Gerät pausiert, bis du es hier wieder einschaltest"
    } else {
        "Afterwards the device stays paused until you switch it on here"
    }
}

/// The tray tooltip while a device controls this PC: who controls comes first (Windows cuts long
/// tooltips at the end), the page's text – capped – after it. `name` is already plain text.
pub fn remote_tooltip(lang: Lang, base: &str, name: &str) -> String {
    let base: String = base.chars().take(40).collect();
    if german(lang) {
        format!("Wird ferngesteuert von {name} – {base}")
    } else {
        format!("Remote controlled by {name} – {base}")
    }
}

/// Models page: the title of the shell's own dialog for "Eigene GGUF-Datei hinzufügen".
#[cfg_attr(not(all(local_llm_built, desktop)), allow(dead_code))]
pub fn llm_import_title(lang: Lang) -> &'static str {
    if german(lang) {
        "GGUF-Modelldatei auswählen"
    } else {
        "Choose a GGUF model file"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_best_supported_language() {
        assert_eq!(from_accept_language("de-CH,de;q=0.9,en;q=0.8"), Lang::De);
        assert_eq!(from_accept_language("en;q=0.4,de-AT;q=0.9"), Lang::De);
        // Frozen languages are skipped: the next active one, else English.
        assert_eq!(from_accept_language("fr,de;q=0.5"), Lang::De);
        assert_eq!(from_accept_language("ja,fr;q=0.7,en;q=0.5"), Lang::En);
        assert_eq!(from_accept_language("pt-PT"), Lang::En);
        assert_eq!(from_accept_language("ja,ko"), Lang::En);
        assert_eq!(from_accept_language(""), Lang::En);
    }

    #[test]
    fn reads_the_header_from_a_request() {
        let req = "GET /callback HTTP/1.1\r\nHost: 127.0.0.1\r\naccept-language: de-DE,de\r\n\r\n";
        assert_eq!(accept_language_of(req), Lang::De);
        let frozen = "GET /callback HTTP/1.1\r\naccept-language: es-ES,es\r\n\r\n";
        assert_eq!(accept_language_of(frozen), Lang::En);
        assert_eq!(accept_language_of("GET / HTTP/1.1\r\n\r\n"), Lang::En);
    }

    #[test]
    fn the_app_language_is_one_of_the_active_ones_or_nothing() {
        assert_eq!(Lang::from_app("de"), Some(Lang::De));
        assert_eq!(Lang::from_app("en-GB"), Some(Lang::En));
        assert_eq!(Lang::from_app("EN"), Some(Lang::En));
        for other in ["", "fr", "pt-BR", "x", "de_DE; drop"] {
            assert_eq!(Lang::from_app(other), None, "{other:?}");
        }
    }

    #[test]
    fn maps_windows_language_ids() {
        assert_eq!(from_windows_langid(0x0407), Lang::De);
        assert_eq!(from_windows_langid(0x0807), Lang::De);
        assert_eq!(from_windows_langid(0x0409), Lang::En);
        assert_eq!(from_windows_langid(0x0416), Lang::En); // Portuguese: frozen
        assert_eq!(from_windows_langid(0x040c), Lang::En); // French: frozen
        assert_eq!(from_windows_langid(0x0411), Lang::En);
    }

    #[test]
    fn every_language_has_every_text() {
        // Frozen languages included: their texts are kept for re-activation.
        for lang in [Lang::De, Lang::En, Lang::Es, Lang::Fr, Lang::Pt] {
            let (ok, fail) = oauth_page(lang);
            let (title, text) = webview2_dialog(lang);
            assert!(ok.contains("Nemo") && fail.contains("Nemo"));
            assert!(title.contains("WebView2") && text.contains("WebView2"));
            let (qt, qx, qq, qc) = quit_dialog(lang);
            assert!(qt.contains("Nemo") && qx.contains("Nemo"));
            assert!(!qq.is_empty() && !qc.is_empty());
        }
    }

    #[test]
    fn remote_texts_exist_in_both_active_languages_and_frozen_ones_get_english() {
        for lang in [Lang::De, Lang::En, Lang::Es, Lang::Fr, Lang::Pt] {
            let (title, allow, cancel) = remote_dialog(lang);
            assert!(!title.is_empty() && !allow.is_empty() && !cancel.is_empty());
            assert_ne!(allow, cancel);
            assert!(remote_ask_device(lang, "X").ends_with('X'));
            assert!(remote_unnamed(lang, "ab12").contains("ab12"));
            for level in [Level::Media, Level::Full] {
                assert!(remote_ask_switch_line(lang, "X", level).contains('X'));
            }
            assert_ne!(
                remote_ask_level(lang, Level::Media),
                remote_ask_level(lang, Level::Full)
            );
            let tip = remote_tooltip(lang, &"N".repeat(300), "X");
            assert!(tip.contains('X') && tip.chars().count() < 100);
            assert!(!remote_end_label(lang).is_empty() && !remote_end_hint(lang).is_empty());
            let (title, off, cancel) = remote_quiet_dialog(lang);
            assert!(!title.is_empty() && !off.is_empty() && !cancel.is_empty());
            // it says what stays: the tray
            assert!(
                remote_ask_quiet(lang).contains("Tray") || remote_ask_quiet(lang).contains("tray")
            );
            let (title, text) = remote_notice(lang, "X", true);
            assert!(!title.is_empty() && !text.contains('!'));
            // the name in quotes behind a label, and the tray entry by the label the tray shows
            assert!(text.contains("„X“") || text.contains("“X”"));
            assert!(text.contains(remote_end_label(lang)));
            // a nameless device is not quoted as if its label were a name
            let (_, nameless) = remote_notice(lang, &remote_unnamed(lang, "ab12"), false);
            assert!(nameless.starts_with(&remote_unnamed(lang, "ab12")));
            // the longest name is cut, so the way to end it stays in view of a toast
            let (_, long) = remote_notice(lang, &"W".repeat(40), true);
            assert!(long.chars().count() <= 150 && long.contains('…'));
            assert!(long.contains(remote_end_label(lang)));
        }
        assert_eq!(remote_dialog(Lang::Fr), remote_dialog(Lang::En));
        assert_ne!(remote_dialog(Lang::De), remote_dialog(Lang::En));
    }

    #[test]
    fn adding_a_program_shows_the_full_path_on_its_own_line_and_says_what_a_shortcut_does() {
        let path = r"C:\Users\A\Desktop\Spiel.exe";
        for lang in [Lang::De, Lang::En] {
            let exe = remote_ask_program(lang, "Spiel", path, false);
            let lines: Vec<&str> = exe.lines().collect();
            assert!(lines[0].starts_with("Spiel "), "{exe}");
            assert!(lines.contains(&path), "the path alone on a line: {exe}");
            assert!(!exe.contains("Verknüpfung") && !exe.contains("Shortcut"));
            let lnk = remote_ask_program(lang, "Spiel", r"C:\x\Spiel.lnk", true);
            assert!(lnk.lines().any(|l| l == r"C:\x\Spiel.lnk"));
            assert!(lnk.ends_with(if lang == Lang::De {
                "Verknüpfung: startet mit den in ihr gespeicherten Angaben."
            } else {
                "Shortcut: starts with the details saved in it."
            }));
            // the way to the list, as the settings page names it
            assert!(remote_ask_programs(lang).contains(if lang == Lang::De {
                "Einstellungen → Verbindungen → Fernsteuerung"
            } else {
                "Settings → Connections → Remote control"
            }));
        }
    }

    #[test]
    fn last_contact_counts_whole_days_and_never_goes_negative() {
        let day = 86_400;
        assert!(remote_last_contact(Lang::De, None, 5).contains("noch nie"));
        assert!(remote_last_contact(Lang::De, Some(100), 100 + day - 1).contains("24 Stunden"));
        assert!(remote_last_contact(Lang::De, Some(100), 100 + day).contains("einem Tag"));
        assert!(remote_last_contact(Lang::En, Some(100), 100 + 9 * day).contains("9 days"));
        // a clock set back: counted as now
        assert!(remote_last_contact(Lang::En, Some(500), 100).contains("24 hours"));
    }
}
