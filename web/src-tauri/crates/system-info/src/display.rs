//! Refresh rate of the primary display for "Optimieren" (Befund D1): the rate it runs at now and
//! the highest rate Windows offers at the same resolution. Two numbers only – no device name, no
//! other display data leaves this module. Read on request (tab open, "Nachsehen"), never stored.

use serde::Serialize;

/// The two numbers the page may see.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayModes {
    pub now_hz: u32,
    pub max_hz: u32,
}

/// One display mode as Windows lists it (`DEVMODEW`: width, height, frequency).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Mode {
    pub width: u32,
    pub height: u32,
    pub hz: u32,
}

/// Windows reports 0 or 1 for "the hardware's default rate": not a number to compare.
const fn known(hz: u32) -> bool {
    hz > 1
}

/// A gap this small is one timing, not a slower mode (59 Hz vs 60 Hz): it counts as "at its best".
pub const SAME_RATE_HZ: u32 = 2;

/// Picks the current rate and the highest rate among `modes` with the current width and height.
/// `None` when the current rate is not a real number. The highest rate is never below the current
/// one (a mode list that misses the current mode still says "runs at its best"), and a highest
/// rate at most [`SAME_RATE_HZ`] above it is reported as the current one.
pub fn select(current: Mode, modes: &[Mode]) -> Option<DisplayModes> {
    if !known(current.hz) || current.width == 0 || current.height == 0 {
        return None;
    }
    let max = modes
        .iter()
        .filter(|m| m.width == current.width && m.height == current.height && known(m.hz))
        .map(|m| m.hz)
        .max()
        .unwrap_or(current.hz)
        .max(current.hz);
    let max = if max - current.hz <= SAME_RATE_HZ {
        current.hz
    } else {
        max
    };
    Some(DisplayModes {
        now_hz: current.hz,
        max_hz: max,
    })
}

/// The primary display's rates; `None` where they cannot be read (and on other systems).
pub fn primary() -> Option<DisplayModes> {
    let (current, modes) = crate::platform::primary_display_modes()?;
    select(current, &modes)
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn m(width: u32, height: u32, hz: u32) -> Mode {
        Mode { width, height, hz }
    }

    #[test]
    fn highest_rate_at_the_current_resolution_only() {
        let modes = [
            m(1920, 1080, 60),
            m(1920, 1080, 120),
            m(1920, 1080, 144),
            // a higher rate at a lower resolution does not count
            m(1280, 720, 240),
            m(2560, 1440, 165),
        ];
        assert_eq!(
            select(m(1920, 1080, 60), &modes),
            Some(DisplayModes {
                now_hz: 60,
                max_hz: 144
            })
        );
    }

    #[test]
    fn running_at_the_top_rate_reports_equal_numbers() {
        let modes = [m(2560, 1440, 60), m(2560, 1440, 165)];
        assert_eq!(
            select(m(2560, 1440, 165), &modes),
            Some(DisplayModes {
                now_hz: 165,
                max_hz: 165
            })
        );
        // a 60 Hz panel
        assert_eq!(
            select(m(1920, 1080, 60), &[m(1920, 1080, 60), m(1920, 1080, 59)]),
            Some(DisplayModes {
                now_hz: 60,
                max_hz: 60
            })
        );
    }

    #[test]
    fn one_or_two_hertz_apart_is_the_same_timing() {
        let at = |now| select(m(1920, 1080, now), &[m(1920, 1080, 59), m(1920, 1080, 60)]);
        assert_eq!(
            at(59),
            Some(DisplayModes {
                now_hz: 59,
                max_hz: 59
            })
        );
        // 3 Hz apart is a real difference
        assert_eq!(
            select(m(1920, 1080, 57), &[m(1920, 1080, 60)]),
            Some(DisplayModes {
                now_hz: 57,
                max_hz: 60
            })
        );
        assert_eq!(
            select(m(1920, 1080, 142), &[m(1920, 1080, 144)]),
            Some(DisplayModes {
                now_hz: 142,
                max_hz: 142
            })
        );
    }

    #[test]
    fn default_rates_and_empty_lists_are_never_a_finding() {
        // 0 and 1 mean "hardware default" in DEVMODE: no numbers to show
        assert_eq!(select(m(1920, 1080, 0), &[m(1920, 1080, 144)]), None);
        assert_eq!(select(m(1920, 1080, 1), &[m(1920, 1080, 144)]), None);
        assert_eq!(select(m(0, 0, 60), &[m(0, 0, 144)]), None);
        // default-rate entries in the list are ignored
        assert_eq!(
            select(m(1920, 1080, 60), &[m(1920, 1080, 1), m(1920, 1080, 0)]),
            Some(DisplayModes {
                now_hz: 60,
                max_hz: 60
            })
        );
        // a list without the current mode never makes the maximum lower than now
        assert_eq!(
            select(m(1920, 1080, 75), &[]),
            Some(DisplayModes {
                now_hz: 75,
                max_hz: 75
            })
        );
    }

    #[cfg(not(windows))]
    #[test]
    fn other_systems_read_nothing() {
        assert_eq!(primary(), None);
    }
}
