//! Windows: the frozen picture (one GDI copy of the whole virtual screen), the dimmed overlay
//! window on top of all monitors, painting and input. Everything runs on the calling thread and in
//! physical pixels (the thread is made per-monitor DPI aware), so the overlay's client
//! coordinates are the picture's coordinates on every monitor, whatever its scaling.
//!
//! Window procedure state lives in a thread-local; the procedure never holds it across a call that
//! could send a message back (capture, show, destroy), so re-entry finds it free.

use std::cell::RefCell;
use std::ffi::c_void;
use std::time::Instant;

use windows::core::{w, BOOL, PCWSTR};
use windows::Win32::Foundation::{
    COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM,
};
use windows::Win32::Graphics::Dwm::{
    DwmFlush, DwmGetWindowAttribute, DwmSetWindowAttribute, DWMWA_CLOAKED,
    DWMWA_EXTENDED_FRAME_BOUNDS, DWMWA_TRANSITIONS_FORCEDISABLED,
};
use windows::Win32::Graphics::Gdi::{
    BeginPaint, BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, CreateFontW,
    CreateSolidBrush, DeleteDC, DeleteObject, DrawTextW, EndPaint, EnumDisplayMonitors, FillRect,
    GdiFlush, GetDC, GetMonitorInfoW, GetTextExtentPoint32W, InvalidateRect, ReleaseDC,
    ScreenToClient, SelectObject, SetBkMode, SetTextColor, SetViewportOrgEx, UpdateWindow,
    BITMAPINFO, BITMAPINFOHEADER, BI_RGB, CAPTUREBLT, CLEARTYPE_QUALITY, CLIP_DEFAULT_PRECIS,
    DEFAULT_CHARSET, DIB_RGB_COLORS, DT_CENTER, DT_SINGLELINE, DT_VCENTER, FW_NORMAL, HBITMAP,
    HBRUSH, HDC, HFONT, HGDIOBJ, HMONITOR, MONITORINFO, OUT_DEFAULT_PRECIS, PAINTSTRUCT, SRCCOPY,
    TRANSPARENT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::{
    AttachThreadInput, GetCurrentProcessId, GetCurrentThreadId,
};
use windows::Win32::UI::HiDpi::{
    GetDpiForMonitor, SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    MDT_EFFECTIVE_DPI,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetKeyState, ReleaseCapture, SetCapture, SetFocus, VK_DOWN, VK_ESCAPE, VK_LEFT, VK_RETURN,
    VK_RIGHT, VK_SHIFT, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW,
    EnumWindows, GetClassNameW, GetCursorPos, GetForegroundWindow, GetMessageW, GetSystemMetrics,
    GetWindowDisplayAffinity, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId,
    InternalGetWindowText, IsIconic, IsWindowVisible, LoadCursorW, PostQuitMessage,
    RegisterClassExW, SetCursor, SetForegroundWindow, SetWindowDisplayAffinity, ShowWindow,
    TranslateMessage, CS_DBLCLKS, GWL_EXSTYLE, HTCLIENT, IDC_ARROW, IDC_CROSS, IDC_HAND,
    IDC_SIZEALL, IDC_SIZENESW, IDC_SIZENS, IDC_SIZENWSE, IDC_SIZEWE, MSG, SM_CXVIRTUALSCREEN,
    SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SW_HIDE, SW_SHOW,
    WDA_EXCLUDEFROMCAPTURE, WDA_NONE, WINDOW_DISPLAY_AFFINITY, WM_ACTIVATE, WM_DESTROY,
    WM_DISPLAYCHANGE, WM_DPICHANGED, WM_ERASEBKGND, WM_KEYDOWN, WM_LBUTTONDBLCLK, WM_LBUTTONDOWN,
    WM_LBUTTONUP, WM_MOUSEMOVE, WM_PAINT, WM_RBUTTONUP, WM_SETCURSOR, WNDCLASSEXW,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};

use crate::geometry::{Point, Rect};
use crate::model::{self, Grip, Key, Phase, Snip};
use crate::pixels;
use crate::{Error, Options, Outcome, Timings};

const CLASS: PCWSTR = w!("NemoScreenSnip");
/// Sizes at 100 % scaling; multiplied by the monitor's DPI / 96.
const BORDER: i32 = 2;
const HANDLE: i32 = 8;
const GRIP: i32 = 8;
const SLOP: i32 = 4;
const FONT: i32 = 14;
const BOX_H: i32 = 30;
const PAD: i32 = 12;
const GAP: i32 = 8;

const WHITE: COLORREF = COLORREF(0x00FF_FFFF);
const INK: COLORREF = COLORREF(0x0020_2020);
const EDGE: COLORREF = COLORREF(0x0000_0000);

fn scale(v: i32, dpi: u32) -> i32 {
    (v * dpi as i32 + 48) / 96
}

fn rect(r: &RECT) -> Rect {
    Rect::new(r.left, r.top, r.right, r.bottom)
}

fn win_rect(r: &Rect) -> RECT {
    RECT {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
    }
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().collect()
}

/// A top-down 32-bit DIB section selected into its own memory DC.
struct Dib {
    dc: HDC,
    bmp: HBITMAP,
    old: HGDIOBJ,
    bits: *mut u32,
    len: usize,
}

impl Dib {
    fn new(width: i32, height: i32) -> Result<Dib, Error> {
        unsafe {
            let screen = GetDC(None);
            let dc = CreateCompatibleDC(Some(screen));
            ReleaseDC(None, screen);
            if dc.is_invalid() {
                return Err(Error::System("dc"));
            }
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width,
                    biHeight: -height,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits: *mut c_void = std::ptr::null_mut();
            let bmp = match CreateDIBSection(Some(dc), &info, DIB_RGB_COLORS, &mut bits, None, 0) {
                Ok(b) if !bits.is_null() => b,
                _ => {
                    let _ = DeleteDC(dc);
                    return Err(Error::System("bitmap"));
                }
            };
            let old = SelectObject(dc, bmp.into());
            Ok(Dib {
                dc,
                bmp,
                old,
                bits: bits.cast(),
                len: width as usize * height as usize,
            })
        }
    }

    fn pixels(&self) -> &[u32] {
        unsafe { std::slice::from_raw_parts(self.bits, self.len) }
    }

    fn pixels_mut(&mut self) -> &mut [u32] {
        unsafe { std::slice::from_raw_parts_mut(self.bits, self.len) }
    }
}

impl Drop for Dib {
    fn drop(&mut self) {
        unsafe {
            SelectObject(self.dc, self.old);
            let _ = DeleteObject(self.bmp.into());
            let _ = DeleteDC(self.dc);
        }
    }
}

/// Keeps this app's windows out of screen captures until dropped (Windows 10 2004 and later; on
/// older systems the call fails and the app simply stays in the picture). Only windows that had
/// no affinity are touched, so a protected window keeps its protection.
/// Holds raw window values (not `HWND`) so it can travel to the owning thread and back.
pub struct HiddenFromCapture(Vec<isize>);

impl HiddenFromCapture {
    /// Call on the thread that owns the windows.
    pub fn new(hwnds: &[isize]) -> Self {
        let mut done = Vec::new();
        for &raw in hwnds {
            let h = HWND(raw as *mut c_void);
            unsafe {
                if !IsWindowVisible(h).as_bool() {
                    continue;
                }
                let mut current = 0u32;
                if GetWindowDisplayAffinity(h, &mut current).is_err() || current != WDA_NONE.0 {
                    continue;
                }
                if SetWindowDisplayAffinity(h, WDA_EXCLUDEFROMCAPTURE).is_ok() {
                    done.push(raw);
                }
            }
        }
        Self(done)
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// Restores the windows (also done on drop); call on the owning thread.
    pub fn restore(mut self) {
        self.undo();
    }

    fn undo(&mut self) {
        for raw in self.0.drain(..) {
            let h = HWND(raw as *mut c_void);
            unsafe {
                let _ = SetWindowDisplayAffinity(h, WINDOW_DISPLAY_AFFINITY(WDA_NONE.0));
            }
        }
    }
}

impl Drop for HiddenFromCapture {
    fn drop(&mut self) {
        self.undo();
    }
}

struct Monitor {
    area: Rect,
    dpi: u32,
}

struct Brushes {
    white: HBRUSH,
    ink: HBRUSH,
    edge: HBRUSH,
}

struct State {
    hwnd: HWND,
    bounds: Rect,
    snip: Snip,
    frozen: Dib,
    dimmed: Dib,
    monitors: Vec<Monitor>,
    idle: Vec<u16>,
    adjust: Vec<u16>,
    confirm: Vec<u16>,
    cancel: Vec<u16>,
    measure: HDC,
    fonts: Vec<(u32, HFONT)>,
    brushes: Brushes,
    /// What was drawn last time (overlay items), to repaint only what changes.
    drawn: Vec<Drawn>,
    /// The confirm and cancel buttons as last laid out.
    buttons: Option<(Rect, Rect)>,
    activated: bool,
    result: Option<model::Outcome>,
}

thread_local! {
    static STATE: RefCell<Option<State>> = const { RefCell::new(None) };
}

/// Runs `f` on the state unless a call further up the stack holds it.
fn with_state<R>(f: impl FnOnce(&mut State) -> R) -> Option<R> {
    STATE.with(|s| s.try_borrow_mut().ok()?.as_mut().map(f))
}

/// One overlay item as drawn: its area plus everything else that decides its pixels (handles
/// shown, text, light box), so an item that changes in place is still repainted.
#[derive(Clone, PartialEq, Eq)]
struct Drawn {
    area: Rect,
    look: Vec<u16>,
}

/// One text item of the overlay: a box with a line of text.
struct TextBox {
    area: Rect,
    text: Vec<u16>,
    dpi: u32,
    light: bool,
}

struct Layout {
    highlight: Option<(Rect, u32)>,
    handles: bool,
    boxes: Vec<TextBox>,
    buttons: Option<(Rect, Rect)>,
}

impl State {
    fn dpi_at(&self, p: Point) -> u32 {
        self.monitors
            .iter()
            .find(|m| m.area.contains(p))
            .map_or(96, |m| m.dpi)
    }

    fn monitor_at(&self, p: Point) -> Option<&Monitor> {
        self.monitors.iter().find(|m| m.area.contains(p))
    }

    fn font(&mut self, dpi: u32) -> HFONT {
        if let Some((_, f)) = self.fonts.iter().find(|(d, _)| *d == dpi) {
            return *f;
        }
        let f = unsafe {
            CreateFontW(
                -scale(FONT, dpi),
                0,
                0,
                0,
                FW_NORMAL.0 as i32,
                0,
                0,
                0,
                DEFAULT_CHARSET,
                OUT_DEFAULT_PRECIS,
                CLIP_DEFAULT_PRECIS,
                CLEARTYPE_QUALITY,
                0,
                w!("Segoe UI"),
            )
        };
        self.fonts.push((dpi, f));
        f
    }

    fn text_width(&mut self, text: &[u16], dpi: u32) -> i32 {
        let font = self.font(dpi);
        let mut size = SIZE::default();
        unsafe {
            let old = SelectObject(self.measure, font.into());
            let _ = GetTextExtentPoint32W(self.measure, text, &mut size);
            SelectObject(self.measure, old);
        }
        size.cx
    }

    fn layout(&mut self) -> Layout {
        let bounds = self.bounds;
        let phase = self.snip.phase();
        let pointer = self.snip.pointer();
        let mut out = Layout {
            highlight: None,
            handles: phase == Phase::Adjusting,
            boxes: Vec::new(),
            buttons: None,
        };
        if let Some(sel) = self.snip.highlight() {
            let corner = Point::new(sel.left, sel.top);
            let dpi = self.dpi_at(corner);
            // Label and buttons stay on the selection's monitor: the virtual screen can have
            // corners no monitor shows (monitors of different size or offset).
            let bounds = self.monitor_at(corner).map_or(bounds, |m| m.area);
            out.highlight = Some((sel, dpi));
            let text = wide(&model::size_label(&sel));
            let width = self.text_width(&text, dpi) + scale(PAD, dpi);
            let area = model::label_rect(
                &sel,
                width,
                scale(BOX_H, dpi) * 4 / 5,
                scale(GAP, dpi),
                &bounds,
            );
            out.boxes.push(TextBox {
                area,
                text,
                dpi,
                light: false,
            });
            if phase == Phase::Adjusting {
                let pad = scale(PAD, dpi);
                let wc = self.text_width(&self.confirm.clone(), dpi) + 2 * pad;
                let wx = self.text_width(&self.cancel.clone(), dpi) + 2 * pad;
                let gap = scale(GAP, dpi);
                let bar = model::toolbar_rect(&sel, wc + gap + wx, scale(BOX_H, dpi), gap, &bounds);
                let confirm = Rect::sized(bar.left, bar.top, wc, bar.height());
                let cancel = Rect::sized(bar.left + wc + gap, bar.top, wx, bar.height());
                out.boxes.push(TextBox {
                    area: confirm,
                    text: self.confirm.clone(),
                    dpi,
                    light: true,
                });
                out.boxes.push(TextBox {
                    area: cancel,
                    text: self.cancel.clone(),
                    dpi,
                    light: false,
                });
                out.buttons = Some((confirm, cancel));
            }
        }
        let hint = match phase {
            Phase::Idle => Some(self.idle.clone()),
            Phase::Adjusting => Some(self.adjust.clone()),
            Phase::Dragging => None,
        };
        if let (Some(text), Some(mon)) = (hint, self.monitor_at(pointer).map(|m| (m.area, m.dpi))) {
            let (area, dpi) = mon;
            let width = self.text_width(&text, dpi) + 2 * scale(PAD, dpi);
            let r = model::hint_rect(&area, width, scale(BOX_H, dpi), scale(GAP, dpi) * 3);
            // Out of the way when the selection is underneath.
            let blocked = out
                .highlight
                .is_some_and(|(h, _)| !h.intersect(&r).is_empty() && phase != Phase::Idle);
            if !blocked {
                out.boxes.push(TextBox {
                    area: r,
                    text,
                    dpi,
                    light: false,
                });
            }
        }
        out
    }

    /// Marks the old and new overlay items for repainting.
    fn refresh(&mut self) {
        let layout = self.layout();
        let mut now = Vec::new();
        if let Some((h, dpi)) = layout.highlight {
            now.push(Drawn {
                area: h.inflate(scale(BORDER + HANDLE, dpi) + 2),
                look: vec![u16::from(layout.handles)],
            });
        }
        now.extend(layout.boxes.iter().map(|b| Drawn {
            area: b.area.inflate(1),
            look: b.text.iter().copied().chain([u16::from(b.light)]).collect(),
        }));
        self.buttons = layout.buttons;
        // Only what changed: an unchanged hint must not widen the repainted area.
        let old = &self.drawn;
        let changed = old
            .iter()
            .filter(|d| !now.contains(d))
            .chain(now.iter().filter(|d| !old.contains(d)));
        for d in changed {
            let wr = win_rect(&d.area);
            unsafe {
                let _ = InvalidateRect(Some(self.hwnd), Some(&wr), false);
            }
        }
        self.drawn = now;
    }

    fn paint(&mut self, hdc: HDC, area: Rect) {
        let layout = self.layout();
        let (w, h) = (area.width(), area.height());
        unsafe {
            let back = CreateCompatibleDC(Some(hdc));
            let bmp = CreateCompatibleBitmap(hdc, w, h);
            let old = SelectObject(back, bmp.into());
            let _ = SetViewportOrgEx(back, -area.left, -area.top, None);
            let _ = BitBlt(
                back,
                area.left,
                area.top,
                w,
                h,
                Some(self.dimmed.dc),
                area.left,
                area.top,
                SRCCOPY,
            );
            if let Some((sel, dpi)) = layout.highlight {
                let bright = sel.intersect(&area);
                if !bright.is_empty() {
                    let _ = BitBlt(
                        back,
                        bright.left,
                        bright.top,
                        bright.width(),
                        bright.height(),
                        Some(self.frozen.dc),
                        bright.left,
                        bright.top,
                        SRCCOPY,
                    );
                }
                let t = scale(BORDER, dpi);
                // Inside the selection, so a whole monitor or a maximised window shows it too.
                frame(back, &sel, t, self.brushes.white);
                frame(back, &sel.inflate(-t), 1, self.brushes.edge);
                if layout.handles {
                    let s = scale(HANDLE, dpi);
                    for (x, y) in handle_points(&sel) {
                        let r = Rect::sized(x - s / 2, y - s / 2, s, s);
                        fill(back, &r.inflate(1), self.brushes.edge);
                        fill(back, &r, self.brushes.white);
                    }
                }
            }
            SetBkMode(back, TRANSPARENT);
            for b in &layout.boxes {
                let font = self.font(b.dpi);
                fill(back, &b.area.inflate(1), self.brushes.edge);
                fill(
                    back,
                    &b.area,
                    if b.light {
                        self.brushes.white
                    } else {
                        self.brushes.ink
                    },
                );
                SetTextColor(back, if b.light { INK } else { WHITE });
                let old_font = SelectObject(back, font.into());
                let mut text = b.text.clone();
                let mut r = win_rect(&b.area);
                DrawTextW(
                    back,
                    &mut text,
                    &mut r,
                    DT_CENTER | DT_VCENTER | DT_SINGLELINE,
                );
                SelectObject(back, old_font);
            }
            let _ = BitBlt(
                hdc,
                area.left,
                area.top,
                w,
                h,
                Some(back),
                area.left,
                area.top,
                SRCCOPY,
            );
            SelectObject(back, old);
            let _ = DeleteObject(bmp.into());
            let _ = DeleteDC(back);
        }
    }

    fn release(&mut self) {
        unsafe {
            for (_, f) in self.fonts.drain(..) {
                let _ = DeleteObject(f.into());
            }
            let _ = DeleteObject(self.brushes.white.into());
            let _ = DeleteObject(self.brushes.ink.into());
            let _ = DeleteObject(self.brushes.edge.into());
            let _ = DeleteDC(self.measure);
        }
    }
}

fn handle_points(r: &Rect) -> [(i32, i32); 8] {
    let (l, t, rr, b) = (r.left, r.top, r.right - 1, r.bottom - 1);
    let (cx, cy) = ((l + rr) / 2, (t + b) / 2);
    [
        (l, t),
        (cx, t),
        (rr, t),
        (rr, cy),
        (rr, b),
        (cx, b),
        (l, b),
        (l, cy),
    ]
}

fn fill(dc: HDC, r: &Rect, brush: HBRUSH) {
    let wr = win_rect(r);
    unsafe {
        FillRect(dc, &wr, brush);
    }
}

/// A frame of thickness `t` drawn inside `r`.
fn frame(dc: HDC, r: &Rect, t: i32, brush: HBRUSH) {
    fill(dc, &Rect::new(r.left, r.top, r.right, r.top + t), brush);
    fill(
        dc,
        &Rect::new(r.left, r.bottom - t, r.right, r.bottom),
        brush,
    );
    fill(dc, &Rect::new(r.left, r.top, r.left + t, r.bottom), brush);
    fill(dc, &Rect::new(r.right - t, r.top, r.right, r.bottom), brush);
}

fn point_of(lp: LPARAM) -> Point {
    Point::new(
        (lp.0 & 0xFFFF) as i16 as i32,
        ((lp.0 >> 16) & 0xFFFF) as i16 as i32,
    )
}

/// What a message asks of the window once the state is released.
enum After {
    Nothing,
    Capture,
    Release,
    Finish,
}

fn handle(f: impl FnOnce(&mut State) -> model::Outcome, capture: Option<bool>) -> After {
    with_state(|st| {
        let outcome = f(st);
        match outcome {
            model::Outcome::Continue => {
                st.refresh();
                match capture {
                    Some(true) => After::Capture,
                    Some(false) => After::Release,
                    None => After::Nothing,
                }
            }
            done => {
                st.result = Some(done);
                After::Finish
            }
        }
    })
    .unwrap_or(After::Nothing)
}

fn act(hwnd: HWND, after: After) {
    unsafe {
        match after {
            After::Nothing => {}
            After::Capture => {
                SetCapture(hwnd);
            }
            After::Release => {
                let _ = ReleaseCapture();
            }
            After::Finish => {
                let _ = ReleaseCapture();
                // Gone at once; the clipboard and the page follow.
                let _ = ShowWindow(hwnd, SW_HIDE);
                let _ = DestroyWindow(hwnd);
            }
        }
    }
}

fn cursor_for(st: &State) -> PCWSTR {
    let mut p = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut p);
        let _ = ScreenToClient(st.hwnd, &mut p);
    }
    let pt = Point::new(p.x, p.y);
    if let Some((c, x)) = st.buttons {
        if c.contains(pt) || x.contains(pt) {
            return IDC_HAND;
        }
    }
    match st.snip.grip_at(pt) {
        Some(Grip::Move) => IDC_SIZEALL,
        Some(Grip::N | Grip::S) => IDC_SIZENS,
        Some(Grip::E | Grip::W) => IDC_SIZEWE,
        Some(Grip::NW | Grip::SE) => IDC_SIZENWSE,
        Some(Grip::NE | Grip::SW) => IDC_SIZENESW,
        None => IDC_CROSS,
    }
}

