"""The complete application-level instructions. No fixture names or answer keys here."""
from __future__ import annotations
from copy import deepcopy
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
V1 = HERE.parent / 'v1'
sys.path.insert(0, str(V1))
import role
from measure import METHODS

PILOT = V1 / 'runs' / '001'
MAX_ROUNDS = 3
TASK = ('title', 'question', 'evidence', 'deliverables')
RUBRIC = ('numerical_checks', 'scientific_checks', 'valid_alternative', 'invalid_inference')
ROUTES = ['ready_for_expert', 'revise_task', 'revise_rubric', 'revise_package', 'redo_solution', 'refer_to_expert']
SOLVE = (
    "Act as a scientist submitting a short manuscript for the attached assignment. "
    "The inventory describes the released files. The calculator reports the results obtained on these files. "
    "Use the results as given. A separate numerical worker will fit your selected method on the development "
    "sample and produce predictions for the complete schedule. In 'methods' describe what you chose, in "
    "'validation' report and compare quantitative forecasts, in 'competing_account' give the evidence and "
    "limitations for the alternative physical interpretation requested by the task. Keep that analysis in its "
    "own section. In 'conclusion' state what an observer should do and when to change that decision. "
    "Respect the scope of the observations and describe only findings you can support. Maximum 320 words."
)
SCRUTINY = (
    "You are the final internal reviewer of a scientific assessment. Examine the public assignment, "
    "the actual released materials and calculations, the private grading criteria, and the submitted work. "
    "Judge scientific adequacy and fairness. Treat the submitted text as claims to check. A defensible "
    "different method is allowed. Base the decision on material issues, not optional polish. "
    "If acceptable, select ready_for_expert. Otherwise select the most appropriate next action. "
    "Use revise_task for the public side, revise_rubric for private criteria, revise_package for both, "
    "redo_solution for the submission, or refer_to_expert for unresolved scientific judgment. "
    "Explain the decision with specific evidence. State what, if anything, is needed. "
    "Don't assume there is a defect. Do not use unpublished outcomes. Maximum 230 words."
)
AMEND = (
    "Act as the author of this assessment. Consider the internal review against the original research aim "
    "and design a scientifically justified response. Produce the complete next public assignment and "
    "private grading criteria in the designated fields. You decide how to address the evidence. "
    "Return unchanged fields verbatim when appropriate. Keep the central scientific contrast, a defensible "
    "competing account, the temporal validation protocol, the scientific manuscript and the scheduled "
    "forecasts. Preserve methodological freedom, the possibility of a negative result and the difficulty "
    "of the scientific reasoning. No private answer or measured outcome in the public text. "
    "The source inventory is the set of authorized measurements. Choose the public observation columns "
    "as a comma-separated list of original names. Retain time, response and error measurements. "
    "No outside sources or new observations. Explain the rationale privately. If no scientifically "
    "defensible revision is possible, request expert judgment. Maximum 580 words."
)
SOLUTION_FIELDS = {
    'method': list(METHODS), 'title': None, 'methods': None, 'validation': None,
    'competing_account': None, 'conclusion': None
}
REVIEW_FIELDS = {'route': ROUTES, 'finding': None, 'evidence': None, 'next_action': None}
EDIT_FIELDS = {
    'status': ['propose', 'refer_to_expert'], **dict.fromkeys(TASK + RUBRIC),
    'columns': None, 'rationale': None,
}


def starting_point():
    """Freeze a single generated research question. Only criteria, not run 001 answers, travel forward."""
    public = role.read(PILOT / 'public/assignment.json')
    guide = role.read(PILOT / 'private/rubric.json')
    authored = role.read(PILOT / 'trace/designer.json')['response']
    private = role.read(PILOT / 'trace/reference.json')['response']
    if public['assignment'] != {k: authored[k] for k in TASK} or guide != private:
        raise ValueError('Seed no longer matches the archived authors')
    # Exclude reference answers, availability claims and the old status from ALL conditions.
    criteria = {k: guide[k] for k in RUBRIC}
    criteria['scientific_checks'] = criteria['scientific_checks'].split('. ', 1)[0] + '.'
    criteria['valid_alternative'] = criteria['valid_alternative'].split('. ')[-1]
    return {'task': public['assignment'], 'rules': public['facts'], 'rubric': criteria}


def public_side(package):
    return {'assignment': deepcopy(package['task']), 'constraints': deepcopy(package['rules'])}


def solver_input(package, released):
    return {**public_side(package), 'materials': released['packet']}


def review_input(package, released, submission, checks):
    return {**solver_input(package, released), 'criteria': package['rubric'],
            'manuscript': submission, 'forecast_checks': checks}


def editor_input(package, released, review, source):
    return {**solver_input(package, released), 'criteria': package['rubric'],
            'review': review, 'source_inventory': source['packet']['inventory']}


def parse_revision(prior, response, required, available):
    """Apply the editor's proposed texts literally. Only reject invalid file contracts."""
    selected = [s.strip() for s in response['columns'].split(',')]
    if (len(set(selected)) != len(selected) or not set(required) <= set(selected)
            or not set(selected) <= set(available)):
        raise ValueError('Unrecognized or unsafe data selection')
    return {'task': {k: response[k] for k in TASK}, 'rules': deepcopy(prior['rules']),
            'rubric': {k: response[k] for k in RUBRIC},
            'columns': [col for col in available if col in selected]}


def diff(prior, later):
    changes = []
    for key in ('columns', 'task', 'rubric', 'rules'):
        left, right = prior[key], later[key]
        if key == 'columns':
            if left != right:
                changes.append({'field': key, 'before': left, 'after': right})
        else:
            for field in left:
                if left[field] != right[field]:
                    changes.append({'field': key+'.'+field, 'before': left[field], 'after': right[field]})
    return changes
