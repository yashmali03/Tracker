# ARK OS Android preview

The APK uses the same Vite and React source as the Windows host. Java provides app-private SQLite, PIN access, the bundled WebView and foreground and scheduled sync over the encrypted ARK OS relay, local Wi-Fi or optional WebDAV. No hosted page or external font download is needed. See the [pairing instructions](../README.md).

## Build from Windows

Use PowerShell, JDK 25, Node 24, Android SDK Platform 35 and Windows Build Tools 35.0.0. From the repository root run the following commands.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
./mobile/build.ps1 -Platform "$env:ANDROID_HOME/platforms/android-35/android.jar" -Tools "$env:ANDROID_HOME/build-tools/35.0.0"
./mobile/verify.ps1
node tests/mobile-preview.mjs
```

The preview script uses Edge through Playwright with a simulated native bridge. The package verifier compares every Vite asset against the APK. The build script uses javac, D8, aapt2, zipalign and apksigner. It writes release/mobile.apk and generates a local test key under .tools/android on first build. Its password is protected for the current Windows user. Keep that directory private and backed up. A fresh key cannot sign an update over a differently signed installation.

The published 0.7.0 through 0.10.0 preview certificate SHA-256 is 6e0b4ebcf22a89c25ee54c312d16d1c6102f8f3a6852b5e724abae031ecf8451. The identifier is com.yashmali.arkos. Android uses INTERNET and ACCESS_NETWORK_STATE for private Wi-Fi and mobile data exchanges. RECEIVE_BOOT_COMPLETED lets the scheduled job persist across reboot. CAMERA is requested at scan time. The scanner decodes frames locally using jsQR and stops capture on success or dismissal. See the Android [job scheduling reference](https://developer.android.com/reference/android/app/job/JobInfo.Builder) and [WebView permission reference](https://developer.android.com/reference/android/webkit/PermissionRequest). Test with a disposable workspace before using important data.

## Device test checklist

- Turn Wi-Fi off on the phone before scanning. On Windows choose Pair phone with Sync anywhere selected. Scan and confirm over mobile data. Confirm the phone shows Sync anywhere without a second setup step. Shut down Windows, disable phone Wi-Fi, edit a record on mobile data and verify the pending status. Reopen and unlock Windows on another network, then check the acknowledged edit on Android. Repeat after a background job and after loss of network.
- Run tests/cloud-interop.ps1 from the project root after the Android build to verify the Java packet codec against .NET.

- Create separate PINs. Pair on a private Wi-Fi network and confirm a task transfers both ways.
- Put the phone offline, create a task, reconnect and check that it transfers exactly once.
- Change the same task title independently on each device and review the conflict on the phone.
- Close and reopen both apps. Check that pairing persists, then revoke from Windows and check that access stops.
- Scan the PC QR and confirm the address. Repeat with camera permission denied using manual entry. Close the Windows window, background the phone, check Android scheduling and verify a conflict remains available to resolve.
- Check keyboard insets, back navigation, rotation, background locking, PIN change, and network address changes on a physical phone.
