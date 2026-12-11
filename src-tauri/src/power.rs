//! System sleep and hibernation monitoring.
//!
//! The OS gives very little time before it suspends, and the network is often
//! already down. So we only record when the system went to sleep. After the
//! system wakes, the tray window receives `SYSTEM_RESUMED_EVENT` and stops the
//! timers at that moment.

use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Emitted to the frontend after the system wakes from sleep or hibernation.
pub const SYSTEM_RESUMED_EVENT: &str = "kimai://system-resumed";

const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(15);
/// A gap between heartbeats longer than this counts as a suspended system.
const HEARTBEAT_GAP_MS: i64 = 60_000;
/// Shorter suspends are ignored.
const MIN_SLEEP_MS: i64 = 60_000;
/// One suspend can produce several resume notifications (Windows sends one
/// per window and two resume kinds). Handle only the first of them.
const RESUME_DEBOUNCE_MS: i64 = 30_000;
/// The heartbeat thread can notice the gap shortly before the OS reports the
/// wake. Trust that gap only within this window.
const GAP_TRUST_MS: i64 = 120_000;

static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
/// Time of the last "will sleep" notification; 0 when there is none.
static SLEPT_AT: AtomicI64 = AtomicI64::new(0);
static HEARTBEAT: AtomicI64 = AtomicI64::new(0);
static GAP_START: AtomicI64 = AtomicI64::new(0);
static GAP_DETECTED_AT: AtomicI64 = AtomicI64::new(0);
static LAST_RESUME: AtomicI64 = AtomicI64::new(0);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemResumed {
    /// Unix time in milliseconds when the system went to sleep.
    slept_at: i64,
    /// Unix time in milliseconds when the system woke.
    woke_at: i64,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

pub fn register(app: &AppHandle) -> Result<(), String> {
    if APP_HANDLE.set(app.clone()).is_err() {
        return Ok(());
    }
    HEARTBEAT.store(now_ms(), Ordering::Relaxed);
    std::thread::Builder::new()
        .name("kimai-power-heartbeat".into())
        .spawn(|| loop {
            std::thread::sleep(HEARTBEAT_INTERVAL);
            heartbeat(now_ms());
        })
        .map_err(|error| error.to_string())?;
    platform::register()
}

fn heartbeat(now: i64) {
    let last = HEARTBEAT.swap(now, Ordering::Relaxed);
    if last > 0 && now - last > HEARTBEAT_GAP_MS {
        GAP_START.store(last, Ordering::Relaxed);
        GAP_DETECTED_AT.store(now, Ordering::Relaxed);
    }
}

fn on_will_sleep() {
    // Keep the first notice when the OS sends several for one suspend.
    let _ = SLEPT_AT.compare_exchange(0, now_ms(), Ordering::Relaxed, Ordering::Relaxed);
}

fn on_did_wake() {
    let woke_at = now_ms();
    let last_resume = LAST_RESUME.load(Ordering::Relaxed);
    if last_resume > 0 && woke_at - last_resume < RESUME_DEBOUNCE_MS {
        return;
    }
    LAST_RESUME.store(woke_at, Ordering::Relaxed);

    let slept_at = resolve_sleep_start(
        woke_at,
        SLEPT_AT.swap(0, Ordering::Relaxed),
        HEARTBEAT.swap(woke_at, Ordering::Relaxed),
        GAP_START.swap(0, Ordering::Relaxed),
        GAP_DETECTED_AT.swap(0, Ordering::Relaxed),
    );
    let Some(slept_at) = slept_at else {
        return;
    };
    log::info!(
        "System resumed after {} s of sleep",
        (woke_at - slept_at) / 1000
    );
    if let Some(app) = APP_HANDLE.get() {
        if let Err(error) = app.emit(SYSTEM_RESUMED_EVENT, SystemResumed { slept_at, woke_at }) {
            log::error!("Failed to emit system resumed event: {error}");
        }
    }
}

/// Chooses when the system went to sleep. The OS notice wins. When the OS
/// sent no notice, the last heartbeat before the gap is used.
fn resolve_sleep_start(
    woke_at: i64,
    slept_notice: i64,
    heartbeat: i64,
    gap_start: i64,
    gap_detected_at: i64,
) -> Option<i64> {
    let slept_at = if slept_notice > 0 && slept_notice <= woke_at {
        slept_notice
    } else if gap_start > 0 && woke_at - gap_detected_at <= GAP_TRUST_MS {
        gap_start
    } else if heartbeat > 0 {
        heartbeat
    } else {
        return None;
    };
    (woke_at - slept_at >= MIN_SLEEP_MS).then_some(slept_at)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WOKE: i64 = 10_000_000;

    #[test]
    fn prefers_the_os_sleep_notice() {
        assert_eq!(
            resolve_sleep_start(
                WOKE,
                WOKE - 3_600_000,
                WOKE - 5_000,
                WOKE - 7_200_000,
                WOKE - 1_000
            ),
            Some(WOKE - 3_600_000)
        );
    }

    #[test]
    fn falls_back_to_a_recent_heartbeat_gap() {
        assert_eq!(
            resolve_sleep_start(WOKE, 0, WOKE - 1_000, WOKE - 3_600_000, WOKE - 1_000),
            Some(WOKE - 3_600_000)
        );
        // An old gap (for example a clock change) is not used.
        assert_eq!(
            resolve_sleep_start(WOKE, 0, WOKE - 1_000, WOKE - 3_600_000, WOKE - 600_000),
            None
        );
    }

    #[test]
    fn falls_back_to_the_last_heartbeat() {
        assert_eq!(
            resolve_sleep_start(WOKE, 0, WOKE - 900_000, 0, 0),
            Some(WOKE - 900_000)
        );
    }

    #[test]
    fn ignores_short_or_unknown_sleeps() {
        assert_eq!(resolve_sleep_start(WOKE, WOKE - 30_000, 0, 0, 0), None);
        assert_eq!(resolve_sleep_start(WOKE, 0, 0, 0, 0), None);
        // A notice from the future (clock moved back) is not trusted.
        assert_eq!(
            resolve_sleep_start(WOKE, WOKE + 1, WOKE - 120_000, 0, 0),
            Some(WOKE - 120_000)
        );
    }

    #[test]
    fn heartbeat_records_gaps() {
        HEARTBEAT.store(1_000, Ordering::Relaxed);
        heartbeat(16_000);
        assert_eq!(GAP_START.load(Ordering::Relaxed), 0);
        heartbeat(500_000);
        assert_eq!(GAP_START.load(Ordering::Relaxed), 16_000);
        assert_eq!(GAP_DETECTED_AT.load(Ordering::Relaxed), 500_000);
        GAP_START.store(0, Ordering::Relaxed);
        GAP_DETECTED_AT.store(0, Ordering::Relaxed);
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use objc::declare::ClassDecl;
    use objc::runtime::{Object, Sel};
    use objc::{class, msg_send, sel, sel_impl};

    extern "C" fn will_sleep(_observer: &Object, _selector: Sel, _notification: *mut Object) {
        super::on_will_sleep();
    }

    extern "C" fn did_wake(_observer: &Object, _selector: Sel, _notification: *mut Object) {
        super::on_did_wake();
    }

    pub(super) fn register() -> Result<(), String> {
        let mut declaration = ClassDecl::new("KimaiTrayPowerObserver", class!(NSObject))
            .ok_or("Failed to create the macOS power observer")?;
        unsafe {
            declaration.add_method(
                sel!(workspaceWillSleep:),
                will_sleep as extern "C" fn(&Object, Sel, *mut Object),
            );
            declaration.add_method(
                sel!(workspaceDidWake:),
                did_wake as extern "C" fn(&Object, Sel, *mut Object),
            );
            let observer_class = declaration.register();
            let workspace: *mut Object = msg_send![class!(NSWorkspace), sharedWorkspace];
            let center: *mut Object = msg_send![workspace, notificationCenter];
            if center.is_null() {
                return Err("Failed to access macOS workspace notifications".into());
            }
            let observer: *mut Object = msg_send![observer_class, new];
            if observer.is_null() {
                return Err("Failed to allocate the macOS power observer".into());
            }
            for (name, selector) in [
                (
                    c"NSWorkspaceWillSleepNotification",
                    sel!(workspaceWillSleep:),
                ),
                (c"NSWorkspaceDidWakeNotification", sel!(workspaceDidWake:)),
            ] {
                let notification: *mut Object =
                    msg_send![class!(NSString), stringWithUTF8String: name.as_ptr()];
                if notification.is_null() {
                    return Err("Failed to create a macOS notification name".into());
                }
                // The observer stays alive for the lifetime of the application.
                let _: () = msg_send![
                    center,
                    addObserver: observer
                    selector: selector
                    name: notification
                    object: workspace
                ];
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use std::ptr::null_mut;

    use windows_sys::Win32::{
        Foundation::{LPARAM, LRESULT, WPARAM},
        System::Threading::GetCurrentThreadId,
        UI::WindowsAndMessaging::{
            CallNextHookEx, SetWindowsHookExW, CWPSTRUCT, HC_ACTION, PBT_APMRESUMEAUTOMATIC,
            PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, WH_CALLWNDPROC, WM_POWERBROADCAST,
        },
    };

    unsafe extern "system" fn on_window_message(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code == HC_ACTION as i32 {
            let message = unsafe { &*(lparam as *const CWPSTRUCT) };
            if message.message == WM_POWERBROADCAST {
                match message.wParam as u32 {
                    PBT_APMSUSPEND => super::on_will_sleep(),
                    PBT_APMRESUMEAUTOMATIC | PBT_APMRESUMESUSPEND => super::on_did_wake(),
                    _ => {}
                }
            }
        }
        unsafe { CallNextHookEx(null_mut(), code, wparam, lparam) }
    }

    pub(super) fn register() -> Result<(), String> {
        // Windows sends WM_POWERBROADCAST to every top-level window. Observe
        // the messages sent to the windows of the GUI thread.
        let hook = unsafe {
            SetWindowsHookExW(
                WH_CALLWNDPROC,
                Some(on_window_message),
                null_mut(),
                GetCurrentThreadId(),
            )
        };
        if hook.is_null() {
            return Err(std::io::Error::last_os_error().to_string());
        }
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod platform {
    use std::sync::OnceLock;

    use gtk::gio::{self, BusType, DBusSignalFlags, SignalSubscription};

    // Keep the subscription and its bus connection alive for the app lifetime.
    static SUBSCRIPTION: OnceLock<SignalSubscription> = OnceLock::new();

    pub(super) fn register() -> Result<(), String> {
        glib::MainContext::default().spawn_local(async {
            let Ok(bus) = gio::bus_get_future(BusType::System).await else {
                log::debug!("System bus unavailable for sleep monitoring");
                return;
            };
            let subscription = bus.subscribe_to_signal(
                Some("org.freedesktop.login1"),
                Some("org.freedesktop.login1.Manager"),
                Some("PrepareForSleep"),
                Some("/org/freedesktop/login1"),
                None,
                DBusSignalFlags::NONE,
                |signal| match signal.parameters.get::<(bool,)>() {
                    Some((true,)) => super::on_will_sleep(),
                    Some((false,)) => super::on_did_wake(),
                    None => {}
                },
            );
            let _ = SUBSCRIPTION.set(subscription);
        });
        Ok(())
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
mod platform {
    pub(super) fn register() -> Result<(), String> {
        Ok(())
    }
}
