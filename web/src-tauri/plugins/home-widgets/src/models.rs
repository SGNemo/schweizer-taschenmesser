use serde::{Deserialize, Serialize};

/// What the widget „Heute“ shows, worded and cut by the web app (`core/platform/tauri/widgetSnapshot.ts`): the
/// Kotlin side cuts again ([`MAX_LINES`] lines, [`MAX_CHARS`] characters each) and stores nothing else.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodayRequest {
    /// „Heute“, in the app's language.
    #[serde(default)]
    pub heading: String,
    /// Today's open entries, `HH:mm · title` or a title alone; empty while titles are switched off.
    #[serde(default)]
    pub lines: Vec<String>,
    /// Below the lines: „+ 2 weitere“, or „3 Einträge heute“ without titles; may be empty.
    #[serde(default)]
    pub footer: String,
    /// Shown instead of the lines when there are none (and no footer).
    #[serde(default)]
    pub empty: String,
    /// „Stand 14:30“: when the app wrote the snapshot.
    #[serde(default)]
    pub stamp: String,
}

/// Lines the widget shows at most (the Kotlin side has the same limit).
pub const MAX_LINES: usize = 4;
/// Characters of one text at most (the Kotlin side has the same limit).
pub const MAX_CHARS: usize = 60;
