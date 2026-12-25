# Blockbench Tablet

Adapt the Blockbench web editor into an offline Android APK for making low-poly game assets on the Galaxy Tab S10 Lite with the S Pen. Reuse the existing modeling, painting, and animation workflows and improve tablet input and UV unwrapping for organic meshes.

- [Status and next task](STATUS.md)
- [Android build and tablet check](ANDROID.md)
- [Roadmap and model switching](ROADMAP.md)
- [Bake Sprite Sheet guide and testing](SPRITE-SHEETS.md)
- [Plugin evaluation](PLUGINS.md)
- [Input and painting requirements](INPUT.md)
- [Mesh UV tools](UV.md)
- [Tablet layout and shortcut bar](TABLET-LAYOUT.md)

Start each session with the status page and read the relevant sections and diffs. Use this folder as the source of truth. Follow Read → Discuss → Decide → Document → Verify. Label decisions confirmed, provisional, open, or deferred. Record each decision and its reason once and link to it elsewhere. Bring major design and scope choices back to Tanner.

Update related code and docs together. Review affected docs, dependencies, and links before each commit, then push and verify the result. Run a full consistency audit at major milestones and after 20 commits, whichever comes first. Count from the baseline recorded in STATUS.md using Git history.
