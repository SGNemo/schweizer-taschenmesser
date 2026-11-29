use serde::{Deserialize, Serialize};

/// What another app shared. Apps differ in what they fill: a browser sends a title and the link
/// as text, a messenger only text. A launcher shortcut or the quick-settings tile sets only `open`
/// (`capture`, `search` or `today`; the Kotlin side passes nothing else).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SharedContent {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub open: Option<String>,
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
        self.title.trim().is_empty() && self.text.trim().is_empty() && self.open.is_none()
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
            open: None,
        }
        .is_empty());
        assert!(!SharedContent {
            title: String::new(),
            text: "Hallo".into(),
            open: None,
        }
        .is_empty());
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