unsafe extern "system" fn wndproc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
        WM_ERASEBKGND => return LRESULT(1),
        // The overlay spans monitors of different scaling on purpose: never let Windows resize it.
        WM_DPICHANGED => return LRESULT(0),
        WM_PAINT => {
            let mut ps = PAINTSTRUCT::default();
            let hdc = BeginPaint(hwnd, &mut ps);
            let area = rect(&ps.rcPaint);
            if !area.is_empty() {
                with_state(|st| st.paint(hdc, area));
            }
            let _ = EndPaint(hwnd, &ps);
            return LRESULT(0);
        }
        WM_SETCURSOR if (lp.0 & 0xFFFF) as u32 == HTCLIENT => {
            let id = with_state(|st| cursor_for(st)).unwrap_or(IDC_ARROW);
            if let Ok(c) = LoadCursorW(None, id) {
                SetCursor(Some(c));
            }
            return LRESULT(1);
        }
        WM_MOUSEMOVE => {
            let p = point_of(lp);
            act(hwnd, handle(|st| st.snip.pointer_move(p), None));
            return LRESULT(0);
        }
        WM_LBUTTONDOWN | WM_LBUTTONDBLCLK => {
            let p = point_of(lp);
            let double = msg == WM_LBUTTONDBLCLK;
            let after = handle(
                |st| {
                    if let Some((c, x)) = st.buttons {
                        if c.contains(p) {
                            return st.snip.confirm();
                        }
                        if x.contains(p) {
                            return model::Outcome::Cancel;
                        }
                    }
                    if double {
                        if let done @ model::Outcome::Done(_) = st.snip.double_click(p) {
                            return done;
                        }
                    }
                    st.snip.pointer_down(p)
                },
                Some(true),
            );
            act(hwnd, after);
            return LRESULT(0);
        }
        WM_LBUTTONUP => {
            let p = point_of(lp);
            act(hwnd, handle(|st| st.snip.pointer_up(p), Some(false)));
            return LRESULT(0);
        }
        WM_RBUTTONUP => {
            act(hwnd, handle(|_| model::Outcome::Cancel, None));
            return LRESULT(0);
        }
        WM_KEYDOWN => {
            let key = match wp.0 as u16 {
                k if k == VK_ESCAPE.0 => Some(Key::Escape),
                k if k == VK_RETURN.0 => Some(Key::Enter),
                k if k == VK_LEFT.0 => Some(Key::Left),
                k if k == VK_RIGHT.0 => Some(Key::Right),
                k if k == VK_UP.0 => Some(Key::Up),
                k if k == VK_DOWN.0 => Some(Key::Down),
                _ => None,
            };
            if let Some(key) = key {
                let shift = GetKeyState(VK_SHIFT.0 as i32) < 0;
                act(hwnd, handle(|st| st.snip.key(key, shift), None));
            }
            return LRESULT(0);
        }
        WM_ACTIVATE => {
            // Switching to another window (Alt+Tab, Win key) ends the snip, as the system's does.
            let active = (wp.0 & 0xFFFF) != 0;
            let leave = with_state(|st| {
                if active {
                    st.activated = true;
                    false
                } else {
                    st.activated && st.result.is_none()
                }
            })
            .unwrap_or(false);
            if leave {
                act(hwnd, handle(|_| model::Outcome::Cancel, None));
            }
        }
        // The monitor layout changed under the frozen picture: it no longer matches.
        WM_DISPLAYCHANGE => {
            act(hwnd, handle(|_| model::Outcome::Cancel, None));
            return LRESULT(0);
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            return LRESULT(0);
        }
        _ => {}
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}

