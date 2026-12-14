use screen_snip::geometry::{Point, Rect};
use screen_snip::model::{
    grip_at, hint_rect, label_rect, size_label, toolbar_rect, Grip, Key, Outcome, Phase, Snip,
};

const BOUNDS: Rect = Rect::new(0, 0, 1000, 800);

fn p(x: i32, y: i32) -> Point {
    Point::new(x, y)
}

fn snip() -> Snip {
    Snip::new(BOUNDS, &[], &[BOUNDS], 6, 4)
}

fn with_windows(windows: &[Rect]) -> Snip {
    Snip::new(BOUNDS, windows, &[BOUNDS], 6, 4)
}

/// Drags `a` to `b` and releases: an adjusting selection.
fn region(s: &mut Snip, a: Point, b: Point) {
    s.pointer_down(a);
    s.pointer_move(b);
    s.pointer_up(b);
    assert_eq!(s.phase(), Phase::Adjusting);
}

// ---- idle: hover and click -------------------------------------------------------------------

#[test]
fn hover_highlights_the_topmost_window_then_the_monitor() {
    let top = Rect::new(100, 100, 300, 300);
    let below = Rect::new(50, 50, 400, 400);
    let mut s = with_windows(&[top, below]);
    s.pointer_move(p(150, 150));
    assert_eq!(s.highlight(), Some(top));
    s.pointer_move(p(350, 350));
    assert_eq!(s.highlight(), Some(below));
    s.pointer_move(p(900, 700));
    assert_eq!(s.highlight(), Some(BOUNDS));
    assert_eq!(s.selection(), None);
    assert_eq!(s.phase(), Phase::Idle);
}

#[test]
fn targets_are_clipped_to_the_bounds_and_empty_ones_dropped() {
    let hanging = Rect::new(-50, -50, 100, 100);
    let outside = Rect::new(2000, 2000, 2100, 2100);
    let s = with_windows(&[hanging, outside]);
    assert_eq!(s.target_at(p(10, 10)), Some(Rect::new(0, 0, 100, 100)));
    assert_eq!(s.target_at(p(2050, 2050)), None);
    assert_eq!(s.target_at(p(500, 500)), Some(BOUNDS));
}

#[test]
fn click_takes_the_window_under_the_pointer() {
    let win = Rect::new(100, 100, 300, 300);
    let mut s = with_windows(&[win]);
    s.pointer_move(p(150, 150));
    assert_eq!(s.pointer_down(p(150, 150)), Outcome::Continue);
    assert_eq!(s.pointer_up(p(150, 150)), Outcome::Done(win));
}

#[test]
fn click_on_the_desktop_takes_the_monitor() {
    let mut s = with_windows(&[Rect::new(100, 100, 300, 300)]);
    s.pointer_down(p(700, 600));
    assert_eq!(s.pointer_up(p(700, 600)), Outcome::Done(BOUNDS));
}

#[test]
fn a_press_that_moves_less_than_the_slop_is_still_a_click() {
    let win = Rect::new(100, 100, 300, 300);
    let mut s = with_windows(&[win]);
    s.pointer_down(p(150, 150));
    s.pointer_move(p(153, 152));
    assert_eq!(s.phase(), Phase::Idle);
    assert_eq!(s.pointer_up(p(153, 152)), Outcome::Done(win));
}

#[test]
fn release_without_a_press_takes_nothing() {
    let mut s = with_windows(&[Rect::new(100, 100, 300, 300)]);
    assert_eq!(s.pointer_up(p(150, 150)), Outcome::Continue);
    assert_eq!(s.phase(), Phase::Idle);
}

#[test]
fn slop_is_at_least_one_and_grip_at_least_one() {
    // zero values are raised: a press and release on one pixel is a click, not a region
    let mut s = Snip::new(BOUNDS, &[], &[BOUNDS], 0, 0);
    s.pointer_down(p(10, 10));
    assert_eq!(s.pointer_up(p(10, 10)), Outcome::Done(BOUNDS));
}

