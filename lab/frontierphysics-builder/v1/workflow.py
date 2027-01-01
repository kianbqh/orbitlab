"""Fixed handoffs. The solver function has no private inputs."""
from role import ask
from study import design, manifest
from measure import METHODS, quantify

def public_brief(draft,early,dates):
    p={k:draft[k] for k in ("title","question","evidence","deliverables")}
    return {"assignment":p, "facts":manifest(early,dates),
            "variables":"Early time, velocity, quoted velocity error and SVal (contemporaneous stellar activity proxy). Future ID and time only.",
            "details":"The two development tests train on the first 100 then 134 whole time groups, testing on groups 101-134 and 135-167 respectively. Score = sqrt(mean across groups of within-group mean squared error). Future dates are for prediction, not model selection."}

def prepare(run,early,dates,live=False):
    raw=design(run,early,dates,live)
    return public_brief(raw,early,dates),raw["private_motivation"]

def reference(run,brief,motivation,early,live=False):
    packet={"assignment":brief,"private_design_reason":motivation,
            "development_execution":quantify(early)}
    return ask(run,"reference",
        "You privately review feasibility and build a grading guide using ONLY the supplied task and "
        "executed early-data diagnostics. State whether the public instruction is answerable or requires repair. "
        "Choose one viable forecast method as an example and cite its computed validation results. "
        "Supply objective checks, a scientific requirement and a failure, plus an acceptable alternate. Do not mandate "
        "a particular method or threshold. Distinguish development results from future outcomes. "
        "Set status to repair only for a blocking defect in the task, not a possible solver limitation. At most 240 words.",
        packet,{"status":["ready","repair"],"reason":None,"method":list(METHODS),"reference_evidence":None,
                "numerical_checks":None,"scientific_checks":None,"valid_alternative":None,"invalid_inference":None},live)

def solve(run,brief,public_rows,live=False):
    # Recompute directly from public observations. No references, rubric, answer keys or later measurements.
    packet={"assignment":brief,"public_calculator":quantify(public_rows)}
    return ask(run,"solver",
        "Independently solve the attached scientific assignment. You have a local calculator's authentic "
        "output from the public observations. In this small pilot choose any of its four forecast methods "
        "for final deployment; a downstream numeric routine will fit the named method on all early groups "
        "and produce the schedule CSV. Write a short paper, grounded in these results. Include both "
        "validation scores in m/s versus competing explanations, the activity evidence, physical limits, "
        "and an observing decision that could change. Use no invented numbers or literature. "
        "Do not claim to have the final test results. Under 360 words total, prose without Markdown.",
        packet,{"method":list(METHODS),"title":None,"abstract":None,"methods":None,
                "results":None,"limits":None,"decision":None},live)

def audit(run,brief,guide,submission,public_measurements,checks,live=False):
    return ask(run,"audit",
        "Evaluate the submission and the grading guide against the public requirements, check the evidence for each claim. "
        "Do not require the same method as the reference. A solver error is not grounds to make the task easier. "
        "Classify issues separately in task, rubric, grading, solver, environment; put 'none' for no defect. "
        "An optional improvement is not a blocking issue. Use 'accept_for_expert_review' only for an adequate task, "
        "rubric and demonstration. Otherwise route to repair_task, repair_rubric, regrade, solver_issue, "
        "execution_issue or expert_needed. Distinguish observed evidence from speculation and hidden outcomes. "
        "Suggest one concrete way the rubric could be stress-tested. Keep to 270 words.",
        {"assignment":brief,"private_guide":guide,"submission":submission,
         "development_results":public_measurements,"file_checks":checks},
        {"route":["accept_for_expert_review","repair_task","repair_rubric","regrade","solver_issue","execution_issue","expert_needed"],
         "finding":None,"task":None,"rubric":None,"grading":None,"solver":None,"environment":None,"challenge":None},live)
