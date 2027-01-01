"""Exclusive evidence writing, replay and audit of isolated model sessions."""
from __future__ import annotations

import json
from pathlib import Path
from protocol import role


def serialize(x):
    if isinstance(x, str):
        return x.encode('utf-8')
    return (json.dumps(x, ensure_ascii=False, indent=2, allow_nan=False)+'\n').encode('utf-8')


class Ledger:
    def __init__(self, root, live, notify):
        self.root = Path(root)
        if live:
            self.root.mkdir(parents=True, exist_ok=True)
        self.live = live
        self.notify = notify
        self.files = {}
        self.calls = []
        self.events = []
        if (self.root / 'seal.json').is_file():
            self.live = False
        elif not self.live:
            raise ValueError('No complete sealed experiment to verify')

    def track(self, rel):
        path = self.root / rel
        if path.is_symlink() or not path.resolve().is_relative_to(self.root.resolve()):
            raise ValueError('Unexpected evidence path')
        self.files[rel] = role.sha(path.read_bytes())

    def lock(self, rel, item):
        path = self.root / rel
        payload = serialize(item)
        if path.exists():
            if path.read_bytes() != payload:
                raise ValueError('Saved evidence differs: ' + rel)
        elif self.live:
            path.parent.mkdir(exist_ok=True, parents=True)
            with path.open('xb') as f:
                f.write(payload)
        else:
            raise ValueError('Missing evidence: ' + rel)
        self.track(rel)
        return self.files[rel]

    def event(self, case, n, step, state='done', **info):
        entry = dict(seq=len(self.events)+1, case=case, round=n, step=step, state=state, detail=info)
        self.events.append(entry)
        if self.notify:
            self.notify(entry)
        print(case, n, step, state, flush=True)

    def ask(self, case, n, step, stage, instruction, materials, fields):
        self.event(case, n, step, 'running')
        folder = f'{case}/r{n}'
        path = f'{folder}/trace/{stage}.json'
        if path in self.files:
            raise ValueError('Repeated invocation')
        output = role.ask(self.root / folder, stage, instruction, materials, fields, self.live)
        self.track(path)
        receipt = role.read(self.root / path)
        if (receipt['actions'] != [] or not receipt['empty_workdir'] or receipt['login'] != 'ChatGPT'
                or receipt['input']['model'] != role.MODEL or '--no-read-memories' not in receipt['options']
                or '--ephemeral' not in receipt['options'] or '--no-subagents' not in receipt['options']):
            raise ValueError('Isolation record is incomplete')
        info = dict(path=path, seconds=receipt['elapsed_s'],
                    input_tokens=receipt['usage']['input_tokens'], output_tokens=receipt['usage']['output_tokens'])
        self.calls.append(info)
        self.event(case, n, step, answer=output, **info)
        return output, path

    def seal(self):
        result = {'files': dict(sorted(self.files.items()))}
        self.lock('seal.json', result)
        return result
