# Independent optical marker comparison

The two-camera solver accepted **1,422 of 1,440 poses** and 15,717 of 17,280 joint positions. Error is measured in the optical laboratory coordinate system, without shifting, scaling or aligning each prediction to the reference. The reference points are skin markers or marker midpoints. Differences include anatomical landmark offsets, synchronization and calibration errors. These numbers do not establish clinical accuracy or performance on basketball broadcasts.

| Trial | Poses / 360 | Joints / 4,320 | Mean / P90 distance (mm) | Elbow MAE left / right (°) | Knee MAE left / right (°) |
|---|---:|---:|---:|---:|---:|
| 01 high knees | 359 | 4,130 | 103.2 / 221.2 | 18.7 / 13.4 | 15.4 / 17.0 |
| 01 jumping jacks | 357 | 3,876 | 71.0 / 102.5 | 24.7 / 25.5 | 10.1 / 10.5 |
| 02 high knees | 360 | 4,145 | 65.0 / 98.2 | 10.4 / 5.3 | 14.2 / 13.2 |
| 03 jumping jacks | 346 | 3,566 | 73.6 / 117.9 | 11.5 / 13.4 | 7.7 / 6.8 |

[Machine results](pose_results.json) include denominators for every metric. Errors use only available estimates. For example, only 48 right elbow angles were available in trial 03. Missing values have no error score. Correlated frames from three participants are too few to generalize across populations.

## Reproduce

Source and attribution — Capital University of Physical Education and Sports, [A Synchronized Dual-System Marker-based and Markerless Motion Capture Dataset for Gait and Fundamental Fitness Activities](https://doi.org/10.5281/zenodo.19720803), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Select the pinned version. The following commands fetch and extract only the two data archives into a private directory outside the checkout. No raw data is published in this repository.

```sh
data=$(mktemp -d)
for name in 02_markerbased_data 03_markerless_data; do
  curl -fL "https://zenodo.org/records/19720803/files/$name.zip" -o "$data/$name.zip"
  unzip -q "$data/$name.zip" -d "$data"
done
python -m pip install numpy==2.3.5 scipy==1.17.0 opencv-python-headless==5.1.0.95
python -m unittest benchmarks.pose_test
node --test stereo.test.mjs
OPENBLAS_NUM_THREADS=1 python benchmarks/pose.py "$data" > "$data/result.json"
diff -u benchmarks/pose_results.json "$data/result.json"
```

Measured with Python 3.12.16 and Node 24.24.0. Input SHA-256 checks cover the 12 selected members. Optimizer and platform differences can change the rounded output. To repeat the pre-fix comparison without changing the checkout, run the same benchmark against the merge revision.

```sh
mkdir -p "$data/old/benchmarks"
cp benchmarks/pose.py "$data/old/benchmarks/"
git show 18afa07:stereo.mjs > "$data/old/stereo.mjs"
OPENBLAS_NUM_THREADS=1 python "$data/old/benchmarks/pose.py" "$data"
```

## Evidence and limitations

- **Predictions.** The two 30 Hz CSV streams contain the dataset authors’ processed front and side YOLO keypoints. They may include upstream smoothing and interpolation. We cannot label each of these coordinates as directly observed. This run evaluates Kinetic Vision’s production `combineViews` on those inputs. It does not exercise the browser detector, roster assignment, generated avatar motion or proprietary video.
- **Reference.** Use the 120 Hz optical TRC in metres with axes (X, −Z, Y). Map left and right SHO, ELB, midpoint of WRA and WRB, midpoint of ASI and PSI, KNE and ANK to COCO 5–16. Compare joint positions by Euclidean distance. Compare unsigned 3D shoulder–elbow–wrist and hip–knee–ankle included angles by absolute difference. Hip proxies in particular may diverge from joint centres. The authors’ preprocessing and any filled gaps in the TRC remain part of the reference.
- **Calibration.** Only the prefix before 20 seconds supplies marker labels for fitting. Within camera seconds 2–17 choose each time shift within ±2 s by vertical anticovariance. Estimate stage intrinsics from a centred portrait frame, choose height 1920 or 3840 from the prefix, and fit focal length and rigid pose on every fifth frame using EPnP and robust least squares. Fixed cameras, no radial distortion model. Periodic exercises can yield a clock shift off by a cycle. Calibration uses markers on the same subject, a favorable condition compared with user-entered landmarks. No test labels are used for the fit.
- **Scoring.** At 10 Hz from 21 to just before 57 s, use the closest smartphone sample per view and score at camera one's corrected timestamp. A 35 ms pairing gate and the production confidence, geometry and limb gates apply. Trial 01 exposed a defect during development. Trials 02 and 03 were run after the fix. We selected paired tracks with comparable sample counts and portrait framing. The limited set is a regression benchmark.
- **Low-angle fix.** At merge revision `18afa07` the same four trials yielded zero poses. Dividing the floor intersection by its homogeneous denominator directed above-horizon rays backward. The corrected solver preserves direction through the horizon using an upright view with floor below the horizon at bottom centre. Inverted cameras and views whose bottom centre faces above the horizon are unsupported. The original Pose2Sim detector-consistency check still recovered 10/10 during simulated loss, with a median 7.98 stage pixels over 110 comparisons.
- **Controlled missingness.** Remove camera one's left wrist for 120 central samples per trial. The solver retained 475/480 poses and returned no left elbow angle. Removing the whole primary view for that interval yielded 0/480 poses. Only one view remained, so there is no triangulation evidence. These masks simulate missing detections, not physical occluders. No predicted trajectory fills gaps.
