"""Frozen MiniLM comparison. Run inside this checkout with external asset paths."""
from pathlib import Path
import hashlib, json, re, sys

import numpy as np
import onnxruntime as ort
import tokenizers

root = Path(__file__).resolve().parent
assets = Path(sys.argv[1])
model_path = assets / 'model.onnx'
tokenizer_path = assets / 'tokenizer.json'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


assert sha(model_path) == 'b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21'
assert sha(tokenizer_path) == 'be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037'
tokenizer = tokenizers.Tokenizer.from_file(str(tokenizer_path))
if hasattr(tokenizer,'compile'):
    tokenizer.truncation = tokenizers.Truncation(max_length=256)
    tokenizer.padding = tokenizers.Padding()
    tokenizer = tokenizer.compile()
else:
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding()
opt = ort.SessionOptions()
opt.intra_op_num_threads = 2
session = ort.InferenceSession(str(model_path), sess_options=opt, providers=['CPUExecutionProvider'])


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def embed(texts):
    vectors = []
    for start in range(0, len(texts), 16):
        enc = tokenizer.encode_batch(texts[start:start+16])
        feed = {k: np.asarray([getattr(row, attr) for row in enc], dtype=np.int64)
                for k, attr in [('input_ids', 'ids'), ('token_type_ids', 'type_ids'),
                                ('attention_mask', 'attention_mask')]}
        mask = feed['attention_mask'][:, :, None]
        hidden = session.run(None, {i.name: feed[i.name] for i in session.get_inputs()})[0]
        vectors.append(unit((hidden * mask).sum(axis=1) / mask.sum(axis=1)))
    return np.vstack(vectors)


# Parse just the static training literals. No simulator, route fixture or
# benchmark example is imported to build the four prototypes.
actions = ['inspect', 'retry', 'finish', 'escalate']
train = {label: [] for label in actions}
for name, field in [('recovery38.mjs', 'examples'), ('model39.mjs', 'extra')]:
    body = (root / name).read_text(encoding='utf8').split('const '+field+' = {', 1)[1].split('\n}', 1)[0]
    for label in actions:
        phrases = body.split(label+': [', 1)[1].split(']', 1)[0]
        train[label].extend(re.findall(r"'([^']+)'", phrases))

prototypes = unit(np.vstack([embed(train[k]).mean(axis=0) for k in actions]))
results = {'encoder': 'sentence-transformers/all-MiniLM-L6-v2',
           'onnx_sha256': sha(model_path), 'tokenizer_sha256': sha(tokenizer_path),
           'versions': {'numpy': np.__version__, 'onnxruntime': ort.__version__,
                        'tokenizers': tokenizers.__version__},
           'training_counts': {k: len(v) for k, v in train.items()},
           'training_sha256': hashlib.sha256(json.dumps(train, sort_keys=True).encode()).hexdigest(),
           'method': 'Frozen encoder, attention-mask mean pooling, nearest class centroid by cosine, no abstention threshold',
           'datasets': {}}
# Freeze predictions for both suites before scoring against any label.
for filename in ('blind39.json', 'holdout39.json'):
    data = json.loads((root / filename).read_text(encoding='utf8'))
    scores = embed([x['text'] for x in data]) @ prototypes.T
    preds = [actions[i] for i in scores.argmax(axis=1)]
    results['datasets'][filename] = {'predictions': preds, 'size': len(preds)}
for filename, row in results['datasets'].items():
    data = json.loads((root / filename).read_text(encoding='utf8'))
    assert all(x['expected'] in actions for x in data)
    row['exact'] = sum(p == x['expected'] for p, x in zip(row['predictions'], data, strict=True))
    row['incorrect_retry_suggestions'] = sum(p == 'retry' and x['expected'] != p
                                             for p, x in zip(row['predictions'], data, strict=True))
    print(filename, row['exact'], '/', row['size'], 'incorrect retries', row['incorrect_retry_suggestions'])
(root / 'semantic39-results.json').write_text(json.dumps(results, indent=2)+'\n', encoding='utf8', newline='\n')
