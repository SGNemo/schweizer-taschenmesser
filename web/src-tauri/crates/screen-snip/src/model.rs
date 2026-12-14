//! What the overlay does with the pointer and the keys, without any drawing or OS call. All
//! coordinates are physical pixels of the frozen picture.
//!
//! Phases: **idle** (the window or monitor under the pointer is highlighted; a click takes it, a
//! drag starts a region), **dragging** (the region follows the pointer), **adjusting** (after the
//! release: corners, edges and the inside can be dragged; arrows move, Shift+arrows resize; Enter,
//! a double click inside or the confirm button take it). Escape or a right click cancel in every
//! phase.

use crate::geometry::{Point, Rect};

/// Where a press on the selection grabs it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Grip {
    Move,
    N,
    S,
    E,
    W,
    NE,
    NW,
    SE,
    SW,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Grab {
    grip: Grip,
    from: Point,
    start: Rect,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Idle,
    Dragging,
    Adjusting,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Key {
    Escape,
    Enter,
    Left,
    Right,
    Up,
    Down,
}

/// What the overlay should do after an event.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Outcome {
    Continue,
    Cancel,
    Done(Rect),
}

#[derive(Clone, Debug)]
pub struct Snip {
    bounds: Rect,
    /// Windows from the top of the z-order down, then the monitors (a click on the desktop takes
    /// the monitor). Already clipped to `bounds`.
    targets: Vec<Rect>,
    /// Distance from an edge or corner (in pixels) that still grabs it.
    grip: i32,
    /// A press that moves less than this is a click, not a drag.
    slop: i32,
    phase: Phase,
    /// Idle: where the left button went down. Dragging: the fixed corner.
    anchor: Option<Point>,
    pointer: Point,
    hover: Option<Rect>,
    rect: Rect,
    grab: Option<Grab>,
    /// A drag that started outside an adjusted selection; a release without a drag brings it back.
    previous: Option<Rect>,
}

impl Snip {
    /// `windows` top-most first; `monitors` in any order. Both are clipped to `bounds`; empty ones
    /// are dropped.
    pub fn new(bounds: Rect, windows: &[Rect], monitors: &[Rect], grip: i32, slop: i32) -> Self {
        let targets = windows
            .iter()
            .chain(monitors)
            .map(|r| r.intersect(&bounds))
            .filter(|r| !r.is_empty())
            .collect();
        Self {
            bounds,
            targets,
            grip: grip.max(1),
            slop: slop.max(1),
            phase: Phase::Idle,
            anchor: None,
            pointer: Point::default(),
            hover: None,
            rect: Rect::default(),
            grab: None,
            previous: None,
        }
    }

    pub fn phase(&self) -> Phase {
        self.phase
    }

    pub fn pointer(&self) -> Point {
        self.pointer
    }

    /// The region being drawn or adjusted.
    pub fn selection(&self) -> Option<Rect> {
        match self.phase {
            Phase::Idle => None,
            Phase::Dragging => self.anchor.map(|a| Rect::spanning(a, self.pointer)),
            Phase::Adjusting => Some(self.rect),
        }
    }

    /// What is shown bright: the selection, or in idle the window under the pointer.
    pub fn highlight(&self) -> Option<Rect> {
        self.selection().or(self.hover)
    }

    /// The window (or monitor) under `p`: the first target that contains it.
    pub fn target_at(&self, p: Point) -> Option<Rect> {
        self.targets.iter().copied().find(|r| r.contains(p))
    }

    /// Which part of the adjusted selection a press at `p` would grab; `None` outside it.
    pub fn grip_at(&self, p: Point) -> Option<Grip> {
        if self.phase != Phase::Adjusting {
            return None;
        }
        grip_at(&self.rect, p, self.grip)
    }

    fn clamp(&self, p: Point) -> Point {
        Point::new(
            p.x.clamp(self.bounds.left, self.bounds.right - 1),
            p.y.clamp(self.bounds.top, self.bounds.bottom - 1),
        )
    }

