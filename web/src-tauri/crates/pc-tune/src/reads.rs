//! Gated reads for "Optimieren" (PC optimieren CONCEPT §1): values Windows keeps for its own
//! switches but Microsoft does not document (`3rd` in the catalogue).
//!
//! The table [`READS`] is closed: an id, the hive, one fixed key, one fixed value name, how the
//! value maps to on/off, and optionally one fixed policy pair. Nothing from the webview names a
//! key or a value. A row is only read once it is on [`VERIFIED_READS`] – compiled in, one line per
//! row after its hand test (`docs/MANUAL-TESTS.md`, PO-2-1, PO-3-2) passed on Windows 10 and 11. Until
//! then the row answers [`ReadState::NotChecked`] without touching the registry, and the page
//! says "Nemo kann das nicht nachsehen". Only the read methods of the [`Registry`] seam are used;
//! nothing here writes, and nothing runs by itself (the page reads on open and on "Nachsehen").

use crate::reg::{Registry, Value};
use serde::Serialize;

/// Which part of the registry a row reads.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Hive {
    /// `HKCU`.
    User,
    /// `HKLM` (64-bit view), read only.
    Machine,
}

/// How a stored value is read as on or off. Anything that does not fit is `Unknown`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shape {
    /// A `REG_DWORD` with one number for on and one for off.
    Dword { on: u32, off: u32 },
    /// A `REG_SZ` list `name=value;name=value;` with one `name` whose `1` is on and `0` is off.
    SzPair { name: &'static str },
}

/// A value that, when present, means an organisation set the switch (a documented policy).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Policy {
    pub hive: Hive,
    pub key: &'static str,
    pub name: &'static str,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Read {
    /// Stable: the page's texts and [`VERIFIED_READS`] are keyed by it.
    pub id: &'static str,
    pub hive: Hive,
    pub key: &'static str,
    pub name: &'static str,
    pub shape: Shape,
    pub policy: Option<Policy>,
}

/// The rows of package 2 (G1, G2, G3) and package 3 (G5, F4, G6). Later packages only add rows.
pub const READS: &[Read] = &[
    // G1 "Spielmodus": the switch under Settings → Gaming → Game Mode.
    Read {
        id: "gameMode",
        hive: Hive::User,
        key: r"Software\Microsoft\GameBar",
        name: "AutoGameModeEnabled",
        shape: Shape::Dword { on: 1, off: 0 },
        policy: None,
    },
    // G2 "Hintergrundaufnahme": the per-user capture switch of the Game Bar (Settings → Gaming →
    // Captures), below `HKCU\Software` like the rest. `System\GameConfigStore\GameDVR_Enabled`
    // is a second copy Windows does not always keep in step; PO-2-1 compares both.
    Read {
        id: "capture",
        hive: Hive::User,
        key: r"Software\Microsoft\Windows\CurrentVersion\GameDVR",
        name: "AppCaptureEnabled",
        shape: Shape::Dword { on: 1, off: 0 },
        // The documented group policy "Enables or disables Windows Game Recording and
        // Broadcasting" (`AllowGameDVR`).
        policy: Some(Policy {
            hive: Hive::Machine,
            key: r"SOFTWARE\Policies\Microsoft\Windows\GameDVR",
            name: "AllowGameDVR",
        }),
    },
    // G3 "Optimierungen für Spiele im Fenster" (Settings → Display → Graphics → default
    // settings, Windows 11).
    Read {
        id: "windowed",
        hive: Hive::User,
        key: r"Software\Microsoft\DirectX\UserGpuPreferences",
        name: "DirectXUserGlobalSettings",
        shape: Shape::SzPair {
            name: "SwapEffectUpgradeEnable",
        },
        policy: None,
    },
    // G5 "Hardwarebeschleunigte GPU-Planung" (Settings → Display → Graphics → default settings):
    // 2 = on, 1 = off; Windows writes it itself after asking for administrator rights. Read only.
    Read {
        id: "gpuScheduling",
        hive: Hive::Machine,
        key: r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers",
        name: "HwSchMode",
        shape: Shape::Dword { on: 2, off: 1 },
        policy: None,
    },
    // F4 "Speicheroptimierung" (Settings → System → Storage → Storage Sense): the value `01` of
    // the user's storage policy.
    Read {
        id: "storageSense",
        hive: Hive::User,
        key: r"Software\Microsoft\Windows\CurrentVersion\StorageSense\Parameters\StoragePolicy",
        name: "01",
        shape: Shape::Dword { on: 1, off: 0 },
        // The documented group policy "Allow Storage Sense" (`AllowStorageSenseGlobal`).
        policy: Some(Policy {
            hive: Hive::Machine,
            key: r"SOFTWARE\Policies\Microsoft\Windows\StorageSense",
            name: "AllowStorageSenseGlobal",
        }),
    },
    // G6 "Speicherintegrität" (Windows Security → Device security → Core isolation): shown only,
    // never offered to turn off. Read only.
    Read {
        id: "memoryIntegrity",
        hive: Hive::Machine,
        key: r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity",
        name: "Enabled",
        shape: Shape::Dword { on: 1, off: 0 },
        // The documented group policy "Turn On Virtualization Based Security", its setting for
        // memory integrity (`HypervisorEnforcedCodeIntegrity`).
        policy: Some(Policy {
            hive: Hive::Machine,
            key: r"SOFTWARE\Policies\Microsoft\Windows\DeviceGuard",
            name: "HypervisorEnforcedCodeIntegrity",
        }),
    },
];

