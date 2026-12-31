//! Optional: keeps the SWTOR password and types it in the official launcher.
//!
//! The password is encrypted by Windows for the current Windows account (DPAPI). It is never logged, never sent
//! to the interface or the OBS server, and only typed while the real launcher is in front, in a password field.

use std::{
    fs, io,
    path::{Path, PathBuf},
    time::Duration,
};
#[cfg(windows)]
use zeroize::Zeroizing;

const FILE: &str = "login.dat";
/// Longer than any SWTOR password, and short enough to notice a wrong paste.
pub const MAX_CHARS: usize = 128;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Failure {
    /// No password, or one encrypted for another Windows account.
    NoPassword = 10,
    /// The launcher runs as administrator, so this program must too.
    NeedsAdmin = 11,
    NoLauncher = 12,
    /// The page has no password field, or it could not be told apart from the others.
    NoField = 13,
    /// Another window came in front while typing.
    LostFocus = 14,
    Unsupported = 15,
}

impl Failure {
    /// Name of the text shown by the interface.
    pub fn code(self) -> &'static str {
        match self {
            Failure::NoPassword => "loginNoPassword",
            Failure::NeedsAdmin => "loginNeedsAdmin",
            Failure::NoLauncher => "loginNoLauncher",
            Failure::NoField => "loginNoField",
            Failure::LostFocus => "loginLostFocus",
            Failure::Unsupported => "failed",
        }
    }
    pub fn from_exit_code(code: u32) -> Option<Self> {
        [Self::NoPassword, Self::NeedsAdmin, Self::NoLauncher, Self::NoField, Self::LostFocus, Self::Unsupported].into_iter().find(|item| *item as u32 == code)
    }
}

pub fn has_password(dir: &Path) -> bool {
    dir.join(FILE).is_file()
}

pub fn save_password(dir: &Path, password: &str) -> io::Result<()> {
    let length = password.chars().count();
    if length == 0 || length > MAX_CHARS || password.chars().any(char::is_control) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid password"));
    }
    crate::config::write_atomic(&dir.join(FILE), &system::protect(password.as_bytes())?)
}