    pub fn pointer_move(&mut self, p: Point) -> Outcome {
        let p = self.clamp(p);
        self.pointer = p;
        match self.phase {
            Phase::Idle => match self.anchor {
                Some(a) if far(a, p, self.slop) => {
                    self.phase = Phase::Dragging;
                    self.hover = None;
                }
                Some(_) => {}
                None => self.hover = self.target_at(p),
            },
            Phase::Dragging => {}
            Phase::Adjusting => {
                if let Some(g) = self.grab {
                    self.rect = apply(g, p, &self.bounds);
                }
            }
        }
        Outcome::Continue
    }

    pub fn pointer_down(&mut self, p: Point) -> Outcome {
        let p = self.clamp(p);
        self.pointer = p;
        match self.phase {
            Phase::Idle => self.anchor = Some(p),
            Phase::Dragging => {}
            Phase::Adjusting => match grip_at(&self.rect, p, self.grip) {
                Some(grip) => {
                    self.grab = Some(Grab {
                        grip,
                        from: p,
                        start: self.rect,
                    })
                }
                None => {
                    // Outside: a new region, but only once the pointer really moves.
                    self.previous = Some(self.rect);
                    self.phase = Phase::Idle;
                    self.anchor = Some(p);
                    self.hover = None;
                }
            },
        }
        Outcome::Continue
    }

    pub fn pointer_up(&mut self, p: Point) -> Outcome {
        let p = self.clamp(p);
        self.pointer = p;
        match self.phase {
            Phase::Idle => {
                let pressed = self.anchor.take();
                if let Some(a) = pressed.filter(|a| far(*a, p, self.slop)) {
                    // Released far away without a move in between: still a region.
                    self.rect = Rect::spanning(a, p).intersect(&self.bounds);
                    self.previous = None;
                    self.phase = Phase::Adjusting;
                    return Outcome::Continue;
                }
                if let Some(prev) = self.previous.take() {
                    // A click outside an adjusted region keeps it.
                    self.rect = prev;
                    self.phase = Phase::Adjusting;
                    return Outcome::Continue;
                }
                if pressed.is_some() {
                    if let Some(t) = self.target_at(p) {
                        return Outcome::Done(t);
                    }
                }
                self.hover = self.target_at(p);
            }
            Phase::Dragging => {
                let a = self.anchor.take().unwrap_or(p);
                self.rect = Rect::spanning(a, p).intersect(&self.bounds);
                self.previous = None;
                self.phase = Phase::Adjusting;
            }
            Phase::Adjusting => self.grab = None,
        }
        Outcome::Continue
    }

    pub fn double_click(&mut self, p: Point) -> Outcome {
        let p = self.clamp(p);
        if self.phase == Phase::Adjusting && self.rect.contains(p) {
            return Outcome::Done(self.rect);
        }
        Outcome::Continue
    }

    /// The confirm button of the overlay (drawn by the caller).
    pub fn confirm(&self) -> Outcome {
        match self.phase {
            Phase::Adjusting => Outcome::Done(self.rect),
            _ => Outcome::Continue,
        }
    }

    pub fn key(&mut self, key: Key, shift: bool) -> Outcome {
        let (dx, dy) = match key {
            Key::Escape => return Outcome::Cancel,
            Key::Enter => {
                return match self.phase {
                    Phase::Adjusting => Outcome::Done(self.rect),
                    Phase::Idle if self.anchor.is_none() => self
                        .target_at(self.pointer)
                        .map_or(Outcome::Continue, Outcome::Done),
                    _ => Outcome::Continue,
                }
            }
            Key::Left => (-1, 0),
            Key::Right => (1, 0),
            Key::Up => (0, -1),
            Key::Down => (0, 1),
        };
        if self.phase == Phase::Adjusting && self.grab.is_none() {
            self.rect = if shift {
                let r = self.rect;
                Rect::new(
                    r.left,
                    r.top,
                    (r.right + dx).clamp(r.left + 1, self.bounds.right),
                    (r.bottom + dy).clamp(r.top + 1, self.bounds.bottom),
                )
            } else {
                self.rect.offset(dx, dy).moved_inside(&self.bounds)
            };
        }
        Outcome::Continue
    }
}

