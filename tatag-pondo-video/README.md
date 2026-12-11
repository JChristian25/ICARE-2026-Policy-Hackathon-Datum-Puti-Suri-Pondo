# TATAG-PONDO product demo

This fframes 1.4.2 project renders the 3:16 hackathon pitch at 1920 × 1080 and 30 fps. The cold open starts at a flooded doorway with the question “Was the city ready?” An illustrated family packs and evacuates as the water rises. The video then follows Cebu City through the local disaster fund filings, priority ranking, hearing-capacity scenario and generated hearing packet. The pitch returns to the shelter at daybreak. The family and flood are fictional, and the app segments use the original browser recordings.

## Render on Linux

Install Rust, a Vulkan driver, pkg-config, FFmpeg development libraries with x264, clang and ninja. Run the command from the project folder so fframes can resolve the WebM recordings in `footage/`. The included recordings and sound assets are sufficient for rendering.

```sh
cd tatag-pondo-video
cargo run --release --locked -- render -o tatag-pondo-demo.mp4
```

On the production EndeavourOS host, the build uses the system linker and Clang 23 resources. Use the installed Clang resource directory on another host if bindgen needs it.

```sh
export RUSTFLAGS="${RUSTFLAGS:+$RUSTFLAGS }-C linker-features=-lld"
export BINDGEN_EXTRA_CLANG_ARGS="${BINDGEN_EXTRA_CLANG_ARGS:+$BINDGEN_EXTRA_CLANG_ARGS }-resource-dir=/usr/lib/clang/23"
```

## Edit

- `src/lib.rs` controls the timeline, capture playback, eased camera moves, masks, monochrome grading, typography, the animated baseline and scenario graphics, and audio cue placement. `footage-coordinates.json` records timing and screen coordinates from the browser session.
- `src/illustration.rs` draws the fictional city, packing and evacuation scenes, records on the review desk, the hearing room and the shelter at daybreak. `src/illustration/threshold.rs` draws and animates the opening doorway close-up.
- `footage/` contains ten original 1440 × 900, 30 fps WebM recordings. `scripts/record.cjs` records the interactions through Playwright and records the cue times.
- `media/` contains the English (Philippines) Rosa Neural narration, original ambient score, synthesized floodwater, rain, thunder, and interaction effects, Inter fonts and the project’s mark. `scripts/synthesize-sound.py` regenerates the original score and effects. The two product mentions use the spoken input “Tátag Póndo.”
- `media/narration.vtt` drives the visible captions. Keep `tatag-pondo-demo.srt` in sync if changing cue boundaries or text.
- `CAPTURE-LOG.md` records the routes, states and policy references.

## Recapture

The capture script uses Playwright from the sibling `frontend` directory in the TATAG-PONDO repository. It opens a fresh Chromium session with the app's native motion enabled and writes the WebM recordings and coordinate log. This step replaces the footage and cue measurements. Review the edit timing and camera coordinates if the app changes.

```sh
TATAG_CAPTURE_URL=https://tatag-pondo-2026-demo.azurewebsites.net \
  node tatag-pondo-video/scripts/record.cjs
```

## Inspect

```sh
cargo run --release --locked -- timeline
cargo run --release --locked -- inspect --pops
cargo run --release --locked -- strip 0s,0.7s,2s,3.6s,7s,12s,17s,21s,34s,43s,55s,61s,72s,82s,97s,104s,120s,128s,141s,155s,166s,172s,182s,191s --columns 4
cargo run --release --locked -- audio analyze
cargo run --release --locked -- preview 2:10
ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,duration tatag-pondo-demo.mp4
```

## National budget showcase

The 3:30 noir showcase preserves the original flood opening, follows the local disaster fund pilot into the FY2024 Metro Manila Subway case, and returns to the family at the evacuation center. It uses real app recordings, English (Philippines) narration and open captions. The source inserts show the [FY2024 National Expenditure Program, DOTr](https://www.dbm.gov.ph/wp-content/uploads/NEP2024/DOTr/DOTr.pdf#page=16) and [FY2024 General Appropriations Act, Chapter XLIII](https://www.dbm.gov.ph/wp-content/uploads/GAA/GAA2024/VolumeI/UA.pdf#page=2).

Run from this directory with the Linux build settings above.

```bash
cargo run --release --locked --bin tatag-pondo-showcase -- render -o tatag-pondo-noir.mp4
```

The scene edit is in `src/showcase.rs`. The spoken script is in `showcase/narration.txt` and the timed captions, voice tracks and reference images are in `showcase/media/`. Run `node scripts/record-showcase.cjs` to repeat the browser recordings with the sibling frontend dependencies installed. Set `TATAG_CAPTURE_URL` to use a local instance.
