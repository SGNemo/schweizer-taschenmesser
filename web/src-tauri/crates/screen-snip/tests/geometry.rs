use screen_snip::geometry::{Point, Rect};

#[test]
fn spanning_includes_both_pixels_in_any_order() {
    let r = Rect::spanning(Point::new(10, 20), Point::new(5, 30));
    assert_eq!(r, Rect::new(5, 20, 11, 31));
    assert_eq!(r, Rect::spanning(Point::new(5, 30), Point::new(10, 20)));
    let one = Rect::spanning(Point::new(7, 7), Point::new(7, 7));
    assert_eq!((one.width(), one.height()), (1, 1));
}

#[test]
fn size_and_emptiness() {
    let r = Rect::sized(10, 20, 30, 40);
    assert_eq!(r, Rect::new(10, 20, 40, 60));
    assert_eq!((r.width(), r.height()), (30, 40));
    assert!(!r.is_empty());
    assert!(Rect::default().is_empty());
    assert!(Rect::new(5, 5, 5, 10).is_empty());
    assert!(Rect::new(5, 5, 10, 4).is_empty());
}

#[test]
fn contains_is_exclusive_at_right_and_bottom() {
    let r = Rect::new(0, 0, 10, 10);
    assert!(r.contains(Point::new(0, 0)));
    assert!(r.contains(Point::new(9, 9)));
    assert!(!r.contains(Point::new(10, 5)));
    assert!(!r.contains(Point::new(5, 10)));
    assert!(!r.contains(Point::new(-1, 5)));
}

#[test]
fn intersect_and_union() {
    let a = Rect::new(0, 0, 10, 10);
    let b = Rect::new(5, 5, 20, 20);
    assert_eq!(a.intersect(&b), Rect::new(5, 5, 10, 10));
    assert_eq!(a.union(&b), Rect::new(0, 0, 20, 20));
    // touching edges do not overlap
    assert_eq!(a.intersect(&Rect::new(10, 0, 20, 10)), Rect::default());
    assert_eq!(a.intersect(&Rect::new(50, 50, 60, 60)), Rect::default());
    // an empty rectangle does not count in a union
    assert_eq!(a.union(&Rect::default()), a);
    assert_eq!(Rect::default().union(&b), b);
}

#[test]
fn inflate_and_offset() {
    let r = Rect::new(10, 10, 20, 20);
    assert_eq!(r.inflate(2), Rect::new(8, 8, 22, 22));
    assert_eq!(r.inflate(-2), Rect::new(12, 12, 18, 18));
    assert_eq!(r.offset(-3, 4), Rect::new(7, 14, 17, 24));
}

#[test]
fn moved_inside_keeps_size() {
    let bounds = Rect::new(0, 0, 100, 100);
    assert_eq!(
        Rect::new(90, 90, 110, 110).moved_inside(&bounds),
        Rect::new(80, 80, 100, 100)
    );
    assert_eq!(
        Rect::new(-5, -7, 15, 13).moved_inside(&bounds),
        Rect::new(0, 0, 20, 20)
    );
    let inside = Rect::new(10, 10, 20, 20);
    assert_eq!(inside.moved_inside(&bounds), inside);
}

#[test]
fn moved_inside_negative_origin_bounds() {
    // a monitor left of the primary one
    let bounds = Rect::new(-1920, 0, 0, 1080);
    assert_eq!(
        Rect::new(-10, 0, 40, 10).moved_inside(&bounds),
        Rect::new(-50, 0, 0, 10)
    );
}

#[test]
fn moved_inside_larger_than_bounds_aligns_top_left() {
    let bounds = Rect::new(0, 0, 100, 100);
    let big = Rect::new(20, 20, 220, 220);
    let r = big.moved_inside(&bounds);
    assert_eq!((r.left, r.top), (0, 0));
    assert_eq!((r.width(), r.height()), (200, 200));
}
