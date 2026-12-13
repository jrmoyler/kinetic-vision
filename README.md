# Kinetic Vision 2.1

See the [independent accuracy report](benchmarks/README.md), [commercial licensing review](benchmarks/LICENSES.md), [local inference builds](benchmarks/models.md) and [Director coaching guide](DIRECTOR.md).

Basketball film review in the browser, built for Kinetic Edge. The demo pairs a Three.js sideline reconstruction with 501 frames of licensed SkillCorner tracking from Barcelona vs Gran Canaria on May 3, 2026. Both views use the same clock. The sideline video is synthetic and includes extrapolated positions. Private recordings are not bundled.

## Run

Use Node 20 or newer and Python 3. From a clean checkout run:

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:8080. Vercel builds the same static dist folder. Use WebGL 2 for the skinned renderer or the canvas fallback. Inference uses ONNX Runtime Web, OpenCV.js and local video decoding. The app has no film upload endpoint. Browser memory and CPU constrain clip length. Start with two seconds on desktop Chrome or Edge.

## Film room

- Open film accepts local video. Export before changing clips. Select Studio, set the source frame rate for stepping, then pause at a clear frame.
- Calibrate by alternating four fixed floor landmarks on the camera and court map. Pick widely separated points with no three collinear. Use ground points rather than the rim. The template assumes 94 × 50 feet. Repeat during pans and after cuts. Rewind to the first reference before scanning.
- Leave Follow camera on for moving film. Pyramidal Lucas–Kanade and RANSAC use background points to propagate calibration. Failed pairs retry at shorter intervals. Consistent forward and reverse estimates are blended between anchors. A broken chain leaves a gap. Check Court overlay. Parallax, cutaways and zoom can cause drift. Without references the browser produces film tags only.
- Auto track replaces current tracks from the playhead for the chosen duration. Stop keeps the analyzed portion. Undo restores the preceding state. The player pass combines person and pose detection with camera-aware assignment, velocity and jersey appearance. H/A labels are track slots. They do not identify a person or read jersey numbers. Players can swap, and spectators or officials can be tagged. Use Swap IDs from frame or Exclude track to correct mistakes. Select a player to edit their jersey or fit height and build.
- Ball detection combines sports-ball candidates, circular color contrast, nearby players and two-axis motion prediction compensated for camera movement. The optional 15 Hz pass checks three-frame motion and fits curved paths to small airborne objects in the upper frame. Flight buttons jump to candidates. Airborne observations stay on film because a floor transform cannot measure depth or elevation. A candidate is not a made shot. Contrast scores are not calibrated probabilities. Blurred, obscured and off-camera balls may be lost.
- For rising shots and quick transfers enable Flight pass and Prioritize jump shots and fast passes. This optional pass can replace conflicting film detections and removes their stale floor positions. Review the [measured tradeoffs](benchmarks/reserved.md). For manual repair choose Correct ball in Studio and tap the film at both ends of a segment up to 0.45 seconds long. The project stores manual marks and interpolates only for display. Undo restores each edit.
- In Studio choose a player and select Next uncertain player tag to step through internal gaps, weak detections and recovered boxes. Tap visible feet to save a manual film tag. A film edit leaves joint and court estimates unchanged. The final Tracks CSV column, film_source, identifies manual, detector, partial, color + context and flight rows. Older unclassified rows show unspecified. Court-only rows have no film source.
- Skycam uses a shared textured athlete with a 13-bone rig. Detected joints are interpolated across short intervals and projected into estimated elbow, shoulder, hip and knee angles. Missing pose information uses procedural motion. These are illustrative avatars, not exact likenesses or measured 3D body positions. The public demo uses positional tracking with generated gait. Stats exclude automatic jumps over 35 ft/s and intervals above 0.45 seconds. Review the track before interpreting speeds.
- Use Film tag, map placement, Arrow and Coaching note to edit. Export saves JSON without the original video. Reopen matching footage and load JSON to resume. Tracks CSV contains team (0 home, 1 away, 2 ball), ID, coordinates in feet, 16:9 stage percentages and optional detection scores. Keep private data out of Git.

## Body review

Open local film, select Studio, leave Pose pass enabled and run Auto track. Choose 5 Hz for an initial scan or 10 Hz for twice as many inference steps. Engine JSON uses its own timestamps. The built-in replay has no measured joints.