/// The one id on [`VERIFIED_READS`] that has no row in [`READS`]: D2's memory speed, which comes
/// from the SMBIOS table (`system_info::ram_speed`), not from the registry. The app checks it
/// before reading (`src/optimize.rs`).
pub const RAM_SPEED: &str = "ramSpeed";

/// The rows whose read is checked by hand on Windows 10 and 11 (one line per row, with the
/// MANUAL-TESTS id in a comment). Empty in packages 2 and 3: every row says "Nemo kann das nicht
/// nachsehen" until its hand test (PO-2-1, PO-3-2) passed.
pub const VERIFIED_READS: &[&str] = &[];

/// Whether a row (or [`RAM_SPEED`]) passed its hand test and may be read.
pub fn verified(id: &str) -> bool {
    VERIFIED_READS.contains(&id)
}

/// What the page shows for a row. Never a key or a value.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    On,
    Off,
    /// Read, but missing or of a shape Nemo does not place: never guessed.
    Unknown,
    /// The row's listed policy is set: an organisation decides, Nemo offers nothing.
    Managed,
    /// Not on [`VERIFIED_READS`] (or not a row at all): not read.
    NotChecked,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct ReadState {
    pub id: &'static str,
    pub state: State,
}

fn get(reg: &dyn Registry, hive: Hive, key: &str, name: &str) -> Option<Value> {
    match hive {
        Hive::User => reg.get(key, name),
        Hive::Machine => reg.machine_get(key, name),
    }
    .ok()
    .flatten()
}

fn on_off(value: Option<&Value>, shape: Shape) -> State {
    let Some(value) = value else {
        return State::Unknown;
    };
    let pick = |on: bool| if on { State::On } else { State::Off };
    match shape {
        Shape::Dword { on, off } => match value.as_dword() {
            Some(n) if n == on => State::On,
            Some(n) if n == off => State::Off,
            _ => State::Unknown,
        },
        Shape::SzPair { name } => {
            let Some(text) = value.as_str() else {
                return State::Unknown;
            };
            // The last entry of the name counts (as when Windows reads the list).
            let mut found = None;
            for pair in text.split(';').filter(|p| !p.is_empty()) {
                match pair.split_once('=') {
                    Some((n, "1")) if n == name => found = Some(true),
                    Some((n, "0")) if n == name => found = Some(false),
                    Some((n, _)) if n == name => return State::Unknown,
                    _ => {}
                }
            }
            found.map_or(State::Unknown, pick)
        }
    }
}

fn read_row(reg: &dyn Registry, row: &Read) -> State {
    if let Some(p) = row.policy {
        if get(reg, p.hive, p.key, p.name).is_some() {
            return State::Managed;
        }
    }
    on_off(get(reg, row.hive, row.key, row.name).as_ref(), row.shape)
}

/// The state of one row, read only when `verified` lists it.
pub fn read_one(reg: &dyn Registry, id: &str, verified: &[&str]) -> State {
    match READS.iter().find(|r| r.id == id) {
        Some(row) if verified.contains(&row.id) => read_row(reg, row),
        _ => State::NotChecked,
    }
}

/// Every row with its state (`disk_opt_reads`), with the compiled [`VERIFIED_READS`].
pub fn read_all(reg: &dyn Registry) -> Vec<ReadState> {
    read_with(reg, VERIFIED_READS)
}

