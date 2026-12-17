use serde::{Deserialize, Serialize};

/// What another app shared. Apps differ in what they fill: a browser sends a title and the link
/// as text, a messenger only text. A launcher shortcut or the quick-settings tile sets only `open`
/// (`capture`, `search` or `today`; the Kotlin side passes nothing else). Files for the device
/// exchange (package 3) come as a count only: `files` held (at most 20), `left` left out; nothing
/// of them is read before the shell's `copy_shared`.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SharedContent {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub open: Option<String>,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub files: u32,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub left: u32,
}

fn is_zero(n: &u32) -> bool {
    *n == 0
}

/// Where the held exchange files are copied (Rust names the folder, Kotlin checks it again) and
/// how many bytes all copies together may take.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyRequest {
    pub dir: String,
    pub cap: u64,
}

/// What `copy_shared` copied: cache tokens (`<dir>/<32 hex>` plus `<token>.name`), and how many
/// files did not fit the room or could not be read.
#[derive(Debug, Default, Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Copied {
    #[serde(default)]
    pub tokens: Vec<String>,
    #[serde(default)]
    pub too_large: u32,
    #[serde(default)]
    pub unreadable: u32,
}

/// A bank file another app shared (finance, package 4b). `path` is the app's private copy; it is
/// missing when the Kotlin side refused the file before reading it (extension or size).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SharedFile {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub size: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
}

/// Answer of `take_pending_file`: the oldest waiting file, or `waiting` while a copy still runs.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PendingFile {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<SharedFile>,
    #[serde(default)]
    pub waiting: bool,
}

/// The bytes of a held copy, base64.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileData {
    pub data: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PathArgs {
    pub path: String,
}

impl SharedContent {
    pub fn is_empty(&self) -> bool {
        self.title.trim().is_empty()
            && self.text.trim().is_empty()
            && self.open.is_none()
            && self.files == 0
            && self.left == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_and_blank_shares_count_as_nothing() {
        assert!(SharedContent::default().is_empty());
        assert!(SharedContent {
            title: " ".into(),
            text: "\n".into(),
            ..Default::default()
        }
        .is_empty());
        assert!(!SharedContent {
            text: "Hallo".into(),
            ..Default::default()
        }
        .is_empty());
    }

    #[test]
    fn shared_files_are_a_share_and_carry_only_counts() {
        let files = SharedContent {
            files: 3,
            ..Default::default()
        };
        assert!(!files.is_empty());
        let left_only = SharedContent {
            left: 2,
            ..Default::default()
        };
        assert!(!left_only.is_empty());
        let json = serde_json::to_string(&SharedContent {
            text: "x".into(),
            ..Default::default()
        })
        .unwrap();
        assert!(!json.contains("files"), "{json}");
        let read: SharedContent = serde_json::from_str(r#"{"files":2,"left":1}"#).unwrap();
        assert_eq!((read.files, read.left), (2, 1));
        let copied: Copied =
            serde_json::from_str(r#"{"tokens":["ab"],"tooLarge":1,"unreadable":2}"#).unwrap();
        assert_eq!((copied.too_large, copied.unreadable), (1, 2));
    }

    #[test]
    fn a_shortcut_without_text_is_not_empty() {
        let shortcut = SharedContent {
            open: Some("capture".into()),
            ..Default::default()
        };
        assert!(!shortcut.is_empty());
    }
}

/// A tapped reminder button: the notification's id (the page's own hash of the reminder key) and the button.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Answer {
    pub id: i32,
    pub action: String,
}

/// Answer of `take_answers`: the taps since the last call, oldest first.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Answers {
    #[serde(default)]
    pub answers: Vec<Answer>,
}
