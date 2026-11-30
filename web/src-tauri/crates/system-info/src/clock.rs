//! "Optimieren" R4: whether the processor runs below its base clock right now.
//!
//! One read on request only ("Nachsehen"): a PDH query for
//! `\Processor Information(_Total)\% Processor Performance` (the clock as a share of the base
//! clock), two samples about one second apart on the caller's thread (the app command is async,
//! never the main thread), then the query is closed.
//! Nothing stays open, nothing repeats, and no load is created to measure it.

use serde::Serialize;

/// What the page says (calm text, no colour): below the base clock, or at it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Clock {
    Down,
    Normal,
}

/// Below this share of the base clock the processor counts as clocked down.
pub const DOWN_BELOW_PCT: f64 = 90.0;

/// The page's word for one reading of `% Processor Performance`; `None` for a value that is no
/// reading (negative, not a number).
pub fn clock_of(pct: f64) -> Option<Clock> {
    if !pct.is_finite() || pct < 0.0 {
        None
    } else if pct < DOWN_BELOW_PCT {
        Some(Clock::Down)
    } else {
        Some(Clock::Normal)
    }
}

/// Reads the clock once (blocks about one second: call it off the main thread). `None` on other
/// systems and when Windows does not answer.
pub fn processor_clock() -> Option<Clock> {
    imp::performance_pct().and_then(clock_of)
}

#[cfg(windows)]
mod imp {
    use std::time::Duration;
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterValue,
        PdhOpenQueryW, PDH_CSTATUS_NEW_DATA, PDH_CSTATUS_VALID_DATA, PDH_FMT, PDH_FMT_COUNTERVALUE,
        PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY,
    };

    /// `PDH_FMT_NOCAP100` (pdh.h): values above 100 % (boost) are not cut at 100.
    const PDH_FMT_NOCAP100: u32 = 0x0000_8000;

    /// Closes the query (and its counter) whatever happens.
    struct Query(PDH_HQUERY);
    impl Drop for Query {
        fn drop(&mut self) {
            // SAFETY: the handle came from `PdhOpenQueryW` and is closed exactly once.
            unsafe {
                PdhCloseQuery(self.0);
            }
        }
    }

    /// `% Processor Performance` over about one second; `None` when PDH does not answer.
    pub fn performance_pct() -> Option<f64> {
        let mut handle = PDH_HQUERY::default();
        // SAFETY: no data source (the live system); `handle` is a live out pointer.
        if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut handle) } != 0 {
            return None;
        }
        let query = Query(handle);
        let mut counter = PDH_HCOUNTER::default();
        // SAFETY: the query is open; the path is a fixed NUL-terminated literal (English names,
        // so every display language finds it); `counter` is a live out pointer.
        let added = unsafe {
            PdhAddEnglishCounterW(
                query.0,
                w!(r"\Processor Information(_Total)\% Processor Performance"),
                0,
                &mut counter,
            )
        };
        if added != 0 {
            return None;
        }
        // A rate needs two samples.
        // SAFETY: the query is open.
        if unsafe { PdhCollectQueryData(query.0) } != 0 {
            return None;
        }
        std::thread::sleep(Duration::from_secs(1));
        // SAFETY: as above.
        if unsafe { PdhCollectQueryData(query.0) } != 0 {
            return None;
        }
        let mut value = PDH_FMT_COUNTERVALUE::default();
        // SAFETY: the counter belongs to the open query; `value` is a live out struct.
        if unsafe {
            PdhGetFormattedCounterValue(
                counter,
                PDH_FMT(PDH_FMT_DOUBLE.0 | PDH_FMT_NOCAP100),
                None,
                &mut value,
            )
        } != 0
        {
            return None;
        }
        if value.CStatus != PDH_CSTATUS_VALID_DATA && value.CStatus != PDH_CSTATUS_NEW_DATA {
            return None;
        }
        // SAFETY: `PDH_FMT_DOUBLE` was asked for, so the union holds the double.
        Some(unsafe { value.Anonymous.doubleValue })
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn performance_pct() -> Option<f64> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn below_ninety_percent_is_down_from_ninety_normal() {
        assert_eq!(clock_of(0.0), Some(Clock::Down));
        assert_eq!(clock_of(42.5), Some(Clock::Down));
        assert_eq!(clock_of(89.99), Some(Clock::Down));
        assert_eq!(clock_of(90.0), Some(Clock::Normal));
        assert_eq!(clock_of(100.0), Some(Clock::Normal));
        // Boost above the base clock.
        assert_eq!(clock_of(132.0), Some(Clock::Normal));
    }

    #[test]
    fn a_value_that_is_no_reading_says_nothing() {
        for bad in [-1.0, f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            assert_eq!(clock_of(bad), None, "{bad}");
        }
    }

    #[cfg(not(windows))]
    #[test]
    fn other_systems_read_nothing() {
        assert_eq!(processor_clock(), None);
    }
}