// ---- dragging --------------------------------------------------------------------------------

#[test]
fn dragging_past_the_slop_starts_a_region() {
    let mut s = snip();
    s.pointer_down(p(100, 100));
    s.pointer_move(p(104, 100));
    assert_eq!(s.phase(), Phase::Dragging);
    s.pointer_move(p(200, 150));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 201, 151)));
    assert_eq!(s.highlight(), s.selection());
}

#[test]
fn dragging_up_and_left_works_too() {
    let mut s = snip();
    region(&mut s, p(300, 300), p(100, 200));
    assert_eq!(s.selection(), Some(Rect::new(100, 200, 301, 301)));
}

#[test]
fn release_ends_the_drag_in_adjusting() {
    let mut s = snip();
    s.pointer_down(p(100, 100));
    s.pointer_move(p(200, 150));
    assert_eq!(s.pointer_up(p(200, 150)), Outcome::Continue);
    assert_eq!(s.phase(), Phase::Adjusting);
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 201, 151)));
}

#[test]
fn pointer_outside_the_bounds_is_clamped() {
    let mut s = snip();
    s.pointer_move(p(5000, -5000));
    assert_eq!(s.pointer(), p(999, 0));
    s.pointer_move(p(-1, 5000));
    assert_eq!(s.pointer(), p(0, 799));
    region(&mut s, p(900, 700), p(5000, 5000));
    assert_eq!(s.selection(), Some(Rect::new(900, 700, 1000, 800)));
}

#[test]
fn bounds_with_a_negative_origin_work() {
    let bounds = Rect::new(-1920, -100, 1000, 980);
    let mut s = Snip::new(bounds, &[], &[bounds], 6, 4);
    s.pointer_move(p(-5000, -5000));
    assert_eq!(s.pointer(), p(-1920, -100));
    region(&mut s, p(-1000, 0), p(-900, 50));
    assert_eq!(s.selection(), Some(Rect::new(-1000, 0, -899, 51)));
}

#[test]
fn releasing_far_away_without_a_move_still_makes_a_region() {
    let mut s = snip();
    s.pointer_down(p(10, 10));
    assert_eq!(s.pointer_up(p(300, 200)), Outcome::Continue);
    assert_eq!(s.phase(), Phase::Adjusting);
    assert_eq!(s.selection(), Some(Rect::new(10, 10, 301, 201)));
}

#[test]
fn a_new_region_is_clipped_to_the_bounds() {
    let mut s = snip();
    s.pointer_down(p(990, 790));
    s.pointer_up(p(2000, 2000));
    assert_eq!(s.selection(), Some(Rect::new(990, 790, 1000, 800)));
}

// ---- adjusting: outside presses --------------------------------------------------------------

#[test]
fn a_click_outside_an_adjusted_region_keeps_it() {
    let mut s = snip();
    region(&mut s, p(100, 100), p(300, 300));
    let before = s.selection();
    s.pointer_down(p(700, 600));
    assert_eq!(s.phase(), Phase::Idle);
    assert_eq!(s.pointer_up(p(700, 600)), Outcome::Continue);
    assert_eq!(s.phase(), Phase::Adjusting);
    assert_eq!(s.selection(), before);
}

#[test]
fn a_drag_outside_an_adjusted_region_makes_a_new_one() {
    let mut s = snip();
    region(&mut s, p(100, 100), p(300, 300));
    s.pointer_down(p(500, 500));
    s.pointer_move(p(600, 560));
    assert_eq!(s.phase(), Phase::Dragging);
    s.pointer_up(p(600, 560));
    assert_eq!(s.selection(), Some(Rect::new(500, 500, 601, 561)));
}

#[test]
fn a_far_release_outside_makes_a_new_region_and_forgets_the_old() {
    let mut s = snip();
    region(&mut s, p(100, 100), p(300, 300));
    s.pointer_down(p(500, 500));
    s.pointer_up(p(700, 700));
    assert_eq!(s.selection(), Some(Rect::new(500, 500, 701, 701)));
    // a later click outside keeps the NEW region
    s.pointer_down(p(20, 700));
    s.pointer_up(p(20, 700));
    assert_eq!(s.selection(), Some(Rect::new(500, 500, 701, 701)));
}

