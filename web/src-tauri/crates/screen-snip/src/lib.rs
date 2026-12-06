//! The screenshot tool's native snip (see the package description). `run` blocks the calling
//! thread until the user confirms or cancels; call it from a thread of its own (the overlay's
//! window and message loop live on that thread).

pub mod geometry;
pub mod model;
pub mod pixels;

#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::HiddenFromCapture;

use std::time::{Duration, Instant};

/// The overlay's texts, in the app's language (the shell passes them from the web side).
#[derive(Clone, Debug, Default)]
pub struct Texts {
    /// Shown before anything is selected ("drag a region or click a window · Esc cancels").
    pub idle: String,
    /// Shown while a region can be adjusted ("drag corners … · Enter takes it · Esc cancels").
    pub adjust: String,
    pub confirm: String,
    pub cancel: String,
}

#[derive(Clone, Debug, Default)]
pub struct Options {
    pub texts: Texts,
    /// Wait for the compositor's next frame before freezing: set it when the app's own windows were
    /// just kept out of captures (`HiddenFromCapture`), so they are already gone from the picture.
    pub flush_first: bool,
    /// When the user triggered the snip; the timings count from here.
    pub started: Option<Instant>,
}

/// From the trigger to the frozen picture, and to the overlay on screen (after the compositor
/// showed its first frame).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Timings {
    pub captured: Duration,
    pub shown: Duration,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    Cancelled,
    /// RGBA, `width * height * 4` bytes.
    Taken {
        width: u32,
        height: u32,
        rgba: Vec<u8>,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Error {
    /// Not Windows.
    Unsupported,
    /// A system call failed (the name of the step, never picture data).
    System(&'static str),
}

/// Freezes the screens, lets the user pick, returns the cut-out pixels.
pub fn run(options: Options) -> Result<(Outcome, Timings), Error> {
    #[cfg(windows)]
    {
        win::run(options)
    }
    #[cfg(not(windows))]
    {
        let _ = options;
        Err(Error::Unsupported)
    }
}
