# OrbitLab

**Should a reviewer send a flawed science assignment back to the author or ask the solver to try again?** OrbitLab is a small multi-agent research prototype that makes this decision visible. Follow one astronomy task from its study brief through independent solution, review, revision, and a second attempt.

[Download the project](https://github.com/kianbqh/orbitlab/archive/refs/heads/main.zip) · [Read the task](lab/frontierphysics-builder/v1/runs/001/public/task.md) · [Inspect the decisions](lab/frontierphysics-builder/loop/runs/001/summary.json) · [中文说明](lab/frontierphysics-builder/studio/README.md)

![Case B in OrbitLab. A required measurement is absent, so the reviewer returns the task to its author.](docs/revision-loop.png)

## Try the interactive replay

Extract the ZIP and open **`output/FrontierPhysics-Studio.html`** in a browser. All three cases work offline without an account, a model, or a Python installation. Select **EN** for English.

1. Start with **B · Missing column**. Select **Play trial** to follow the review. Open **Changes** to see what the author actually revised.
2. Switch to **C · Incorrect claim**. The report describes the same gap, but this time the observations contain the measurement. Check where the reviewer sends it.
3. Open **Compare trials** to compare the two paths with the unmodified control. The **Record** tab shows the evidence available at each step.

## One task, three controlled cases

The [task](lab/frontierphysics-builder/v1/runs/001/public/task.md) asks whether a periodic signal improves forecasts of a star’s radial velocity and whether stellar activity offers a competing explanation. The activity index, `SVal`, is essential for the requested correlation analysis. The four available forecasting methods use only time and radial velocity.

| Case | What the experimenter changed | What happened |
| --- | --- | --- |
| A · Control | The solver received all the intended measurements. | The reviewer [recommended expert review](lab/frontierphysics-builder/loop/runs/001/A/r1/verdict.json) on the first attempt. |
| B · Task flaw | We withheld `SVal` and its derived diagnostics while retaining the analysis requirement. | The reviewer returned the task. The author [restored the column and revised the task and rubric](lab/frontierphysics-builder/loop/runs/001/B/r1/delta.json). A new solver tried again. |
| C · Solution flaw | We replaced one paragraph of A’s report with an incorrect claim that the measurements were missing. | The reviewer [requested a new solution](lab/frontierphysics-builder/loop/runs/001/C/r1/verdict.json). The task, data, and rubric stayed unchanged. |

Both second reviews recommended expert review. **No domain expert has validated these results.** The author in B changed four private criteria beyond the public fix the reviewer requested. Whether those changes helped is an open question.

The experiment used one star and one trial per condition. Humans chose the data, numerical tools, and interventions. The reviewer received no case label or proposed repair. The program recorded all three initial decisions before acting on them. Four solver sessions, five reviews, and one author revision used the same underlying model. The first C submission reused A’s solution. These trials illustrate two distinct decisions and do not estimate their reliability.

## Verify the recorded run

Use Python 3.11 in a virtual environment. From the repository root, run the following commands.

```sh
python -m pip install -r requirements.txt
python -B lab/frontierphysics-builder/studio/verify_public.py
```

The verifier checks the ten saved sessions, replays all three paths, and recomputes 102 validation windows using the public data. It also checks the earlier comparison of reviews with and without pseudocode. It does not call a model or recompute the withheld score.

To rebuild the viewer from the public observations and recorded results, run

```sh
python -B lab/frontierphysics-builder/studio/build.py --public
```

[Reproduction guide](lab/frontierphysics-builder/studio/source_guide.md) · [Original pilot report](output/pdf/FrontierPhysics-Pilot-001.pdf) · [Recorded evidence](output/FrontierPhysics-Evidence.zip)

## Code and data

| Component | Where to start |
| --- | --- |
| Task design, private rubric, and forecasting | [Workflow](lab/frontierphysics-builder/v1/workflow.py) · [Numerical methods](lab/frontierphysics-builder/v1/measure.py) |
| Blind review and revision | [Role instructions](lab/frontierphysics-builder/loop/protocol.py) · [Routing](lab/frontierphysics-builder/loop/engine.py) · [Interventions](lab/frontierphysics-builder/loop/fixtures.py) |
| Interactive replay and optional local service | [Interface](lab/frontierphysics-builder/studio/ui) · [Server](lab/frontierphysics-builder/studio/server.py) |

The exercise draws on [FrontierPhysics](https://arxiv.org/abs/2611.06910) and uses observations from Rosenthal et al. (2021), [California Legacy Survey I](https://arxiv.org/abs/2105.11583), [Table 6](https://doi.org/10.26093/cds/vizier/bb-7z-8). The repository includes 452 early measurements, 135 scheduled prediction times, and the pilot’s previously reported aggregate score. The original catalog and later measured velocities are excluded. The saved rubric and experimental conditions are visible here for inspection and were withheld from the solvers during the run.
