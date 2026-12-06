//! Rectangles and points in physical pixels of the frozen picture (0,0 = top-left of the virtual
//! screen). `right` and `bottom` are exclusive, so `width = right - left`.

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

impl Point {
    pub const fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Rect {
    pub const fn new(left: i32, top: i32, right: i32, bottom: i32) -> Self {
        Self {
            left,
            top,
            right,
            bottom,
        }
    }

    pub const fn sized(left: i32, top: i32, width: i32, height: i32) -> Self {
        Self::new(left, top, left + width, top + height)
    }

    /// The pixels between two pointer positions, both included (a press and release on the same
    /// pixel is 1 × 1).
    pub fn spanning(a: Point, b: Point) -> Self {
        Self::new(
            a.x.min(b.x),
            a.y.min(b.y),
            a.x.max(b.x) + 1,
            a.y.max(b.y) + 1,
        )
    }

    pub const fn width(&self) -> i32 {
        self.right - self.left
    }

    pub const fn height(&self) -> i32 {
        self.bottom - self.top
    }

    pub const fn is_empty(&self) -> bool {
        self.right <= self.left || self.bottom <= self.top
    }

    pub const fn contains(&self, p: Point) -> bool {
        p.x >= self.left && p.x < self.right && p.y >= self.top && p.y < self.bottom
    }

    /// The common part; empty (`Rect::default()`) when they do not overlap.
    pub fn intersect(&self, o: &Rect) -> Rect {
        let r = Rect::new(
            self.left.max(o.left),
            self.top.max(o.top),
            self.right.min(o.right),
            self.bottom.min(o.bottom),
        );
        if r.is_empty() {
            Rect::default()
        } else {
            r
        }
    }

    /// The smallest rectangle around both; an empty one does not count.
    pub fn union(&self, o: &Rect) -> Rect {
        if self.is_empty() {
            return *o;
        }
        if o.is_empty() {
            return *self;
        }
        Rect::new(
            self.left.min(o.left),
            self.top.min(o.top),
            self.right.max(o.right),
            self.bottom.max(o.bottom),
        )
    }

    pub const fn inflate(&self, by: i32) -> Rect {
        Rect::new(
            self.left - by,
            self.top - by,
            self.right + by,
            self.bottom + by,
        )
    }

    pub const fn offset(&self, dx: i32, dy: i32) -> Rect {
        Rect::new(
            self.left + dx,
            self.top + dy,
            self.right + dx,
            self.bottom + dy,
        )
    }

    /// Moved (not resized) so that it lies inside `bounds`; a rectangle larger than `bounds` is
    /// aligned to its top-left corner.
    pub fn moved_inside(&self, bounds: &Rect) -> Rect {
        let dx = if self.right > bounds.right {
            bounds.right - self.right
        } else {
            0
        };
        let dy = if self.bottom > bounds.bottom {
            bounds.bottom - self.bottom
        } else {
            0
        };
        let r = self.offset(dx, dy);
        let dx = if r.left < bounds.left {
            bounds.left - r.left
        } else {
            0
        };
        let dy = if r.top < bounds.top {
            bounds.top - r.top
        } else {
            0
        };
        r.offset(dx, dy)
    }
}
