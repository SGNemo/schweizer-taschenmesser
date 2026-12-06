//! The main window opens where it was left: its normal size (logical px), its place (physical px, so
//! a monitor with another scaling than the primary one cannot move it; logical points on macOS) and
//! whether it was maximised. The first start (nothing kept yet) opens maximised. Pure, so Linux CI can
//! test it; the shell (`src/window_state.rs`) reads the window and the monitors and writes the file.

#![forbid(unsafe_code)]

use serde::{Deserialize, Serialize};

/// What is kept between starts (the file `window-state.json` in the data folder).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Kept {
    /// Left edge of the normal (not maximised) window, physical px of the desktop.
    pub x: f64,
    /// Top edge of the normal window, physical px.
    pub y: f64,
    /// Inner width of the normal window, logical px.
    pub width: f64,
    /// Inner height of the normal window, logical px.
    pub height: f64,
    /// It was maximised when it was closed.
    pub maximized: bool,
}

/// A monitor's area in physical px of the desktop, and its scale factor (logical = physical / scale).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub scale: f64,
}

/// How the window opens.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Open {
    /// Inner size, logical px.
    pub width: f64,
    pub height: f64,
    /// Top-left corner, physical px; `None`: centred by the system.
    pub position: Option<(f64, f64)>,
    pub maximized: bool,
}

/// Part of the window's top edge that must lie on a monitor for the kept place to count: enough of the
/// title bar to grab it (logical px, scaled by the monitor).
const GRAB_W: f64 = 120.0;
const GRAB_H: f64 = 32.0;

/// Reads the kept state; anything unreadable or implausible counts as "nothing kept".
pub fn parse(json: &str) -> Option<Kept> {
    let kept: Kept = serde_json::from_str(json).ok()?;
    let finite = [kept.x, kept.y, kept.width, kept.height]
        .iter()
        .all(|v| v.is_finite());
    (finite && kept.width >= 1.0 && kept.height >= 1.0).then_some(kept)
}

/// The text written to the file.
pub fn to_json(kept: &Kept) -> String {
    serde_json::to_string(kept).unwrap_or_default()
}

/// How the window opens: maximised the first time; else the kept size (at least `min`, at most the
/// largest monitor, logical px) at the kept place while enough of its title bar is on a monitor (a
/// monitor that is gone: centred), maximised again when it was.
pub fn open(kept: Option<Kept>, monitors: &[Area], min: (f64, f64), default: (f64, f64)) -> Open {
    let Some(k) = kept else {
        return Open {
            width: default.0,
            height: default.1,
            position: None,
            maximized: true,
        };
    };
    let scale = |m: &Area| if m.scale > 0.0 { m.scale } else { 1.0 };
    let (max_w, max_h) = monitors.iter().fold((0.0_f64, 0.0_f64), |(w, h), m| {
        (w.max(m.width / scale(m)), h.max(m.height / scale(m)))
    });
    let fit = |v: f64, lo: f64, hi: f64| if hi >= lo { v.clamp(lo, hi) } else { v.max(lo) };
    let width = fit(k.width, min.0, max_w);
    let height = fit(k.height, min.1, max_h);
    let seen = monitors.iter().any(|m| {
        let grab_w = GRAB_W.min(width) * scale(m);
        let grab_h = GRAB_H * scale(m);
        k.x < m.x + m.width && k.x + grab_w > m.x && k.y >= m.y && k.y + grab_h <= m.y + m.height
    });
    Open {
        width,
        height,
        position: seen.then_some((k.x, k.y)),
        maximized: k.maximized,
    }
}

/// The state kept while the app runs: the last normal geometry and whether the window is maximised.
/// A maximised or minimised window does not overwrite the normal geometry (un-maximising returns to it).
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Tracker {
    normal: Option<(f64, f64, f64, f64)>,
    maximized: bool,
}

impl Tracker {
    /// Starts from what was kept (so a session that never resizes keeps it).
    pub fn new(kept: Option<Kept>) -> Self {
        kept.map_or_else(Self::default, |k| Self {
            normal: Some((k.x, k.y, k.width, k.height)),
            maximized: k.maximized,
        })
    }

    /// After a move or resize: the window's place (physical px), inner size (logical px) and state.
    pub fn note(
        &mut self,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
        maximized: bool,
        minimized: bool,
    ) {
        if minimized {
            return;
        }
        self.maximized = maximized;
        if !maximized && width >= 1.0 && height >= 1.0 {
            self.normal = Some((x, y, width, height));
        }
    }

