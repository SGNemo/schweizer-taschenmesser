use serde::{Deserialize, Serialize};

/// One app of Nemo's list (only apps whose notification texts are known have a parser).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AppState {
    pub id: String,
    #[serde(default)]
    pub installed: bool,
    #[serde(default)]
    pub ticked: bool,
}

/// Whether Android grants the listener access, and Nemo's list.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Status {
    #[serde(default)]
    pub granted: bool,
    #[serde(default)]
    pub apps: Vec<AppState>,
}

/// A waiting suggestion: the three values (amount, merchant, day), its currency and the source app.
/// Never the notification's text.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentNote {
    pub app: String,
    pub amount_minor: i64,
    pub currency: String,
    pub merchant: String,
    /// `YYYY-MM-DD`, local.
    pub day: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub maybe_same: bool,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Pending {
    #[serde(default)]
    pub notes: Vec<PaymentNote>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppsArgs {
    pub ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AppArgs {
    pub id: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_note_reads_the_kotlin_answer() {
        let raw = r#"{"app":"demo","amountMinor":1290,"currency":"EUR","merchant":"Bäckerei Beispiel","day":"2026-11-12","maybeSame":true}"#;
        let note: PaymentNote = serde_json::from_str(raw).unwrap();
        assert_eq!(note.amount_minor, 1290);
        assert!(note.maybe_same);
        let back = serde_json::to_value(&note).unwrap();
        assert_eq!(back["amountMinor"], 1290);
    }

    #[test]
    fn an_empty_answer_is_no_note() {
        let p: Pending = serde_json::from_str("{}").unwrap();
        assert!(p.notes.is_empty());
    }
}
