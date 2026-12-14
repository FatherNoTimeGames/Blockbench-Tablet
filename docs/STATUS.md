# Status

**Milestone:** Phase 1 offline APK. **Phase:** Prototype and tablet verification.
**Verified locally:** APK build and signature verification passed. The Blockbench editor opened with external requests blocked and saved and reopened a cube in headless Chromium with a simulated Android save bridge.
**Tablet feedback:** Opening and saving worked on the first APK in normal use. Airplane mode has yet to be tested. Tanner requested recent projects on the start page for easier reopening.

**Recent decisions:** Build on Blockbench, share pen and touch behavior across painting views, and use Sol by default with targeted Astra escalation. Details live in the [roadmap](ROADMAP.md) and [input requirements](INPUT.md).

**Known issue:** Pen hold in the Texture panel can trigger a context menu. Device behavior still needs verification in the APK.

**Open questions:** Offline round trip on the Galaxy Tab S10 Lite, which stylus events arrive reliably in WebView, and the organic unwrap implementation.

**Next task:** Run the [airplane-mode and recent-project checks](ANDROID.md#recent-projects) on the updated APK. Once the offline .bbmodel round trip passes, move to the shared touch/S Pen work.

**Recommended model:** Sol for APK foundation and storage. Switch to Astra if investigation uncovers an unresolved architecture decision or a persistent input conflict. Return to Sol once the approach is documented.

**Last consistency audit:** Commit titled "Document roadmap, status, and tablet input". Count subsequent commits with `git rev-list --count <audited-sha>..HEAD`. Record the audited SHA here when the baseline advances.