fn virtual_screen() -> Rect {
    unsafe {
        Rect::sized(
            GetSystemMetrics(SM_XVIRTUALSCREEN),
            GetSystemMetrics(SM_YVIRTUALSCREEN),
            GetSystemMetrics(SM_CXVIRTUALSCREEN),
            GetSystemMetrics(SM_CYVIRTUALSCREEN),
        )
    }
}

unsafe extern "system" fn monitor_proc(
    mon: HMONITOR,
    _dc: HDC,
    _r: *mut RECT,
    data: LPARAM,
) -> BOOL {
    let list = &mut *(data.0 as *mut Vec<Monitor>);
    let mut info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    if GetMonitorInfoW(mon, &mut info).as_bool() {
        let (mut x, mut y) = (96u32, 96u32);
        if GetDpiForMonitor(mon, MDT_EFFECTIVE_DPI, &mut x, &mut y).is_err() {
            x = 96;
        }
        list.push(Monitor {
            area: rect(&info.rcMonitor),
            dpi: x.max(48),
        });
    }
    true.into()
}

fn class_is(hwnd: HWND, names: &[&str]) -> bool {
    let mut buf = [0u16; 64];
    let n = unsafe { GetClassNameW(hwnd, &mut buf) };
    let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
    names.iter().any(|c| *c == class)
}