#[test]
fn nothing_is_highlighted_while_a_press_is_pending_outside() {
    let mut s = snip();
    region(&mut s, p(100, 100), p(300, 300));
    s.pointer_down(p(700, 600));
    s.pointer_move(p(701, 601));
    assert_eq!(s.highlight(), None);
}

// ---- grips -----------------------------------------------------------------------------------

fn adjusted() -> Snip {
    let mut s = snip();
    region(&mut s, p(100, 100), p(300, 300)); // 100..301
    s
}

#[test]
fn grips_corners_edges_inside_outside() {
    let s = adjusted();
    assert_eq!(s.grip_at(p(100, 100)), Some(Grip::NW));
    assert_eq!(s.grip_at(p(300, 100)), Some(Grip::NE));
    assert_eq!(s.grip_at(p(100, 300)), Some(Grip::SW));
    assert_eq!(s.grip_at(p(300, 300)), Some(Grip::SE));
    assert_eq!(s.grip_at(p(100, 200)), Some(Grip::W));
    assert_eq!(s.grip_at(p(300, 200)), Some(Grip::E));
    assert_eq!(s.grip_at(p(200, 100)), Some(Grip::N));
    assert_eq!(s.grip_at(p(200, 300)), Some(Grip::S));
    assert_eq!(s.grip_at(p(200, 200)), Some(Grip::Move));
    assert_eq!(s.grip_at(p(50, 50)), None);
    assert_eq!(s.grip_at(p(600, 600)), None);
}

#[test]
fn grips_reach_a_little_outside_the_edge() {
    let s = adjusted();
    assert_eq!(s.grip_at(p(94, 94)), Some(Grip::NW));
    assert_eq!(s.grip_at(p(93, 94)), None);
    assert_eq!(s.grip_at(p(306, 200)), Some(Grip::E));
    assert_eq!(s.grip_at(p(308, 200)), None);
}

#[test]
fn corners_win_over_edges_near_the_corner() {
    let s = adjusted();
    assert_eq!(s.grip_at(p(104, 104)), Some(Grip::NW));
    assert_eq!(s.grip_at(p(296, 104)), Some(Grip::NE));
    assert_eq!(s.grip_at(p(104, 296)), Some(Grip::SW));
    assert_eq!(s.grip_at(p(296, 296)), Some(Grip::SE));
    // just beyond the grip width it is an edge
    assert_eq!(s.grip_at(p(107, 200)), Some(Grip::Move));
    assert_eq!(s.grip_at(p(200, 107)), Some(Grip::Move));
}

#[test]
fn grip_at_is_none_outside_adjusting() {
    let s = snip();
    assert_eq!(s.grip_at(p(10, 10)), None);
}

#[test]
fn free_grip_function_on_a_tiny_rect_prefers_corners() {
    let r = Rect::new(10, 10, 12, 12);
    assert_eq!(grip_at(&r, p(10, 10), 6), Some(Grip::NW));
    assert_eq!(grip_at(&r, p(11, 11), 6), Some(Grip::NW));
}

// ---- resizing and moving ---------------------------------------------------------------------

#[test]
fn dragging_the_east_edge_resizes() {
    let mut s = adjusted();
    s.pointer_down(p(300, 200));
    s.pointer_move(p(400, 250));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 401, 301)));
    s.pointer_up(p(400, 250));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 401, 301)));
    assert_eq!(s.phase(), Phase::Adjusting);
}

#[test]
fn dragging_the_north_west_corner_resizes_both() {
    let mut s = adjusted();
    s.pointer_down(p(100, 100));
    s.pointer_move(p(150, 120));
    assert_eq!(s.selection(), Some(Rect::new(150, 120, 301, 301)));
}

