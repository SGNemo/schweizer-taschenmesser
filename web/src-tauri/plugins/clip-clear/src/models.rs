use serde::{Deserialize, Serialize};

/// When the clipboard's own timer is due, in milliseconds from now.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleRequest {
    pub delay_ms: u64,
}

/// Whether an alarm is really set (not below Android 8, nor where exact alarms are refused): only then does
/// the web app narrow its own blind wipe to two minutes past the due time.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleResponse {
    pub set: bool,
}