pub fn forget_password(dir: &Path) -> io::Result<()> {
    match fs::remove_file(dir.join(FILE)) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

#[cfg(windows)]
fn load_password(dir: &Path) -> Option<Zeroizing<String>> {
    let clear = system::unprotect(&fs::read(dir.join(FILE)).ok()?).ok()?;
    std::str::from_utf8(&clear).ok().map(|text| Zeroizing::new(text.to_owned()))
}

pub struct SignIn {
    /// Folder of the settings and of the encrypted password.
    pub data: PathBuf,
    /// The only program that may receive the password.
    pub launcher: PathBuf,
    /// The standalone launcher has a known layout, used when Windows cannot describe its page.
    pub known_layout: bool,
    /// Presses Enter after the password.
    pub submit: bool,
    pub wait: Duration,
}

impl SignIn {
    /// Waits for the launcher, then fills its password field.
    pub fn run(&self) -> Result<(), Failure> {
        if !has_password(&self.data) {
            return Err(Failure::NoPassword);
        }
        system::sign_in(self)
    }
}

/// Runs a program as administrator, waits for it, and gives its exit code. Windows asks the player first.
pub fn run_as_admin(program: &Path, arguments: &str) -> io::Result<u32> {
    system::run_as_admin(program, arguments)
}

#[cfg(not(windows))]
mod system {
    use super::{Failure, SignIn};
    use std::{io, path::Path};
    use zeroize::Zeroizing;

    pub fn protect(_: &[u8]) -> io::Result<Vec<u8>> {
        Err(io::ErrorKind::Unsupported.into())
    }
    pub fn unprotect(_: &[u8]) -> io::Result<Zeroizing<Vec<u8>>> {
        Err(io::ErrorKind::Unsupported.into())
    }
    pub fn sign_in(_: &SignIn) -> Result<(), Failure> {
        Err(Failure::Unsupported)
    }
    pub fn run_as_admin(_: &Path, _: &str) -> io::Result<u32> {
        Err(io::ErrorKind::Unsupported.into())
    }
}

#[cfg(windows)]
mod system {
    use super::{load_password, Failure, SignIn};
    use std::{
        ffi::OsStr,
        io,
        os::windows::ffi::OsStrExt,
        path::{Path, PathBuf},
        slice, thread,
        time::{Duration, Instant},
    };
    use windows::{
        core::{w, BOOL, PCWSTR, PWSTR},
        Win32::{
            Foundation::{CloseHandle, LocalFree, HANDLE, HLOCAL, HWND, LPARAM, POINT, RECT},
            Security::{
                Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB},
                GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
            },
            System::{
                Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED},
                Threading::{
                    GetCurrentProcess, GetExitCodeProcess, OpenProcess, OpenProcessToken, QueryFullProcessImageNameW, WaitForSingleObject, INFINITE,
                    PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
                },
                Variant::VARIANT,
            },
            UI::{
                Accessibility::{CUIAutomation, IUIAutomation, IUIAutomationElement, TreeScope_Descendants, UIA_EditControlTypeId, UIA_IsPasswordPropertyId},
                HiDpi::{SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2},
                Input::KeyboardAndMouse::{
                    MapVirtualKeyW, SendInput, VkKeyScanW, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE,
                    MAPVK_VK_TO_VSC, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT, MOUSE_EVENT_FLAGS, VIRTUAL_KEY, VK_END, VK_HOME, VK_MENU, VK_RETURN, VK_SHIFT,
                },
                Shell::{ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW},
                WindowsAndMessaging::{
                    EnumWindows, GetAncestor, GetCursorPos, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetCursorPos,
                    SetForegroundWindow, ShowWindow, WindowFromPoint, GA_ROOT, SW_RESTORE, SW_SHOWNORMAL,
                },
            },
        },
    };
    use zeroize::Zeroizing;

    /// Password field of the standalone launcher, as parts of the window width and height.
    const FIELD: (f64, f64) = (0.117, 0.562);
    /// Mixed into the encryption, so another program does not read the file by mistake.
    const PURPOSE: &[u8] = b"Holocom SWTOR launcher";

    fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr().cast_mut() }
    }

    /// Copies a buffer given by Windows, erases it, and frees it.
    fn take(output: CRYPT_INTEGER_BLOB) -> Zeroizing<Vec<u8>> {
        // SAFETY: Windows filled `output` with `cbData` bytes that belong to us until LocalFree.
        unsafe {
            let memory = slice::from_raw_parts_mut(output.pbData, output.cbData as usize);
            let copy = Zeroizing::new(memory.to_vec());
            zeroize::Zeroize::zeroize(memory);
            LocalFree(Some(HLOCAL(output.pbData.cast())));
            copy
        }
    }

    pub fn protect(clear: &[u8]) -> io::Result<Vec<u8>> {
        let mut output = CRYPT_INTEGER_BLOB::default();
        // SAFETY: every pointer lives until the end of the call.
        unsafe { CryptProtectData(&blob(clear), PCWSTR::null(), Some(&blob(PURPOSE)), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output) }.map_err(io::Error::other)?;
        Ok(take(output).to_vec())
    }

    pub fn unprotect(secret: &[u8]) -> io::Result<Zeroizing<Vec<u8>>> {
        let mut output = CRYPT_INTEGER_BLOB::default();
        // SAFETY: every pointer lives until the end of the call.
        unsafe { CryptUnprotectData(&blob(secret), None, Some(&blob(PURPOSE)), None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut output) }.map_err(io::Error::other)?;
        Ok(take(output))
    }

    fn wide(text: impl AsRef<OsStr>) -> Vec<u16> {
        text.as_ref().encode_wide().chain([0]).collect()
    }

    pub fn run_as_admin(program: &Path, arguments: &str) -> io::Result<u32> {
        let (file, arguments) = (wide(program), wide(arguments));
        let mut info = SHELLEXECUTEINFOW {
            cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOCLOSEPROCESS,
            lpVerb: w!("runas"),
            lpFile: PCWSTR(file.as_ptr()),
            lpParameters: PCWSTR(arguments.as_ptr()),
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        // SAFETY: the strings outlive the call, and the process handle is closed once.
        unsafe {
            ShellExecuteExW(&mut info).map_err(io::Error::other)?;
            WaitForSingleObject(info.hProcess, INFINITE);
            let mut code = 0;
            let result = GetExitCodeProcess(info.hProcess, &mut code);
            let _ = CloseHandle(info.hProcess);
            result.map_err(io::Error::other)?;
            Ok(code)
        }
    }

    fn is_elevated(process: HANDLE) -> Option<bool> {
        let mut token = HANDLE::default();
        let mut elevation = TOKEN_ELEVATION::default();
        let mut size = 0;
        // SAFETY: the buffer has the size given to Windows, and the token is closed once.
        unsafe {
            OpenProcessToken(process, TOKEN_QUERY, &mut token).ok()?;
            let read = GetTokenInformation(token, TokenElevation, Some((&raw mut elevation).cast()), size_of::<TOKEN_ELEVATION>() as u32, &mut size);
            let _ = CloseHandle(token);
            read.ok()?;
        }
        Some(elevation.TokenIsElevated != 0)
    }

    struct Launcher {
        window: HWND,
        elevated: bool,
    }

    /// The program that owns a window. Works for programs run as administrator too.
    fn owner(window: HWND) -> Option<(PathBuf, bool)> {
        let mut id = 0;
        let mut path = [0_u16; 1024];
        let mut length = path.len() as u32;
        // SAFETY: the buffer has the length given to Windows, and the process handle is closed once.
        unsafe {
            GetWindowThreadProcessId(window, Some(&mut id));
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id).ok()?;
            let named = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(path.as_mut_ptr()), &mut length);
            // Windows hides this from a normal program when the launcher is elevated.
            let elevated = is_elevated(process).unwrap_or(true);
            let _ = CloseHandle(process);
            named.ok()?;
            Some((PathBuf::from(String::from_utf16_lossy(&path[..length as usize])), elevated))
        }
    }

    fn same_file(left: &Path, right: &Path) -> bool {
        match (left.canonicalize(), right.canonicalize()) {
            (Ok(left), Ok(right)) => left == right,
            _ => false,
        }
    }

    fn area(window: HWND) -> RECT {
        let mut rect = RECT::default();
        // SAFETY: `rect` is valid for the call.
        let _ = unsafe { GetWindowRect(window, &mut rect) };
        rect
    }

    unsafe extern "system" fn collect(window: HWND, list: LPARAM) -> BOOL {
        // SAFETY: `list` is the vector given to EnumWindows, which only uses it during the call.
        unsafe { (*(list.0 as *mut Vec<HWND>)).push(window) };
        true.into()
    }

    fn find(launcher: &Path) -> Option<Launcher> {
        let mut windows: Vec<HWND> = Vec::new();
        // SAFETY: the vector outlives the call.
        let _ = unsafe { EnumWindows(Some(collect), LPARAM(&raw mut windows as isize)) };
        windows.into_iter().find_map(|window| {
            let rect = area(window);
            // Leaves out splash screens and hidden helpers. A minimized launcher is still found.
            // SAFETY: these calls accept any window handle.
            let usable = unsafe { IsWindowVisible(window).as_bool() && (IsIconic(window).as_bool() || (rect.right - rect.left > 400 && rect.bottom - rect.top > 300)) };
            let (path, elevated) = usable.then(|| owner(window)).flatten()?;
            same_file(&path, launcher).then_some(Launcher { window, elevated })
        })
    }

    fn key(code: VIRTUAL_KEY, scan: u16, flags: KEYBD_EVENT_FLAGS) -> INPUT {
        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: code, wScan: scan, dwFlags: flags, ..Default::default() } } }
    }
    fn press(code: VIRTUAL_KEY, up: bool) -> INPUT {
        // SAFETY: a plain table lookup.
        let scan = unsafe { MapVirtualKeyW(u32::from(code.0), MAPVK_VK_TO_VSC) } as u16;
        // Without this flag, Home and End are the keys of the number pad and Shift changes their meaning.
        let kind = if code == VK_HOME || code == VK_END { KEYEVENTF_EXTENDEDKEY } else { KEYBD_EVENT_FLAGS(0) };
        key(code, scan, if up { kind | KEYEVENTF_KEYUP } else { kind })
    }
    fn mouse(flags: MOUSE_EVENT_FLAGS) -> INPUT {
        INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dwFlags: flags, ..Default::default() } } }
    }
    fn send(inputs: &[INPUT]) -> bool {
        // SAFETY: the slice and the size of its items are correct.
        unsafe { SendInput(inputs, size_of::<INPUT>() as i32) as usize == inputs.len() }
    }

    fn in_front(window: HWND) -> bool {
        // SAFETY: no argument.
        unsafe { GetForegroundWindow() == window }
    }

    fn bring_to_front(window: HWND) -> bool {
        for attempt in 0..12 {
            if in_front(window) {
                return true;
            }
            // SAFETY: these calls accept any window handle.
            unsafe {
                if IsIconic(window).as_bool() {
                    let _ = ShowWindow(window, SW_RESTORE);
                }
                if attempt > 1 {
                    // Windows only lets the program that got the last key change the front window.
                    send(&[press(VK_MENU, false), press(VK_MENU, true)]);
                }
                let _ = SetForegroundWindow(window);
            }
            thread::sleep(Duration::from_millis(250));
        }
        in_front(window)
    }

    /// Clicks a point of the window, only if nothing covers it, then puts the pointer back.
    fn click(window: HWND, point: POINT) -> bool {
        let mut before = POINT::default();
        // SAFETY: `before` is valid for the call, the others accept any value.
        unsafe {
            if GetAncestor(WindowFromPoint(point), GA_ROOT) != window {
                return false;
            }
            let _ = GetCursorPos(&mut before);
            if SetCursorPos(point.x, point.y).is_err() {
                return false;
            }
            thread::sleep(Duration::from_millis(60));
            let clicked = send(&[mouse(MOUSEEVENTF_LEFTDOWN), mouse(MOUSEEVENTF_LEFTUP)]);
            thread::sleep(Duration::from_millis(200));
            let _ = SetCursorPos(before.x, before.y);
            clicked
        }
    }

    /// Password field described by the page itself.
    fn field(automation: &IUIAutomation, window: HWND) -> Option<IUIAutomationElement> {
        // SAFETY: COM calls on live objects.
        unsafe {
            let page = automation.ElementFromHandle(window).ok()?;
            let password = automation.CreatePropertyCondition(UIA_IsPasswordPropertyId, &VARIANT::from(true)).ok()?;
            let all = page.FindAll(TreeScope_Descendants, &password).ok()?;
            let visible = |item: &IUIAutomationElement| {
                let rect = item.CurrentBoundingRectangle().unwrap_or_default();
                rect.right > rect.left && rect.bottom > rect.top && !item.CurrentIsOffscreen().is_ok_and(|off| off.as_bool())
            };
            // A form that asks for a new password has several: this is not the login page.
            let found: Vec<_> = (0..all.Length().ok()?).filter_map(|index| all.GetElement(index).ok()).filter(visible).collect();
            <[_; 1]>::try_from(found).ok().map(|[field]| field)
        }
    }

    /// False when Windows knows that the cursor is in a field that shows what is typed.
    fn hides_text(automation: &IUIAutomation, certain: bool) -> bool {
        // SAFETY: COM calls on live objects.
        unsafe {
            let Ok(focused) = automation.GetFocusedElement() else { return !certain };
            if focused.CurrentIsPassword().is_ok_and(|yes| yes.as_bool()) {
                return true;
            }
            !certain && focused.CurrentControlType().is_ok_and(|kind| kind != UIA_EditControlTypeId)
        }
    }

    fn type_text(window: HWND, text: &str) -> Result<(), Failure> {
        for unit in text.encode_utf16() {
            // Checked before every key: a pop-up must never receive the rest of the password.
            if !in_front(window) {
                return Err(Failure::LostFocus);
            }
            // SAFETY: a plain table lookup.
            let mapped = unsafe { VkKeyScanW(unit) };
            let (code, modifiers) = (VIRTUAL_KEY((mapped & 0xff) as u16), mapped >> 8);
            let sent = if mapped == -1 || modifiers & !1 != 0 {
                let unicode = |up: KEYBD_EVENT_FLAGS| key(VIRTUAL_KEY(0), unit, KEYEVENTF_UNICODE | up);
                send(&[unicode(KEYBD_EVENT_FLAGS(0)), unicode(KEYEVENTF_KEYUP)])
            } else if modifiers & 1 != 0 {
                send(&[press(VK_SHIFT, false), press(code, false), press(code, true), press(VK_SHIFT, true)])
            } else {
                send(&[press(code, false), press(code, true)])
            };
            if !sent {
                return Err(Failure::LostFocus);
            }
            thread::sleep(Duration::from_millis(12));
        }
        Ok(())
    }

    pub fn sign_in(job: &SignIn) -> Result<(), Failure> {
        // SAFETY: only affects this thread.
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        }
        let deadline = Instant::now() + job.wait;
        let launcher = loop {
            if let Some(launcher) = find(&job.launcher) {
                break launcher;
            }
            if Instant::now() > deadline {
                return Err(Failure::NoLauncher);
            }
            thread::sleep(Duration::from_millis(400));
        };
        // SAFETY: the handle of the current process is always valid.
        if launcher.elevated && !is_elevated(unsafe { GetCurrentProcess() }).unwrap_or(false) {
            return Err(Failure::NeedsAdmin);
        }
        // SAFETY: creates a COM object in this thread.
        let automation: IUIAutomation = unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.map_err(|_| Failure::NoField)?;

        // The page appears a few seconds after the window.
        let window = launcher.window;
        let ready = Instant::now() + Duration::from_secs(15);
        let described = loop {
            if let Some(field) = field(&automation, window) {
                break Some(field);
            }
            if Instant::now() > ready {
                break None;
            }
            thread::sleep(Duration::from_millis(500));
        };
        if described.is_none() && !job.known_layout {
            return Err(Failure::NoField);
        }
        if !bring_to_front(window) {
            return Err(Failure::LostFocus);
        }
        let rect = match &described {
            // SAFETY: a COM call on a live object.
            Some(field) => unsafe { field.CurrentBoundingRectangle() }.map_err(|_| Failure::NoField)?,
            None => {
                let area = area(window);
                let x = area.left + (f64::from(area.right - area.left) * FIELD.0) as i32;
                let y = area.top + (f64::from(area.bottom - area.top) * FIELD.1) as i32;
                RECT { left: x, top: y, right: x, bottom: y }
            }
        };
        if !click(window, POINT { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 }) {
            return Err(Failure::NoField);
        }
        if let Some(field) = &described {
            // SAFETY: a COM call on a live object.
            let _ = unsafe { field.SetFocus() };
        }
        thread::sleep(Duration::from_millis(250));
        if !in_front(window) {
            return Err(Failure::LostFocus);
        }
        if !hides_text(&automation, described.is_some()) {
            return Err(Failure::NoField);
        }
        let password = load_password(&job.data).ok_or(Failure::NoPassword)?;
        // Replaces what may already be in the field.
        send(&[
            press(VK_HOME, false),
            press(VK_HOME, true),
            press(VK_SHIFT, false),
            press(VK_END, false),
            press(VK_END, true),
            press(VK_SHIFT, true),
        ]);
        type_text(window, &password)?;
        if job.submit && in_front(window) {
            send(&[press(VK_RETURN, false), press(VK_RETURN, true)]);
        }
        Ok(())
    }
}