fn far(a: Point, b: Point, slop: i32) -> bool {
    (a.x - b.x).abs() >= slop || (a.y - b.y).abs() >= slop
}

/// Corners first (they win over edges), then edges, then the inside.
pub fn grip_at(r: &Rect, p: Point, grip: i32) -> Option<Grip> {
    let near = |v: i32, edge: i32| (v - edge).abs() <= grip;
    let in_x = p.x >= r.left - grip && p.x < r.right + grip;
    let in_y = p.y >= r.top - grip && p.y < r.bottom + grip;
    if !in_x || !in_y {
        return None;
    }
    let (l, rr, t, b) = (
        near(p.x, r.left),
        near(p.x, r.right - 1),
        near(p.y, r.top),
        near(p.y, r.bottom - 1),
    );
    Some(match (l, rr, t, b) {
        (true, _, true, _) => Grip::NW,
        (_, true, true, _) => Grip::NE,
        (true, _, _, true) => Grip::SW,
        (_, true, _, true) => Grip::SE,
        (true, _, _, _) => Grip::W,
        (_, true, _, _) => Grip::E,
        (_, _, true, _) => Grip::N,
        (_, _, _, true) => Grip::S,
        _ if r.contains(p) => Grip::Move,
        _ => return None,
    })
}

/// The selection after dragging `g` to `p`: moved inside the bounds, or resized (an edge dragged
/// past the opposite one flips the region; it never gets smaller than 1 × 1).
fn apply(g: Grab, p: Point, bounds: &Rect) -> Rect {
    let (dx, dy) = (p.x - g.from.x, p.y - g.from.y);
    let s = g.start;
    if g.grip == Grip::Move {
        return s.offset(dx, dy).moved_inside(bounds);
    }
    // Work on inclusive edges so a flip is symmetric.
    let (mut l, mut t, mut r, mut b) = (s.left, s.top, s.right - 1, s.bottom - 1);
    match g.grip {
        Grip::N | Grip::NE | Grip::NW => t += dy,
        Grip::S | Grip::SE | Grip::SW => b += dy,
        _ => {}
    }
    match g.grip {
        Grip::W | Grip::NW | Grip::SW => l += dx,
        Grip::E | Grip::NE | Grip::SE => r += dx,
        _ => {}
    }
    Rect::spanning(Point::new(l, t), Point::new(r, b)).intersect(bounds)
}

/// Where the "W × H" label goes: above the selection's top-left corner, or just inside it when
/// there is no room above. Kept inside `bounds`.
pub fn label_rect(sel: &Rect, width: i32, height: i32, gap: i32, bounds: &Rect) -> Rect {
    let above = Rect::sized(sel.left, sel.top - gap - height, width, height);
    let r = if above.top >= bounds.top {
        above
    } else {
        Rect::sized(sel.left + gap, sel.top + gap, width, height)
    };
    r.moved_inside(bounds)
}

/// Where the confirm/cancel bar goes: below the selection, right-aligned; above it when there is
/// no room below; inside its bottom-right corner when neither fits. Kept inside `bounds`.
pub fn toolbar_rect(sel: &Rect, width: i32, height: i32, gap: i32, bounds: &Rect) -> Rect {
    let left = sel.right - width;
    let below = Rect::sized(left, sel.bottom + gap, width, height);
    let above = Rect::sized(left, sel.top - gap - height, width, height);
    let r = if below.bottom <= bounds.bottom {
        below
    } else if above.top >= bounds.top {
        above
    } else {
        Rect::sized(left - gap, sel.bottom - gap - height, width, height)
    };
    r.moved_inside(bounds)
}

/// The hint bar: centred near the top of the monitor.
pub fn hint_rect(monitor: &Rect, width: i32, height: i32, gap: i32) -> Rect {
    let left = monitor.left + (monitor.width() - width) / 2;
    Rect::sized(left, monitor.top + gap, width, height).moved_inside(monitor)
}

/// "1920 × 1080".
pub fn size_label(r: &Rect) -> String {
    format!("{} \u{d7} {}", r.width(), r.height())
}