#[test]
fn dragging_the_south_edge_keeps_the_width() {
    let mut s = adjusted();
    s.pointer_down(p(200, 300));
    s.pointer_move(p(250, 400));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 301, 401)));
}

#[test]
fn an_edge_dragged_past_the_opposite_edge_flips() {
    let mut s = adjusted();
    s.pointer_down(p(300, 200));
    s.pointer_move(p(50, 200));
    assert_eq!(s.selection(), Some(Rect::new(50, 100, 101, 301)));
    // and back again
    s.pointer_move(p(400, 200));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 401, 301)));
}

#[test]
fn a_corner_dragged_past_the_opposite_corner_flips_both_axes() {
    let mut s = adjusted();
    s.pointer_down(p(300, 300));
    s.pointer_move(p(50, 20));
    assert_eq!(s.selection(), Some(Rect::new(50, 20, 101, 101)));
}

#[test]
fn resizing_never_leaves_the_bounds_or_gets_empty() {
    let mut s = adjusted();
    s.pointer_down(p(300, 300));
    s.pointer_move(p(5000, 5000));
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 1000, 800)));
    s.pointer_move(p(100, 100));
    let r = s.selection().unwrap();
    assert!(!r.is_empty());
    assert_eq!((r.width(), r.height()), (1, 1));
}

#[test]
fn moving_shifts_the_selection_by_the_drag_distance() {
    let mut s = adjusted();
    s.pointer_down(p(200, 200));
    s.pointer_move(p(230, 190));
    assert_eq!(s.selection(), Some(Rect::new(130, 90, 331, 291)));
    s.pointer_up(p(230, 190));
    assert_eq!(s.selection(), Some(Rect::new(130, 90, 331, 291)));
}

#[test]
fn moving_is_clamped_inside_the_bounds_and_keeps_the_size() {
    let mut s = adjusted();
    s.pointer_down(p(200, 200));
    s.pointer_move(p(5000, 5000));
    assert_eq!(s.selection(), Some(Rect::new(799, 599, 1000, 800)));
    s.pointer_move(p(-5000, -5000));
    assert_eq!(s.selection(), Some(Rect::new(0, 0, 201, 201)));
}

#[test]
fn after_the_release_a_move_move_does_nothing() {
    let mut s = adjusted();
    s.pointer_down(p(200, 200));
    s.pointer_move(p(210, 210));
    s.pointer_up(p(210, 210));
    let r = s.selection();
    s.pointer_move(p(500, 500));
    assert_eq!(s.selection(), r);
}

// ---- keys ------------------------------------------------------------------------------------

#[test]
fn arrows_move_by_one_pixel() {
    let mut s = adjusted();
    s.key(Key::Left, false);
    assert_eq!(s.selection(), Some(Rect::new(99, 100, 300, 301)));
    s.key(Key::Up, false);
    s.key(Key::Right, false);
    s.key(Key::Right, false);
    s.key(Key::Down, false);
    s.key(Key::Down, false);
    assert_eq!(s.selection(), Some(Rect::new(101, 101, 302, 302)));
}

#[test]
fn arrows_stop_at_the_bounds() {
    let mut s = snip();
    region(&mut s, p(0, 0), p(50, 50));
    s.key(Key::Left, false);
    s.key(Key::Up, false);
    assert_eq!(s.selection(), Some(Rect::new(0, 0, 51, 51)));
    let mut s = snip();
    region(&mut s, p(950, 750), p(999, 799));
    s.key(Key::Right, false);
    s.key(Key::Down, false);
    assert_eq!(s.selection(), Some(Rect::new(950, 750, 1000, 800)));
}

#[test]
fn shift_arrows_resize_right_and_bottom() {
    let mut s = adjusted();
    s.key(Key::Right, true);
    s.key(Key::Down, true);
    s.key(Key::Down, true);
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 302, 303)));
    s.key(Key::Left, true);
    s.key(Key::Up, true);
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 301, 302)));
}

