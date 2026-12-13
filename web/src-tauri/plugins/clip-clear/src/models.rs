use serde::{Deserialize, Serialize};

/// When the clipboard's own timer is due, in milliseconds from now.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleRequest {
    pub delay_ms: u64,
}
