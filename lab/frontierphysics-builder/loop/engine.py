"""Matched blind trials. The reviewer routes the work, the author selects changes.
The solver always starts fresh from public materials, including for a resubmission.
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from copy import deepcopy
import protocol as p
import observatory as obs
import fixtures as fx
from ledger import Ledger

RUNS = p.HERE / 'runs'
MAX_CALLS = 5 + (p.MAX_ROUNDS-1)*3*len(fx.CASES)
STOP = {'ready_for_expert', 'refer_to_expert'}


def plan():
    return {
        'design': fx.DESIGN, 'cases': fx.PLAN, 'seed': p.starting_point(),
        'technical_limits': {'rounds_per_case': p.MAX_ROUNDS, 'maximum_fresh_calls': MAX_CALLS,
                             'withheld_outcomes': 'never used in this trial'},
        'instructions': {'prefix': p.role.BASE, 'solver': p.SOLVE, 'audit': p.SCRUTINY, 'designer': p.AMEND},
        'schemas': {'solver': p.SOLUTION_FIELDS, 'audit': p.REVIEW_FIELDS, 'designer': p.EDIT_FIELDS},
        'identity': {'model': p.role.MODEL, 'effort': p.role.EFFORT, 'memory': False, 'tools': False},
        'stopping': 'Stop at expert referral, invalid or unchanged proposal, or the round limit. Never force a pass.',
    }


def columns(rel):
    return rel['packet']['inventory']['observations']['columns']


class Session:
    def __init__(self, directory, live, notify):
        self.book = Ledger(directory, live, notify)
        self.plan = plan()
        self.commit = self.book.lock('commitment.json', self.plan)
        self.releases = {'full': obs.release(True), 'core': obs.release(False)}
        self.by_columns = {tuple(columns(x)): x for x in self.releases.values()}
        self.history = {k: [] for k in fx.CASES}
        self.end = {}

    def initial(self, label):
        # Injection and the matching key are separated from all model-facing code.
        source = self.releases[fx.PLAN[label]['release']]
        base = {**deepcopy(self.plan['seed']), 'columns': columns(source)}
        paired = fx.PAIR.get(label)
        link = self.history[paired][0] if paired else None
        return self.round(label, base, link)

    def round(self, label, package, linked=None):
        b = self.book
        n = len(self.history[label]) + 1
        if n > p.MAX_ROUNDS:
            raise ValueError('Round budget')
        released = self.by_columns[tuple(package['columns'])]
        rel = f'{label}/r{n}/'
        # Lock the assignment, files and criteria before the new solver receives its packet.
        files = {
            'public/assignment.json': p.public_side(package),
            'public/observations.csv': released['observations'],
            'public/schedule.csv': released['schedule'],
            'public/calculator.json': released['packet'],
            'private/criteria.json': package['rubric']
        }
        locks = {key: b.lock(rel+key, item) for key, item in files.items()}
        package_id = b.lock(rel+'package.lock.json', locks)
        b.event(label, n, 'freeze', package=package, package_id=package_id,
                inventory=released['packet']['inventory'])
        if linked is None:
            draft, trace = b.ask(label, n, 'solve', 'solver', p.SOLVE,
                                 p.solver_input(package, released), p.SOLUTION_FIELDS)
        else:
            if linked['package_id'] != package_id:
                raise ValueError('Counterfactual package mismatch')
            draft, trace = linked['manuscript'], linked['solver_trace']
            b.event(label, n, 'paired', path=trace, answer=draft)
        submitted = fx.trial_manuscript(label, n, draft)
        forecast = obs.predictions(released, submitted['method'])
        locks = {'package_id': package_id, 'source_trace': trace, 'solver_hash': b.files[trace],
                 'report': b.lock(rel+'submission/manuscript.json', submitted),
                 'prediction': b.lock(rel+'submission/predictions.csv', forecast['csv']),
                 'checks': b.lock(rel+'submission/checks.json', forecast['checks'])}
        b.lock(rel+'submission.lock.json', locks)
        b.event(label, n, 'submit', manuscript=submitted, checks=forecast['checks'], controlled=linked is not None)
        verdict, audit_trace = b.ask(label, n, 'audit', 'audit', p.SCRUTINY,
                                     p.review_input(package, released, submitted, forecast['checks']),
                                     p.REVIEW_FIELDS)
        b.lock(rel+'verdict.json', verdict)
        row = {'round': n, 'package_id': package_id, 'package': package, 'solver_trace': trace,
               'manuscript': submitted, 'checks': forecast['checks'], 'audit_trace': audit_trace,
               'review': verdict, 'controlled_submission': linked is not None}
        self.history[label].append(row)
        return row

    def stop(self, label, status):
        self.end[label] = status
        self.book.event(label, len(self.history[label]), 'stop', status=status, expert_performed=False)

    def continue_case(self, label):
        """No case key or expected outcome appears in action selection."""
        while True:
            current = self.history[label][-1]
            route = current['review']['route']
            n, package = current['round'], current['package']
            if route in STOP:
                return self.stop(label, route)
            if n >= p.MAX_ROUNDS:
                return self.stop(label, 'round_limit')
            self.book.event(label, n, 'return', route=route, evidence=current['review']['evidence'])
            if route == 'redo_solution':
                # No edits, hints, former manuscript, or review for the next solver.
                self.round(label, deepcopy(package))
                continue
            if route not in ('revise_task', 'revise_rubric', 'revise_package'):
                raise ValueError('Unknown route')
            released = self.by_columns[tuple(package['columns'])]
            source = self.releases['full']
            proposal, trace = self.book.ask(
                label, n, 'edit', 'designer', p.AMEND,
                p.editor_input(package, released, current['review'], source), p.EDIT_FIELDS)
            current.update(editor_trace=trace, proposal=proposal)
            if proposal['status'] == 'refer_to_expert':
                return self.stop(label, 'author_referral')
            try:
                updated = p.parse_revision(package, proposal, columns(self.releases['core']), columns(source))
            except ValueError:
                return self.stop(label, 'invalid_column_contract')
            changes = p.diff(package, updated)
            current['changes'] = changes
            self.book.lock(f'{label}/r{n}/delta.json', changes)
            self.book.event(label, n, 'delta', changes=changes, rationale=proposal['rationale'])
            if not changes:
                return self.stop(label, 'no_change')
            self.round(label, updated)

    def execute(self):
        for label in fx.CASES:
            self.initial(label)
        b = self.book
        # All first verdicts have been locked, including the matched control, before opening revision.
        initial = {case: b.files[history[0]['audit_trace']] for case, history in self.history.items()}
        b.lock('initial-reviews.lock.json', initial)
        for label in fx.CASES:
            self.continue_case(label)
        if len(b.calls) > MAX_CALLS:
            raise ValueError('Call budget')
        for case, history in self.history.items():
            b.lock(f'{case}/timeline.json', history)
        # Only now compare the observed routes against the sealed, experimenter-only key.
        result = dict(design_hash=self.commit, model=p.role.MODEL, effort=p.role.EFFORT,
                      budget=MAX_CALLS, calls=len(b.calls),
                      usage={k: round(sum(r[k] for r in b.calls), 2)
                             for k in ('input_tokens','output_tokens','seconds')},
                      cases={case: dict(status=self.end[case], **fx.assess(case, history))
                             for case, history in self.history.items()},
                      expert_performed=False, holdout_used=False)
        b.lock('events.json', b.events)
        b.lock('calls.json', b.calls)
        b.lock('summary.json', result)
        b.seal()
        return result


def execute(directory: Path, live=False, notify=None):
    return Session(Path(directory), live, notify).execute()


def main():
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--run', default='001', help='Numeric directory within loop/runs')
    arg.add_argument('--live', action='store_true', help='Use signed-in ChatGPT Codex for missing calls only')
    options = arg.parse_args()
    if not options.run.isascii() or not options.run.isdigit() or not 3 <= len(options.run) <= 6:
        arg.error('Use a three to six digit run number')
    result = execute(RUNS/options.run, live=options.live)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