Pick a player under the court map. Body tracking shows the nearest observation within 105 milliseconds. Selected joints use green for anatomical left and orange for right, with the nose also orange. All players adds white markers for other tracks. Off hides markers. The readout reports the observation time, usable joints and projected elbow and knee angles. A dash means insufficient evidence. Foreshortening affects these 2D angles. Skycam estimates spine lean from shoulders and hips and requires both endpoints to support interpolated joint confidence.

Body CSV includes raw landmarks in 960 × 540 stage pixels, time in seconds, one-based roster slot, model score and the four angles repeated for each joint. Usable requires a score of at least 0.5 and an in-frame point. Angles also require both adjacent segments to span at least four pixels. Review ID swaps before exporting.

Tracking now compares relative body poses when at least six limb joints are visible in close observations. Wrist proximity boosts surviving ball candidates without establishing possession. Camera motion uses forward and backward OpenCV flow and rejects narrow inlier distributions with [ml-matrix](https://github.com/mljs/matrix) singular value decomposition. More conservative rejection can leave gaps on low-texture courts. Runtime licenses for the matrix bundle are in Motion-LICENSE.txt after building.

## Validation and rebuilding

Install Python Playwright and its Chromium browser or set CHROMIUM_PATH. After building, run:

```sh
python verify.py checks.py
python verify.py inference.py
```

Checks include assignment, a synthetic crossing with a missed observation, known pan, anchor blending, arc detection vs straight motion, WebGL, all player reports and a 390 CSS pixel viewport. Inference uses the generated sideline video and synthetic calibration for a two-second smoke test and compares ball centers with the renderer projections. It is not an accuracy benchmark for broadcast film. The rendering script requires FFmpeg. Run python verify.py capture.py and npm run build to regenerate sideline.mp4 and projection.json from game.json. render.py produces the tactical feed separately. The checked-in media and assets are ready to serve.

Browser inference is self-contained. An optional higher-resolution extractor runs separately with Python 3.12 and a local model directory. Install CPU PyTorch, torchvision, ultralytics, OpenCV, numpy and onnxruntime. Tested with Ultralytics 8.4.235. Use `python engine/extract.py film.mp4 weights output.json`, open the same film, set any anchors and choose Analyze engine JSON in Studio. This action analyzes the whole extraction. Use only trusted weights. The script checks expected SHA-256 hashes before loading.

- pose.pt is the official Ultralytics yolov8n-pose.pt from https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n-pose.pt . Export with YOLO('pose.pt').export(format='onnx',opset=17,simplify=False). The build joins the two checked-in parts of each ONNX model.
- ball_detector_2.pt and optional court_keypoints_detector_2.pt are Git LFS objects under models in https://github.com/Basketball-App/basketball_analysis at bd79efd75609f3fc1e768e28d4e692358e6e541c. The repository contains a license placeholder. Those weights are excluded. Check permissions before using them. The browser path works without them.


## Dependencies and credits

OpenCV.js is vendored from @techstark/opencv-js 4.10.0-release.1, Apache 2.0. Three.js 0.175.0 is MIT. The athlete source is Mint's CC0 Basketball Player Character at https://mint.gg/free-3d-models/basketball-player-character . To rebuild body.bin and kit.jpg use python engine/kit.py athlete.glb with trimesh, numpy and Pillow. The original ball-holding half is replaced by mirroring the free hand.
- SkillCorner https://github.com/SkillCorner/opendata-basketball commit 4bbed2e35e8fdd2cf083e8c8b280b3e5381a2c66, MIT (SkillCorner.txt). BC Barcelona vs Dreamland Gran Canaria, Liga ACB, 3 May 2026. Game 188630 frames 72–572. The gzip SHA256 is 1a289ff627f8985f3f54021fc6e3ad5b97c11e7b5e85bbd1d1a0842b9d1a17c6. Download the Git LFS object under data/matches/188630. Run python import_game.py 188630_tracking_data.jsonl.gz 72 to reproduce game.json. Coordinates become (47+x,25-y,z) feet with original isDetected flag retained as fifth value. Run render.py with OpenCV and NumPy, then ffmpeg -i raw.mp4 -vcodec libx264 -crf 23 -pix_fmt yuv420p acb.mp4. Run npm run build after regenerating the corresponding video and projections.
- Ultralytics YOLOv8n COCO ONNX from https://github.com/Hyuto/yolov8-onnxruntime-web commit cfc4a52c466d15ad4519873a0cef22fbc935b93b6 public/model/yolov8n.onnx. Model SHA256 505648ada344cd9f3f31e51d49c489c070819bc96cc758258a8fd51488e00579. Upstream https://github.com/ultralytics/ultralytics. AGPL.txt included. This prototype's tracking code and UI are supplied as AGPL-3.0 source. Review model licensing before proprietary distribution. Reference recordings and brand assets are excluded.
- Microsoft ONNX Runtime Web 1.20.1 WASM, MIT (ONNX.txt). Barlow Condensed Bold, OFL.txt.

## Crowded film and 3D pose review

For footage with spectators, set the two Studio foot-position bounds before scanning. They are percentages down the letterboxed film stage, applied to the bottom centre of each player box. Defaults include the entire frame. Leave space for jumps and changes in camera framing. Balls are exempt. The range stays fixed during the scan. Filtering cannot distinguish an official standing on court.

Assignment now compares jersey colour differences across three horizontal bands and freezes appearance updates during overlaps. Pose detections scoring 0.14 to below 0.24 can only continue a nearby recent track. A weak box cannot start a new identity. Long gaps remain unobserved. Review Swap IDs after cuts and extended occlusions.

Skycam uses a 13-bone rig with a separately weighted head. The weak-perspective fit estimates scale from the shoulders and hips. Fixed segment lengths constrain depth and the prior animation selects a depth sign. A confidence-weighted rotation adjusts the head, upper arms, forearms, thighs and shins. Ankle positions determine floor contact. The solver assumes a roughly sideline view. Foreshortening, occlusion, jumps and reversed views can produce incorrect depth, facing or ground contact. This remains an estimated animation of a shared mesh. Body CSV contains observed 2D keypoints only.

### Additional regression checks

Run the checks above plus `node --test lift.test.mjs`. The browser checks include two tracks crossing with six missing observations and same-luminance jerseys, and weak detection rejection.

For an optional real-film check, supply a local copy of [video_1.mp4](https://github.com/abdullahtarek/basketball_analysis/blob/main/input_videos/video_1.mp4) from the basketball_analysis repository if permitted. No third-party footage is included. The script checks the file hash.

```sh
BASKETBALL_CLIP=/absolute/path/video_1.mp4 python verify.py broadcast.py
```

The 3.9-second sample uses 10 Hz, no flight pass, no floor calibration and a tuned 36–82% foot range. Three manually selected runners have 24 approximate reference positions at 0.4-second intervals. A hit means a nearest player tag within 20 pixels at 480 × 270. The original PR head f35b36b with no range matched 18. The revised configuration matched 23, missing the pursuing player at 0.8 s. Nearest matched slots were consistent per runner at these checkpoints. These marks were selected during development. This comparison combines the algorithm and manual range setting. It does not measure accuracy on unseen games, continuous identity, ball detection or 3D depth.

## Pairing two cameras and recovering long gaps

1. Use two views of the same play from different fixed camera centres. Panning about those centres is supported with updated floor calibration. Moving camera centres require a different calibration model. Measure each optical centre relative to the same map corner, in feet along the court length, width and upward from the floor. The horizontal coordinates can be outside the court.
2. Scan both angles separately with Pose pass and calibration. Use the same court orientation and preferably 10 Hz. Align the start times on the same event. Export the second project. Check that the target stays in one slot in each scan and correct swaps before pairing.
3. In the first project select the player under the court map. Open Studio and expand Add camera views for 3D joints. Enter both centre triples, the second project's one-based roster position (Home 1–5 then Away 6–10 in the default ordering), and clock offset. If the first clock reads 2.0 s and the second 2.3 s, enter 0.3. Choose Pair project JSON. Repeat for other players.
4. Inspect Skycam. Paired 3D counts players with triangulated torso data. Second camera counts positions supplied by the alternate scan during gaps in the primary track. These backup positions affect Skycam only. Undo removes the last pairing. Export JSON preserves the result. Re-pair after changing calibration or correcting the second scan.

Each camera projects a joint onto the floor using that frame's homography. The line through the camera centre and that floor point defines the viewing ray. The midpoint of the closest points on both rays supplies the joint. Pairing requires observations within 35 ms, sufficiently separated rays, less than or equal to 0.45 ft ray separation, and plausible torso dimensions. The `stereo` field contains [seconds, joints] rows. Each accepted joint is [length, width, height, maximum ray separation, agreeing pair count] in feet. Null means rejected or unavailable. Unpaired limbs use the single-view solver. Calibration, timing and detection errors still affect 3D coordinates. The mesh remains a shared avatar.

After gaps longer than 1.1 s, assignment compares up to twelve clean jersey samples, scale and available court displacement. Next long gap jumps between returns in the selected film track. Review ambiguous returns with Swap IDs from frame. Similar uniforms can still cause swaps. When both cameras lose a player, the system has no observed trajectory through that gap.

Run `node --test lift.test.mjs stereo.test.mjs` and the browser checks above. Tests include known 3D coordinates, invalid synchronization and geometry, a five-second synthetic disappearance, project import, Skycam fallback and undo. The broadcast fixture has one view and cannot validate physical 3D accuracy.

## Multi-camera review without generated motion

Repeat pairing for each additional view of the selected player, keeping the first camera and clock fixed. Up to six cameras can contribute. Reusing a centre within 0.05 ft replaces that view. Use Clear paired views before changing the reference camera. Exported projects include the selected players’ calibrated observations from added projects. No source videos are embedded.

Every camera pair is solved separately. The solver groups solutions within 35 ms and averages each joint in the largest group within 0.5 ft of a common candidate. A lone usable pair can contribute. Multiple mutually isolated solutions are rejected. Pair count is a support indicator, not a probability. With three cameras, the other two can recover a pose during primary tracking loss even when the primary court position is missing. The system still requires a calibrated overlap during setup. Check that all selected slots represent the same player over the full interval.

In Skycam, enable **Triangulated joints only** to hide avatars, generated gait and ball animation. Only accepted joint positions within 35 ms of playback are visible. Between observations the display can go blank. Use **3D CSV** to export accepted observations across the project, including the zero-based COCO joint index, coordinates in feet, maximum ray separation and supporting pair count. Missing joints have no row. Regular Skycam still uses estimated animation. A single image cannot establish unique depth and a player hidden from all cameras has no observed trajectory.

### Four-view recording check

Use the [Pose2Sim single-person demo at fd47f41](https://github.com/perfanalytics/pose2sim/tree/fd47f417963776e15b28e7a9d08613feae7ae5bb/Pose2Sim/Demo_SinglePerson). Place calibration/Calib.qca.txt and videos/cam01.mp4 through cam04.mp4 together in a local directory. The test uses this recording's portrait geometry and Qualisys calibration conventions. No recording is redistributed. After building, install Python numpy, opencv-python and onnxruntime and run:

```sh
python validate_views.py /path/to/local/directory
```

The test samples every fifth frame of the first 100, undistorts model detections and converts calibration to stage and court coordinates. Cameras 1 and 2 yielded 19 of 20 poses. Reprojected joints disagreed with detections in unused camera 3 by a median 12.8 pixels (222 comparisons), and camera 4 by 10.1 pixels (226 comparisons) at 960 × 540. With camera 1 detections deliberately removed from the middle ten samples, cameras 2 and 3 supplied 10 of 10 poses. On camera 4 the median was 7.9 pixels and the 90th percentile 15.3 pixels (108 comparisons). This is a consistency test on one treadmill recording with simulated dropout. The reference detections use the same model and cannot establish absolute 3D error, basketball identity retention or anatomical accuracy.

## Tracking and processing revisions

See [latest benchmark comparisons](benchmarks/README.md), [camera stabilization](benchmarks/drift.md), [occlusion tests](benchmarks/occlusion.md) and [worker and desktop processing](benchmarks/speed.md). For the standard browser workflow run `npm run build` and `npm start`. The optional `npm run build:review` outputs a separate `dist-review/` directory for manual analysis and engine JSON import without bundled detector weights. See the [licensing review](benchmarks/LICENSES.md) before distribution.
