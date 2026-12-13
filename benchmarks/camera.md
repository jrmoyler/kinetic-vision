# Camera benchmarks

Both checks run the built browser code. Run these from the repository root with Python 3.10+, Playwright and a Chromium installation. Set `CHROMIUM_PATH` to an H.264-capable Chrome executable for the optional private recording.

```sh
npm ci && npm run build
python -m pip install playwright
python -m playwright install chromium
python benchmarks/camera.py
python -m unittest benchmarks.camera_test
# Optional, with rights to the matching private recording
python benchmarks/camera.py --film /path/to/36ec7e002ebd85d284a18b48b4c7d5a397930f82.mp4
```

[Measured results](camera_results.json) use Chrome headless shell 148.0.7778.97, Python 3.12 and Playwright 1.62.0. Errors are Euclidean distances on the reference plane. The median averages the two central observations for even samples. The 90th percentile uses nearest rank. Missing or invalid estimates reduce coverage and contribute no distance. Measurements within each image or play are correlated.

| Reference | Scored | Median | 90th percentile |
| --- | ---: | ---: | ---: |
| Three real checkerboard images, held-out intersections | 150/150 | 0.06114 squares | 0.10275 squares |
| Private play, anchor frame, two held-out marks | 2/2 | 0.068 ft | 0.077 ft |
| Private play, later frames across four seconds | 47/47 | 2.51 ft | 3.97 ft |

## Static registration

The external reference is an evenly spaced 9 by 6 grid of inner corners in OpenCV sample photographs left01–03. Each view uses its four extreme inner corners to fit Kinetic Vision's `solve`. The remaining 50 image locations pass through `project`. The known grid indices supply the independent target coordinates. The checkerboard detector estimates image positions only. It never sees the fitted transform. The errors include lens distortion and corner localization error. The physical square size is unknown, so no conversion to feet is justified. This tests planar registration, without validating camera centers, focal lengths or moving-camera recovery.

[camera_boards.json](camera_boards.json) stores measured pixel locations rounded to four decimal places, in row-major order from OpenCV's `findChessboardCornersSB`. See [credits and licensing](LICENSES.md). To regenerate measurements directly from the three hash-checked Apache-2.0 inputs without running any upstream code, use a separate checkout. No source images are in the benchmark.

```sh
git clone https://github.com/flavvesresearch/opencv-calibration-audit.git ../calibration-fixtures
git -C ../calibration-fixtures checkout a461cb6c6b7b778952c113af7261be154f74d64d
python -m pip install opencv-python-headless==5.1.0.95
python benchmarks/camera.py --boards ../calibration-fixtures/tests/fixtures/opencv-real
```

## Pan tracking

The second reference is a private edited basketball recording, 910 × 512 at 30 fps. Only numeric observations are included. The script checks the original SHA-256. No video is sent to the local web server. An AI reviewer visually estimated the positions of the painted lane corners and the intersections of the free throw line with its circle every half second from 43 to 47 seconds, before scoring. One obscured baseline corner was omitted. Reference floor positions assume the app's 16 × 19 ft lane and a 6 ft free throw circle radius, consistent with the [NBA court diagram](https://official.nba.com/rule-no-1-court-dimensions-equipment/). Marking uncertainty, line width and deviations from nominal dimensions all affect this comparison.

The four lane corners at 43 seconds are the only calibration inputs. The two circle intersections on that frame measure local fit separately. Auto track runs from that frame at 10 Hz for 41 samples with Follow camera enabled, Pose pass and flight detection disabled. Later marks are reserved for evaluation. Neither the broadcast's drawn trajectory nor any model detections supply the target coordinates. The median across visible marks rises from 0.11 ft at 43.5 seconds to 4.22 ft at 47 seconds despite full coverage. Check court alignment and add anchors during pans. This single edited play cannot establish an anchor interval for other games.