/// Windows a click can take: visible, not minimised, not cloaked (other virtual desktops, suspended
/// apps), not click-through or tool windows, not this app's own, and either titled or the taskbar.
/// The desktop itself is left out: a click there takes the monitor.
fn usable(hwnd: HWND, own_pid: u32) -> bool {
    unsafe {
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return false;
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        // The taskbar is a tool window, but a click on it should take it.
        let taskbar = class_is(hwnd, &["Shell_TrayWnd", "Shell_SecondaryTrayWnd"]);
        if !taskbar && ex & (WS_EX_TOOLWINDOW.0 | WS_EX_TRANSPARENT.0) != 0 {
            return false;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == own_pid {
            return false;
        }
        let mut cloaked = 0u32;
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            (&mut cloaked as *mut u32).cast(),
            std::mem::size_of::<u32>() as u32,
        )
        .is_ok()
            && cloaked != 0
        {
            return false;
        }
        if class_is(hwnd, &["Progman", "WorkerW"]) {
            return false;
        }
        // `InternalGetWindowText` reads the stored caption without sending a message, so a hung
        // window cannot stall the snip.
        let mut title = [0u16; 2];
        taskbar || InternalGetWindowText(hwnd, &mut title) > 0
    }
}

/// The visible frame (without the invisible resize border of Windows 10/11).
fn frame_of(hwnd: HWND) -> Option<Rect> {
    let mut r = RECT::default();
    unsafe {
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&mut r as *mut RECT).cast(),
            std::mem::size_of::<RECT>() as u32,
        )
        .is_err()
            && GetWindowRect(hwnd, &mut r).is_err()
        {
            return None;
        }
    }
    Some(rect(&r)).filter(|r| !r.is_empty())
}