/// [`read_all`] with another list of checked rows (tests).
pub fn read_with(reg: &dyn Registry, verified: &[&str]) -> Vec<ReadState> {
    READS
        .iter()
        .map(|r| ReadState {
            id: r.id,
            state: read_one(reg, r.id, verified),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::reg::{MemRegistry, RegError};
    use std::sync::Mutex;

    /// User keys a read may name: below `Software\` or exactly Game Bar's `System\GameConfigStore`.
    const USER_ALLOWED: &[&str] = &[r"Software\", r"System\GameConfigStore"];
    /// Machine keys a read may name: the policy pairs, and package 3's read-only rows.
    const MACHINE_ALLOWED: &[&str] = &[
        r"SOFTWARE\Policies\Microsoft\Windows\GameDVR",
        r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers",
        r"SOFTWARE\Policies\Microsoft\Windows\StorageSense",
        r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity",
        r"SOFTWARE\Policies\Microsoft\Windows\DeviceGuard",
    ];

    fn allowed(hive: Hive, key: &str) -> bool {
        match hive {
            Hive::User => USER_ALLOWED.iter().any(|a| {
                if a.ends_with('\\') {
                    key.starts_with(a)
                } else {
                    key == *a
                }
            }),
            Hive::Machine => MACHINE_ALLOWED.contains(&key),
        }
    }

    fn clean(key: &str, name: &str) {
        assert!(key.is_ascii() && name.is_ascii(), "{key} {name}");
        assert!(!key
            .split('\\')
            .any(|s| s.is_empty() || s == "." || s == ".."));
        assert!(!key.contains('/') && !name.contains('\\') && !name.is_empty());
        assert!(!key.to_ascii_lowercase().starts_with("hk"), "{key}");
    }

    /// A registry that records every call and allows only the two single-value reads.
    #[derive(Default)]
    struct Spy {
        inner: MemRegistry,
        calls: Mutex<Vec<String>>,
    }

    impl Spy {
        fn note(&self, what: &str) {
            self.calls.lock().unwrap().push(what.to_string());
        }
        fn calls(&self) -> Vec<String> {
            self.calls.lock().unwrap().clone()
        }
    }

    impl Registry for Spy {
        fn get(&self, key: &str, name: &str) -> Result<Option<Value>, RegError> {
            self.note(&format!("get {key} {name}"));
            self.inner.get(key, name)
        }
        fn list(&self, _: &str) -> Vec<(String, Value)> {
            panic!("list")
        }
        fn machine_get(&self, key: &str, name: &str) -> Result<Option<Value>, RegError> {
            self.note(&format!("machine_get {key} {name}"));
            self.inner.machine_get(key, name)
        }
        fn machine_list(&self, _: &str) -> Vec<(String, Value)> {
            panic!("machine_list")
        }
        fn set(&self, _: &str, _: &str, _: &Value) -> Result<(), RegError> {
            panic!("set")
        }
        fn delete(&self, _: &str, _: &str) -> Result<(), RegError> {
            panic!("delete")
        }
    }

    const ALL: &[&str] = &[
        "gameMode",
        "capture",
        "windowed",
        "gpuScheduling",
        "storageSense",
        "memoryIntegrity",
    ];

    fn state(reg: &dyn Registry, id: &str) -> State {
        read_one(reg, id, ALL)
    }

    #[test]
    fn the_table_is_closed_pinned_and_names_only_allowed_keys() {
        let ids: Vec<&str> = READS.iter().map(|r| r.id).collect();
        assert_eq!(ids, ALL);
        for r in READS {
            clean(r.key, r.name);
            assert!(allowed(r.hive, r.key), "{}: {}", r.id, r.key);
            assert!(r.id.chars().all(|c| c.is_ascii_alphanumeric()), "{}", r.id);
            // A switch's own value is never a policy; a policy is always one.
            assert!(
                !r.key.to_ascii_lowercase().contains("policies"),
                "{}",
                r.key
            );
            if let Some(p) = r.policy {
                clean(p.key, p.name);
                assert!(allowed(p.hive, p.key), "{}: {}", r.id, p.key);
                assert!(
                    p.key.to_ascii_lowercase().contains(r"\policies\"),
                    "{}",
                    p.key
                );
            }
        }
        assert!(allowed(Hive::User, r"System\GameConfigStore"));
        assert!(!allowed(Hive::User, r"System\CurrentControlSet"));
        assert!(!allowed(Hive::Machine, r"SOFTWARE\Microsoft"));
        // Packages 2 and 3 switch nothing on: every row waits for its hand test.
        assert!(VERIFIED_READS.is_empty());
        assert!(!verified(RAM_SPEED) && !verified("gpuScheduling"));
        for v in VERIFIED_READS {
            // `ramSpeed` is the named exception: a SMBIOS read without a registry row.
            assert!(ids.contains(v) || *v == RAM_SPEED, "{v}");
        }
        assert!(!ids.contains(&RAM_SPEED));
        // Nothing a read names is a place the real registry may be written.
        for r in READS {
            assert!(!crate::reg::writable(r.key, r.name), "{}", r.id);
        }
    }

    #[test]
    fn an_unverified_or_unknown_row_is_not_checked_and_the_registry_is_not_touched() {
        let spy = Spy::default();
        let all = read_all(&spy);
        assert_eq!(all.len(), READS.len());
        assert!(all.iter().all(|r| r.state == State::NotChecked));
        for id in [
            "",
            "nope",
            "GameMode",
            r"Software\Microsoft\GameBar",
            "gameMode ",
        ] {
            assert_eq!(read_one(&spy, id, ALL), State::NotChecked, "{id}");
        }
        assert_eq!(read_one(&spy, "capture", &["gameMode"]), State::NotChecked);
        assert!(spy.calls().is_empty(), "{:?}", spy.calls());
    }

    #[test]
    fn a_verified_row_reads_on_off_and_only_through_the_read_methods() {
        let spy = Spy::default();
        assert_eq!(state(&spy, "gameMode"), State::Unknown, "missing");
        spy.inner
            .set(
                r"Software\Microsoft\GameBar",
                "AutoGameModeEnabled",
                &Value::Dword(1),
            )
            .unwrap();
        assert_eq!(state(&spy, "gameMode"), State::On);
        spy.inner
            .set(
                r"Software\Microsoft\GameBar",
                "AutoGameModeEnabled",
                &Value::Dword(0),
            )
            .unwrap();
        assert_eq!(state(&spy, "gameMode"), State::Off);
        let calls = spy.calls();
        assert!(calls.iter().all(|c| c.starts_with("get ")), "{calls:?}");
    }

    #[test]
    fn a_missing_value_or_an_unexpected_type_is_unknown() {
        let reg = MemRegistry::new();
        let key = r"Software\Microsoft\Windows\CurrentVersion\GameDVR";
        assert_eq!(state(&reg, "capture"), State::Unknown);
        for odd in [
            Value::Dword(7),
            Value::Sz("1".into()),
            Value::binary(&[1, 0, 0, 0]),
        ] {
            reg.set(key, "AppCaptureEnabled", &odd).unwrap();
            assert_eq!(state(&reg, "capture"), State::Unknown, "{odd:?}");
        }
        let gpu = r"Software\Microsoft\DirectX\UserGpuPreferences";
        let name = "DirectXUserGlobalSettings";
        for (text, want) in [
            ("SwapEffectUpgradeEnable=1;", State::On),
            ("VRROptimizeEnable=0;SwapEffectUpgradeEnable=1;", State::On),
            ("SwapEffectUpgradeEnable=0;", State::Off),
            ("VRROptimizeEnable=1;", State::Unknown),
            ("XSwapEffectUpgradeEnable=1;", State::Unknown),
            ("SwapEffectUpgradeEnable=2;", State::Unknown),
            (
                "SwapEffectUpgradeEnable=1;SwapEffectUpgradeEnable=0;",
                State::Off,
            ),
            ("", State::Unknown),
        ] {
            reg.set(gpu, name, &Value::Sz(text.into())).unwrap();
            assert_eq!(state(&reg, "windowed"), want, "{text}");
        }
        reg.set(gpu, name, &Value::Dword(1)).unwrap();
        assert_eq!(state(&reg, "windowed"), State::Unknown);
        // A value that cannot be read is never "off".
        reg.fail_reads
            .store(true, std::sync::atomic::Ordering::Relaxed);
        assert_eq!(state(&reg, "windowed"), State::Unknown);
    }

    #[test]
    fn managed_comes_only_from_the_rows_own_policy_pair() {
        let reg = MemRegistry::new();
        reg.set(
            r"Software\Microsoft\Windows\CurrentVersion\GameDVR",
            "AppCaptureEnabled",
            &Value::Dword(1),
        )
        .unwrap();
        // Some other policy value does not make a row managed.
        reg.seed_machine(
            r"SOFTWARE\Policies\Microsoft\Windows\GameDVR",
            "SomethingElse",
            Value::Dword(0),
        );
        reg.seed_machine(
            r"SOFTWARE\Policies\Microsoft\Windows\GameBar",
            "AllowGameDVR",
            Value::Dword(0),
        );
        assert_eq!(state(&reg, "capture"), State::On);
        reg.seed_machine(
            r"SOFTWARE\Policies\Microsoft\Windows\GameDVR",
            "AllowGameDVR",
            Value::Dword(0),
        );
        assert_eq!(state(&reg, "capture"), State::Managed);
        // A row without a listed policy never claims it.
        reg.set(
            r"Software\Microsoft\GameBar",
            "AutoGameModeEnabled",
            &Value::Dword(1),
        )
        .unwrap();
        assert_eq!(state(&reg, "gameMode"), State::On);
        assert_eq!(reg.user_len(), 2, "nothing written by the reads");
    }

    #[test]
    fn the_page_gets_ids_and_states_only() {
        let json = serde_json::to_string(&read_with(&MemRegistry::new(), ALL)).unwrap();
        assert_eq!(
            json,
            concat!(
                r#"[{"id":"gameMode","state":"unknown"},{"id":"capture","state":"unknown"},"#,
                r#"{"id":"windowed","state":"unknown"},{"id":"gpuScheduling","state":"unknown"},"#,
                r#"{"id":"storageSense","state":"unknown"},{"id":"memoryIntegrity","state":"unknown"}]"#
            )
        );
        let json = serde_json::to_string(&read_all(&MemRegistry::new())).unwrap();
        assert!(json.contains(r#""state":"notChecked""#));
        for r in READS {
            assert!(!json.contains(r.key) && !json.contains(r.name));
        }
    }

    #[test]
    fn package_three_rows_read_their_machine_or_user_value_only_through_the_read_methods() {
        let spy = Spy::default();
        let gpu = r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers";
        assert_eq!(state(&spy, "gpuScheduling"), State::Unknown, "missing");
        for (n, want) in [(2, State::On), (1, State::Off), (0, State::Unknown)] {
            spy.inner.seed_machine(gpu, "HwSchMode", Value::Dword(n));
            assert_eq!(state(&spy, "gpuScheduling"), want, "{n}");
        }
        let vbs = r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity";
        spy.inner.seed_machine(vbs, "Enabled", Value::Dword(1));
        assert_eq!(state(&spy, "memoryIntegrity"), State::On);
        spy.inner.seed_machine(vbs, "Enabled", Value::Dword(0));
        assert_eq!(state(&spy, "memoryIntegrity"), State::Off);
        spy.inner.seed_machine(
            r"SOFTWARE\Policies\Microsoft\Windows\DeviceGuard",
            "HypervisorEnforcedCodeIntegrity",
            Value::Dword(1),
        );
        assert_eq!(state(&spy, "memoryIntegrity"), State::Managed);
        let sense =
            r"Software\Microsoft\Windows\CurrentVersion\StorageSense\Parameters\StoragePolicy";
        spy.inner.set(sense, "01", &Value::Dword(1)).unwrap();
        assert_eq!(state(&spy, "storageSense"), State::On);
        spy.inner.set(sense, "01", &Value::Dword(0)).unwrap();
        assert_eq!(state(&spy, "storageSense"), State::Off);
        spy.inner.seed_machine(
            r"SOFTWARE\Policies\Microsoft\Windows\StorageSense",
            "AllowStorageSenseGlobal",
            Value::Dword(0),
        );
        assert_eq!(state(&spy, "storageSense"), State::Managed);
        let calls = spy.calls();
        assert!(
            calls
                .iter()
                .all(|c| c.starts_with("get ") || c.starts_with("machine_get ")),
            "{calls:?}"
        );
        // The machine rows are read from the machine hive, never from the user's.
        assert!(
            !calls.iter().any(|c| c.starts_with("get SYSTEM")),
            "{calls:?}"
        );
        // Still nothing is read without a hand test.
        let spy = Spy::default();
        assert!(read_all(&spy).iter().all(|r| r.state == State::NotChecked));
        assert!(spy.calls().is_empty());
    }
}