#[test]
fn shift_arrows_keep_at_least_one_pixel_and_stay_inside() {
    let mut s = adjusted();
    for _ in 0..1000 {
        s.key(Key::Left, true);
        s.key(Key::Up, true);
    }
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 101, 101)));
    for _ in 0..2000 {
        s.key(Key::Right, true);
        s.key(Key::Down, true);
    }
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 1000, 800)));
}

#[test]
fn arrows_do_nothing_outside_adjusting_or_during_a_grab() {
    let mut s = snip();
    s.key(Key::Left, false);
    assert_eq!(s.selection(), None);
    let mut s = adjusted();
    s.pointer_down(p(200, 200));
    s.key(Key::Left, false);
    s.key(Key::Right, true);
    assert_eq!(s.selection(), Some(Rect::new(100, 100, 301, 301)));
}

#[test]
fn escape_cancels_in_every_phase() {
    let mut s = snip();
    assert_eq!(s.key(Key::Escape, false), Outcome::Cancel);
    s.pointer_down(p(10, 10));
    s.pointer_move(p(100, 100));
    assert_eq!(s.phase(), Phase::Dragging);
    assert_eq!(s.key(Key::Escape, false), Outcome::Cancel);
    s.pointer_up(p(100, 100));
    assert_eq!(s.key(Key::Escape, true), Outcome::Cancel);
}

#[test]
fn enter_confirms_the_adjusted_region() {
    let mut s = adjusted();
    assert_eq!(
        s.key(Key::Enter, false),
        Outcome::Done(Rect::new(100, 100, 301, 301))
    );
}

#[test]
fn enter_in_idle_takes_the_target_under_the_pointer() {
    let win = Rect::new(100, 100, 300, 300);
    let mut s = with_windows(&[win]);
    s.pointer_move(p(150, 150));
    assert_eq!(s.key(Key::Enter, false), Outcome::Done(win));
    s.pointer_move(p(800, 700));
    assert_eq!(s.key(Key::Enter, false), Outcome::Done(BOUNDS));
}

#[test]
fn enter_with_nothing_under_the_pointer_or_during_a_press_does_nothing() {
    let mut s = Snip::new(BOUNDS, &[], &[], 6, 4);
    s.pointer_move(p(10, 10));
    assert_eq!(s.key(Key::Enter, false), Outcome::Continue);
    let mut s = snip();
    s.pointer_down(p(10, 10));
    assert_eq!(s.key(Key::Enter, false), Outcome::Continue);
    s.pointer_move(p(100, 100));
    assert_eq!(s.key(Key::Enter, false), Outcome::Continue);
}

// ---- double click and confirm ----------------------------------------------------------------

#[test]
fn double_click_inside_confirms_outside_does_not() {
    let mut s = adjusted();
    assert_eq!(
        s.double_click(p(200, 200)),
        Outcome::Done(Rect::new(100, 100, 301, 301))
    );
    assert_eq!(s.double_click(p(600, 600)), Outcome::Continue);
    let mut idle = snip();
    assert_eq!(idle.double_click(p(200, 200)), Outcome::Continue);
}

#[test]
fn confirm_only_in_adjusting() {
    assert_eq!(snip().confirm(), Outcome::Continue);
    assert_eq!(
        adjusted().confirm(),
        Outcome::Done(Rect::new(100, 100, 301, 301))
    );
    let mut s = snip();
    s.pointer_down(p(10, 10));
    s.pointer_move(p(100, 100));
    assert_eq!(s.confirm(), Outcome::Continue);
}

// ---- layout helpers --------------------------------------------------------------------------

#[test]
fn label_sits_above_the_top_left_corner() {
    let sel = Rect::new(100, 100, 300, 300);
    assert_eq!(
        label_rect(&sel, 80, 20, 4, &BOUNDS),
        Rect::new(100, 76, 180, 96)
    );
}

#[test]
fn label_goes_inside_when_the_selection_touches_the_top() {
    let sel = Rect::new(100, 10, 300, 300);
    assert_eq!(
        label_rect(&sel, 80, 20, 4, &BOUNDS),
        Rect::new(104, 14, 184, 34)
    );
    let at_top = Rect::new(100, 0, 300, 300);
    assert_eq!(
        label_rect(&at_top, 80, 20, 4, &BOUNDS),
        Rect::new(104, 4, 184, 24)
    );
}

