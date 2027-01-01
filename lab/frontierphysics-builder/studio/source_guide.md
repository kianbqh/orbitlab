# Reproducing OrbitLab

[Project overview](../../../README.md) · [Task generation](../v1/workflow.py) · [Revision loop](../loop/README.md)

Use Python 3.11 with NumPy 2.2.6. Run commands from the repository root in an environment with the dependencies from `requirements.txt`. The offline steps do not require model access.

## What the public files can verify

```sh
python -B lab/frontierphysics-builder/studio/verify_public.py
python -B lab/frontierphysics-builder/studio/build.py --public
```

The first command validates the saved inputs, checks the review pairs, replays the revision loop, reconstructs the forecasts and recomputes 68 and 34 validation windows. The second rebuilds the standalone HTML and evidence ZIP using the recorded final score. The files in [the recorded run](../loop/runs/001) are checked byte for byte. Keep their line endings intact. Numerical libraries and CPU differences may affect the last digits of recomputed fits.

The loop has a separate command for replaying just its saved events.

```sh
python -B lab/frontierphysics-builder/loop/engine.py --run 001
```

The three cases share one generated assignment. A new solver sees neither the old solution nor the review comments. The case key defines the interventions and expected paths for comparison after execution. The reviewer’s decision determines the next step. Inspect the [experiment plan](../loop/runs/001/commitment.json), [event log](../loop/runs/001/events.json), [ten calls](../loop/runs/001/calls.json), and [file hashes](../loop/runs/001/seal.json).

## Run the tests

```sh
python -B -m unittest discover -s lab/frontierphysics-builder/loop
python -B -m unittest discover -s lab/frontierphysics-builder/studio
python -B -m unittest discover -s lab/frontierphysics-builder/v1
```

Tests for the original catalog split and final scoring require the exact source snapshot in [study.py](../v1/study.py). Three tests skip when that file is absent. Service tests use the local loopback interface. Tests that exercise live branches use simulated model responses.

## Earlier blind review exercise

Open **Blind reviews** in the viewer. Report 157 used all 167 early groups to select a period before validating on two chronological blocks. Report 635 selected a period using just the first 100 and 134 groups respectively. Both used the same final forecasts.

With pseudocode, a reviewer traced the error in 157 to the period selection step. Without pseudocode, a separate reviewer flagged a repeated period but could not establish how it was selected. Both recommended major revision. The valid control received minor revision twice. Repeating period selection within the correct training windows raised the second block’s RMSE from 5.244233 to 5.419059 m/s. Each reviewer saw only one report. This one pair cannot establish a detection rate.

[Review with pseudocode](evidence/review-01/reveal.json) · [Review without pseudocode](evidence/review-02/reveal.json) · [Recalculation](evidence/repairs/repair.json)

## Optional local service

```sh
python -B lab/frontierphysics-builder/studio/server.py --port 18765
```

Open the local address printed by the server. On Windows, the included launcher also works with a virtual environment named `.venv` at the repository root. The revision loop can replay run 001 with the included data. The earlier pilot’s full service verification, a fresh initial pilot, and a build without `--public` require the original catalog snapshot at `tmp/california-legacy-survey/cfa.txt`. The original table checksum is in [study.py](../v1/study.py). Do not substitute a different table to reproduce the historical score.

A fresh model run is optional and consumes account quota. It needs a compatible Codex CLI signed in with ChatGPT and access to the model configured in [role.py](../v1/role.py). The archived run used `gpt-6.3-astra` at medium effort. The service asks for confirmation and uses a new run number. The revision loop is limited to three rounds per case and at most 23 model calls. Replaying the saved responses cannot establish that new calls will return the same judgments.

The scripts in [qa](qa) use Playwright with a Chromium browser. The video renderers also need FFmpeg. The built-in viewer needs none of those dependencies.