    /// What to write; `None` while no normal geometry is known (a first start that stayed maximised
    /// keeps nothing, so the next start is maximised again).
    pub fn kept(&self) -> Option<Kept> {
        self.normal.map(|(x, y, width, height)| Kept {
            x,
            y,
            width,
            height,
            maximized: self.maximized,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FULL_HD: Area = Area {
        x: 0.0,
        y: 0.0,
        width: 1920.0,
        height: 1040.0,
        scale: 1.0,
    };
    const MIN: (f64, f64) = (380.0, 560.0);
    const DEFAULT: (f64, f64) = (1100.0, 800.0);

    fn kept(x: f64, y: f64, w: f64, h: f64, maximized: bool) -> Kept {
        Kept {
            x,
            y,
            width: w,
            height: h,
            maximized,
        }
    }

    #[test]
    fn first_start_is_maximised() {
        let o = open(None, &[FULL_HD], MIN, DEFAULT);
        assert!(o.maximized);
        assert_eq!((o.width, o.height, o.position), (1100.0, 800.0, None));
    }

    #[test]
    fn restores_size_place_and_state() {
        let o = open(
            Some(kept(100.0, 80.0, 1200.0, 700.0, false)),
            &[FULL_HD],
            MIN,
            DEFAULT,
        );
        assert_eq!(
            o,
            Open {
                width: 1200.0,
                height: 700.0,
                position: Some((100.0, 80.0)),
                maximized: false
            }
        );
        assert!(
            open(
                Some(kept(100.0, 80.0, 1200.0, 700.0, true)),
                &[FULL_HD],
                MIN,
                DEFAULT
            )
            .maximized
        );
    }

    #[test]
    fn a_monitor_that_is_gone_centres_the_window() {
        // kept on a second monitor to the right that is unplugged now
        let o = open(
            Some(kept(2200.0, 100.0, 1000.0, 700.0, false)),
            &[FULL_HD],
            MIN,
            DEFAULT,
        );
        assert_eq!(o.position, None);
        // the title bar above the top edge cannot be grabbed
        let o = open(
            Some(kept(100.0, -20.0, 1000.0, 700.0, false)),
            &[FULL_HD],
            MIN,
            DEFAULT,
        );
        assert_eq!(o.position, None);
        // on the second monitor while it is there
        let second = Area {
            x: 1920.0,
            y: 0.0,
            width: 2560.0,
            height: 1400.0,
            scale: 1.0,
        };
        let o = open(
            Some(kept(2200.0, 100.0, 1000.0, 700.0, false)),
            &[FULL_HD, second],
            MIN,
            DEFAULT,
        );
        assert_eq!(o.position, Some((2200.0, 100.0)));
    }

    #[test]
    fn a_place_on_a_monitor_with_other_scaling_stays_there() {
        // laptop at 150 % as the primary monitor, an external one at 100 % to its left
        let laptop = Area {
            x: 0.0,
            y: 0.0,
            width: 2880.0,
            height: 1800.0,
            scale: 1.5,
        };
        let external = Area {
            x: -1920.0,
            y: 0.0,
            width: 1920.0,
            height: 1080.0,
            scale: 1.0,
        };
        let o = open(
            Some(kept(-1800.0, 50.0, 1200.0, 800.0, false)),
            &[laptop, external],
            MIN,
            DEFAULT,
        );
        assert_eq!(o.position, Some((-1800.0, 50.0)));
        // the size is logical: the laptop's 2880 px are 1920 logical px, the largest a window gets
        let o = open(
            Some(kept(0.0, 0.0, 3000.0, 1500.0, false)),
            &[laptop],
            MIN,
            DEFAULT,
        );
        assert_eq!((o.width, o.height), (1920.0, 1200.0));
        // the grab area is scaled: 32 logical px are 48 physical px at 150 %
        let o = open(
            Some(kept(100.0, 1760.0, 1000.0, 700.0, false)),
            &[laptop],
            MIN,
            DEFAULT,
        );
        assert_eq!(o.position, None);
    }

    #[test]
    fn size_stays_between_the_minimum_and_the_largest_monitor() {
        let o = open(
            Some(kept(0.0, 0.0, 100.0, 100.0, false)),
            &[FULL_HD],
            MIN,
            DEFAULT,
        );
        assert_eq!((o.width, o.height), (380.0, 560.0));
        let o = open(
            Some(kept(0.0, 0.0, 5000.0, 3000.0, false)),
            &[FULL_HD],
            MIN,
            DEFAULT,
        );
        assert_eq!((o.width, o.height), (1920.0, 1040.0));
        // no monitor known: the kept size, never below the minimum
        let o = open(Some(kept(0.0, 0.0, 900.0, 700.0, false)), &[], MIN, DEFAULT);
        assert_eq!((o.width, o.height, o.position), (900.0, 700.0, None));
    }

    #[test]
    fn parse_refuses_what_it_cannot_use() {
        assert_eq!(parse("not json"), None);
        assert_eq!(
            parse(r#"{"x":0,"y":0,"width":0,"height":600,"maximized":false}"#),
            None
        );
        assert_eq!(parse(r#"{"x":0,"y":0}"#), None);
        let k = kept(10.5, 20.0, 1000.0, 700.0, true);
        assert_eq!(parse(&to_json(&k)), Some(k));
    }

    #[test]
    fn tracker_keeps_the_normal_geometry_under_a_maximised_window() {
        let mut t = Tracker::new(None);
        assert_eq!(t.kept(), None);
        // first start maximised, never restored: nothing to keep (next start maximised again)
        t.note(0.0, 0.0, 1920.0, 1040.0, true, false);
        assert_eq!(t.kept(), None);
        t.note(50.0, 60.0, 1000.0, 700.0, false, false);
        t.note(-8.0, -8.0, 1936.0, 1056.0, true, false);
        assert_eq!(t.kept(), Some(kept(50.0, 60.0, 1000.0, 700.0, true)));
        // minimised: nothing changes
        t.note(-32000.0, -32000.0, 160.0, 28.0, false, true);
        assert_eq!(t.kept(), Some(kept(50.0, 60.0, 1000.0, 700.0, true)));
        t.note(70.0, 60.0, 1000.0, 700.0, false, false);
        assert_eq!(t.kept(), Some(kept(70.0, 60.0, 1000.0, 700.0, false)));
        // a session that never moves keeps what was kept
        assert_eq!(
            Tracker::new(Some(kept(1.0, 2.0, 900.0, 600.0, false))).kept(),
            Some(kept(1.0, 2.0, 900.0, 600.0, false))
        );
    }
}