#[test]
fn label_stays_inside_the_bounds_at_the_right() {
    let sel = Rect::new(950, 100, 990, 300);
    assert_eq!(
        label_rect(&sel, 80, 20, 4, &BOUNDS),
        Rect::new(920, 76, 1000, 96)
    );
}

#[test]
fn toolbar_below_right_aligned() {
    let sel = Rect::new(100, 100, 300, 300);
    assert_eq!(
        toolbar_rect(&sel, 100, 30, 4, &BOUNDS),
        Rect::new(200, 304, 300, 334)
    );
}

#[test]
fn toolbar_above_when_there_is_no_room_below() {
    let sel = Rect::new(100, 100, 300, 790);
    assert_eq!(
        toolbar_rect(&sel, 100, 30, 4, &BOUNDS),
        Rect::new(200, 66, 300, 96)
    );
}

#[test]
fn toolbar_inside_when_neither_fits() {
    let sel = Rect::new(100, 0, 300, 800);
    assert_eq!(
        toolbar_rect(&sel, 100, 30, 4, &BOUNDS),
        Rect::new(196, 766, 296, 796)
    );
}

#[test]
fn toolbar_below_fits_exactly_at_the_bottom() {
    let sel = Rect::new(100, 100, 300, 766);
    // below.bottom = 766 + 4 + 30 = 800 = bounds.bottom
    assert_eq!(
        toolbar_rect(&sel, 100, 30, 4, &BOUNDS),
        Rect::new(200, 770, 300, 800)
    );
}

#[test]
fn toolbar_is_kept_inside_at_the_left() {
    let sel = Rect::new(10, 100, 50, 300);
    let t = toolbar_rect(&sel, 100, 30, 4, &BOUNDS);
    assert_eq!(t.left, 0);
    assert_eq!((t.width(), t.height()), (100, 30));
}

#[test]
fn hint_is_centred_near_the_top_of_the_monitor() {
    let monitor = Rect::new(1000, 0, 2920, 1080);
    assert_eq!(
        hint_rect(&monitor, 400, 40, 20),
        Rect::new(1760, 20, 2160, 60)
    );
}

#[test]
fn hint_wider_than_the_monitor_is_kept_inside() {
    let monitor = Rect::new(1000, 0, 2920, 1080);
    let h = hint_rect(&monitor, 3000, 40, 20);
    assert_eq!(h.left, 1000);
    assert_eq!(h.top, 20);
}

#[test]
fn hint_works_on_a_monitor_with_negative_coordinates() {
    let monitor = Rect::new(-1920, -200, 0, 880);
    assert_eq!(
        hint_rect(&monitor, 400, 40, 20),
        Rect::new(-1160, -180, -760, -140)
    );
}

#[test]
fn size_label_uses_the_multiplication_sign() {
    assert_eq!(size_label(&Rect::new(0, 0, 1920, 1080)), "1920 \u{d7} 1080");
    assert_eq!(size_label(&Rect::new(5, 5, 6, 6)), "1 \u{d7} 1");
}

/// Two monitors of different height, aligned at the bottom: the corner above the shorter one is
/// shown by no monitor, so the overlay passes the selection's monitor, not the virtual screen.
#[test]
fn label_and_toolbar_stay_on_a_shorter_monitor() {
    let laptop = Rect::new(0, 360, 1920, 1440);
    let sel = Rect::new(100, 360, 400, 600);
    let label = label_rect(&sel, 80, 24, 8, &laptop);
    assert!(label.top >= laptop.top, "{label:?}");
    let bar = toolbar_rect(&Rect::new(100, 1200, 400, 1440), 200, 30, 8, &laptop);
    assert!(
        bar.top >= laptop.top && bar.bottom <= laptop.bottom,
        "{bar:?}"
    );
}
