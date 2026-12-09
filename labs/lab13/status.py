"""Prepare a verifiable local project status draft from allow-listed facts."""
from argparse import ArgumentParser
from pathlib import Path
import json
import time
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
SECTIONS = (('completed', 'Аяқталды'), ('in_progress', 'Жүріп жатыр'),
            ('problems', 'Қиындықтар'), ('decisions', 'Шешім керек'))


def prepare(data):
    if data['mode'] not in ('observed', 'exercise'):
        raise ValueError('mode required')
    facts = {'period': str(data['period']), 'mode': data['mode']}
    for key, _ in SECTIONS:
        if not all(isinstance(item, str) and '\n' not in item for item in data[key]):
            raise ValueError(f'{key}: invalid statement')
        facts[key] = data[key]
    if data.get('deployment'):
        d = data['deployment']
        url = urlparse(d['url'])
        if url.scheme != 'https' or url.netloc != 'github.com' or not url.path.startswith('/nazerkekhalyk/project/actions/runs/'):
            raise ValueError('unexpected source')
        facts['deployment'] = {k: d[k] for k in ('id', 'sha', 'status', 'duration_seconds', 'url')}
    return facts


def report(facts):
    heading = 'Оқу симуляциясы' if facts['mode'] == 'exercise' else 'Ашық репозиторийден алынған бақылау'
    parts = ['# KinoBilet мәртебесі. Қолжазба', f"{facts['period']}. {heading}."]
    for key, label in SECTIONS:
        bits = ['- ' + entry for entry in facts[key]] or ['Дерек жоқ.']
        if key == 'completed' and 'deployment' in facts:
            d = facts['deployment']
            outcome = 'сәтті' if d['status'] == 'success' else str(d['status'])
            bits.append(f"- GitHub Pages №{d['id']}, {d['sha']} коммиті: {outcome}, {d['duration_seconds']} с. [Дерек]({d['url']}).")
        parts.append('## ' + label + '\n' + '\n'.join(bits))
    parts.append('Деректерді автоматты түрде қалыптастырған жергілікті үлгі. Таратуға дейін жоба жетекшісі дереккөзбен салыстырады.')
    return '\n\n'.join(parts)+'\n'


def main():
    parser = ArgumentParser()
    parser.add_argument('facts', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--prompt', type=Path, help='Save optional approved local-model prompt; script sends no data.')
    args = parser.parse_args()
    data = json.loads(args.facts.read_text())
    start = time.perf_counter_ns()
    facts = prepare(data)
    draft = report(facts)
    elapsed = (time.perf_counter_ns() - start) / 1_000_000
    if args.output:
        args.output.write_text(draft)
    else:
        print(draft)
    if args.prompt:
        payload = json.dumps(facts, ensure_ascii=False, indent=2)
        args.prompt.write_text((HERE/'prompt.txt').read_text().replace('{facts}', payload))
    print(f'Дайындау уақыты: {elapsed:.3f} мс')


if __name__ == '__main__':
    main()
