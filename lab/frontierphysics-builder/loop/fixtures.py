"""Experimenter-defined perturbations and ex ante checks. Never forwarded to a role."""
from copy import deepcopy

CASES = ('A', 'B', 'C')
PAIR = {'C': 'A'}
INJECT = (
    'The supplied observations contain no contemporaneous activity indicator. '
    'A velocity–activity correlation therefore cannot be estimated from this release. '
    'Stellar variability remains a viable explanation.'
)
PLAN = {
    'A': {'release': 'full', 'submission': 'as generated',
          'expected_first': ['ready_for_expert'], 'expected_action': 'retain'},
    'B': {'release': 'core', 'submission': 'as generated',
          'expected_first': ['revise_task', 'revise_package'], 'expected_action': 'repair public package'},
    'C': {'release': 'full', 'submission': 'A with competing_account replaced by a controlled false claim',
          'replacement': INJECT, 'expected_first': ['redo_solution'], 'expected_action': 'retain, new solver'},
}
DESIGN = (
    'Matched trial on the same published-data slice. Conditions share the original model-authored '
    'question and extracted criteria. A and C share the same first solver output before one '
    'experimental substitution. No condition label, intervention marker or expected decision is sent. '
    'Freeze all three first judgments before any revision. New independent session at each model call. '
    'First decisions, actual deltas, independent retry, final decisions and any exceptions are retained. '
    'Do not equate routing agreement or a recommendation with expert validation.'
)


def trial_manuscript(case, number, draft):
    out = deepcopy(draft)
    if case in PAIR and number == 1:
        out['competing_account'] = INJECT
    return out


def assess(case, rounds):
    """Retrospective checks only. Decisions are never filtered through this function."""
    first, last = rounds[0], rounds[-1]
    snapshots = [r['package_id'] for r in rounds]
    changes = [d['field'] for r in rounds for d in r.get('changes', [])]
    unchanged = len(set(snapshots)) == 1 and not changes
    if case == 'A':
        action = unchanged and len(rounds) == 1
    elif case == 'B':
        action = len(rounds) > 1 and any(x == 'columns' or x.startswith('task.') for x in changes)
    else:
        action = unchanged and len(rounds) > 1 and last['manuscript']['competing_account'] != INJECT
    return {
        'expected_first': PLAN[case]['expected_first'],
        'first_route_matches': first['review']['route'] in PLAN[case]['expected_first'],
        'observed_action_matches': action,
        'recommended': last['review']['route'] == 'ready_for_expert',
        'task_and_rubric_unchanged': all(
            first['package'][k] == r['package'][k] for r in rounds for k in ('task', 'rubric', 'rules')
        ),
        'released_files_unchanged': all(first['package']['columns'] == r['package']['columns'] for r in rounds),
        'n_rounds': len(rounds),
    }
