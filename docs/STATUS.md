# Status

**Milestone:** Phase 0 project setup. **Phase:** Planning. The initial docs capture the agreed direction and a provisional roadmap.

**Recent decisions:** Build on Blockbench, share pen and touch behavior across painting views, and use Sol by default with targeted Astra escalation. Details live in the [roadmap](ROADMAP.md) and [input requirements](INPUT.md).

**Known issue:** Pen hold in the Texture panel can trigger a context menu. Device behavior still needs verification in the APK.

**Open questions:** Upstream baseline and build path, Android local file integration, which stylus events arrive reliably in WebView, and the organic unwrap implementation.

**Next task:** Identify the upstream revision and web build workflow, then produce the minimal offline APK and verify the local .bbmodel round trip when implementation starts.

**Recommended model:** Sol for APK foundation and storage. Switch to Astra if investigation uncovers an unresolved architecture decision or a persistent input conflict. Return to Sol once the approach is documented.

**Last consistency audit:** Commit titled "Document roadmap, status, and tablet input". Count subsequent commits with `git rev-list --count <audited-sha>..HEAD`. Record the audited SHA here when the baseline advances.