struct Collect {
    own_pid: u32,
    list: Vec<Rect>,
}

unsafe extern "system" fn window_proc(hwnd: HWND, data: LPARAM) -> BOOL {
    let c = &mut *(data.0 as *mut Collect);
    if usable(hwnd, c.own_pid) {
        if let Some(r) = frame_of(hwnd) {
            c.list.push(r);
        }
    }
    true.into()
}

fn register_class(instance: HINSTANCE) {
    let class = WNDCLASSEXW {
        cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
        style: CS_DBLCLKS,
        lpfnWndProc: Some(wndproc),
        hInstance: instance,
        lpszClassName: CLASS,
        ..Default::default()
    };
    // A second snip finds the class registered already; that failure is fine.
    unsafe {
        RegisterClassExW(&class);
    }
}

/// Keyboard focus for Esc and Enter. After the pause another app may be in front, and Windows then
/// refuses `SetForegroundWindow`; joining the front window's input queue for this one call is the
/// documented way around it (no input is simulated). Without it the first click activates the
/// overlay instead.
fn take_focus(hwnd: HWND) {
    unsafe {
        if SetForegroundWindow(hwnd).as_bool() {
            return;
        }
        let front = GetForegroundWindow();
        let theirs = GetWindowThreadProcessId(front, None);
        let ours = GetCurrentThreadId();
        if theirs != 0 && theirs != ours && AttachThreadInput(ours, theirs, true).as_bool() {
            let _ = BringWindowToTop(hwnd);
            let _ = SetForegroundWindow(hwnd);
            let _ = SetFocus(Some(hwnd));
            let _ = AttachThreadInput(ours, theirs, false);
        }
    }
}

