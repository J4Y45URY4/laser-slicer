# LaserSlicer 0.4.0 release candidate

## Changes since 0.3

- Add multiple images and text objects to one job. Move, resize, rotate, or edit artwork on the bed.
- Set engraving and cut operations per item. Group artwork into surfaces with separate power, speed, and engraving patterns.
- Preview engraving in black, and choose traced or rectangular cuts. Bidirectional engraving starts each row at the nearer end.
- Play back the exported engraving, cutting, travel, and Z moves. Job time uses the emitted feed rates and the configurable switching delay.
- Reuse local presets, undo and redo edits, use mobile Setup / Work bed / Output views, and install the browser app for offline use.

## Machine timing check

Use the target machine and an ordinary short job with engraving and one closed
cut pass. Choose artwork and dimensions that fit the bed and record the exact
export and simulation duration. Keep the laser emission physically disabled for
the whole run, and verify the disabled state at the machine. Use the original
export so that the controller sees its normal sequence of movement and laser
commands.

1. Check the controller profile, bed dimensions, and job placement. Use the
   machine's normal homing procedure and confirm the preview origin and orientation.
2. With the head at the job origin and focus moves and cut Z hops disabled for
   this timing check, time the job from the first toolpath move after any homing
   through the final park move. Note any unexpected pauses or travel.
3. Compare the measured duration with the estimate shown in **Review job**. Use
   **100 × |estimate − measured time| ÷ measured time**. The Phase 4 target is
   an error of **10% or less**. Record the actual numbers and any mismatch.
4. Keep the machine qualification separate from this browser check. Follow the
   laser manufacturer's safety procedure before any later material test.

| Machine check | Result |
| --- | --- |
| Controller / firmware and job filename | Pending target machine |
| Origin, orientation, clearance, and return to park | Pending target machine |
| Measured time, estimate, and percentage error | Pending target machine |

## Publish and verify

The repository owner selects **GitHub Actions** in the repository's Pages settings
and runs **Verify and deploy GitHub Pages** from the default branch. The workflow
installs from the lockfile, runs lint and tests, builds with the Pages base path,
deploys the artifact, then checks the hosted app assets and install manifest.

Open the deployed URL, load the sample image, add text, and check that the
workspace previews and downloads a non-empty G-code job. Reload offline after
the installation status is ready. Record the published URL and the browser
result. Once the release is approved, tag the verified source commit as
**v0.4.0** and publish these notes. The candidate package version is already 0.4.0.