/// Restores the thread's DPI awareness when the snip ends.
struct DpiScope(windows::Win32::UI::HiDpi::DPI_AWARENESS_CONTEXT);

impl Drop for DpiScope {
    fn drop(&mut self) {
        if !self.0 .0.is_null() {
            unsafe {
                SetThreadDpiAwarenessContext(self.0);
            }
        }
    }
}

pub fn run(options: Options) -> Result<(Outcome, Timings), Error> {
    let started = options.started.unwrap_or_else(Instant::now);
    let _dpi = DpiScope(unsafe {
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)
    });
    let screen = virtual_screen();
    if screen.is_empty() {
        return Err(Error::System("screen"));
    }
    let (w, h) = (screen.width(), screen.height());

    // 1. Freeze: one copy of all monitors.
    if options.flush_first {
        // The app's windows were just kept out of captures; let the compositor drop them first.
        unsafe {
            let _ = DwmFlush();
        }
    }
    let frozen = Dib::new(w, h)?;
    unsafe {
        let screen_dc = GetDC(None);
        let ok = BitBlt(
            frozen.dc,
            0,
            0,
            w,
            h,
            Some(screen_dc),
            screen.left,
            screen.top,
            SRCCOPY | CAPTUREBLT,
        );
        ReleaseDC(None, screen_dc);
        ok.map_err(|_| Error::System("capture"))?;
        let _ = GdiFlush();
    }
    let captured = started.elapsed();
    let mut dimmed = Dib::new(w, h)?;
    pixels::dim(frozen.pixels(), dimmed.pixels_mut());

    // 2. What a click can take, in picture coordinates.
    let mut monitors: Vec<Monitor> = Vec::new();
    let mut windows = Collect {
        own_pid: unsafe { GetCurrentProcessId() },
        list: Vec::new(),
    };
    unsafe {
        let _ = EnumDisplayMonitors(
            None,
            None,
            Some(monitor_proc),
            LPARAM(&mut monitors as *mut Vec<Monitor> as isize),
        );
        let _ = EnumWindows(
            Some(window_proc),
            LPARAM(&mut windows as *mut Collect as isize),
        );
    }
    for m in &mut monitors {
        m.area = m.area.offset(-screen.left, -screen.top);
    }
    let window_rects: Vec<Rect> = windows
        .list
        .iter()
        .map(|r| r.offset(-screen.left, -screen.top))
        .collect();
    let monitor_rects: Vec<Rect> = monitors.iter().map(|m| m.area).collect();
    let max_dpi = monitors.iter().map(|m| m.dpi).max().unwrap_or(96);
    let bounds = Rect::sized(0, 0, w, h);
    let snip = Snip::new(
        bounds,
        &window_rects,
        &monitor_rects,
        scale(GRIP, max_dpi),
        scale(SLOP, max_dpi),
    );

    // 3. The overlay window, exactly over the virtual screen.
    let hwnd = unsafe {
        let instance: HINSTANCE = GetModuleHandleW(None)
            .map_err(|_| Error::System("module"))?
            .into();
        register_class(instance);
        CreateWindowExW(
            WS_EX_TOPMOST | WS_EX_TOOLWINDOW,
            CLASS,
            w!(""),
            WS_POPUP,
            screen.left,
            screen.top,
            w,
            h,
            None,
            None,
            Some(instance),
            None,
        )
        .map_err(|_| Error::System("window"))?
    };
    unsafe {
        // No fade-in: the frozen picture must be there at once.
        let off = BOOL::from(true);
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_TRANSITIONS_FORCEDISABLED,
            (&off as *const BOOL).cast(),
            std::mem::size_of::<BOOL>() as u32,
        );
    }
    let texts = &options.texts;
    let measure = unsafe { CreateCompatibleDC(None) };
    let brushes = unsafe {
        Brushes {
            white: CreateSolidBrush(WHITE),
            ink: CreateSolidBrush(INK),
            edge: CreateSolidBrush(EDGE),
        }
    };
    STATE.with(|s| {
        *s.borrow_mut() = Some(State {
            hwnd,
            bounds,
            snip,
            frozen,
            dimmed,
            monitors,
            idle: wide(&texts.idle),
            adjust: wide(&texts.adjust),
            confirm: wide(&texts.confirm),
            cancel: wide(&texts.cancel),
            measure,
            fonts: Vec::new(),
            brushes,
            drawn: Vec::new(),
            buttons: None,
            activated: false,
            result: None,
        })
    });
    // Start with the window under the pointer already highlighted.
    let mut p = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut p);
    }
    let start = Point::new(p.x - screen.left, p.y - screen.top);
    with_state(|st| {
        st.snip.pointer_move(start);
        st.refresh();
    });
    unsafe {
        let _ = ShowWindow(hwnd, SW_SHOW);
        take_focus(hwnd);
        let _ = UpdateWindow(hwnd);
        let _ = DwmFlush();
    }
    let shown = started.elapsed();

    // 4. Until confirmed or cancelled.
    let mut msg = MSG::default();
    unsafe {
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    let state = STATE.with(|s| s.borrow_mut().take());
    let Some(mut state) = state else {
        return Err(Error::System("state"));
    };
    state.release();
    let timings = Timings { captured, shown };
    let outcome = match state.result {
        Some(model::Outcome::Done(r)) => {
            let rgba = pixels::crop_rgba(state.frozen.pixels(), w as usize, &r);
            Outcome::Taken {
                width: r.width() as u32,
                height: r.height() as u32,
                rgba,
            }
        }
        _ => Outcome::Cancelled,
    };
    Ok((outcome, timings))
}
