# Did a sentence encoder understand the recovery message?

I compared the local classifiers with a frozen [all-MiniLM-L6-v2 encoder](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41). This is an offline benchmark. The public page does not download the model.

| Authored tool messages | Exact action | Wrong retry suggestions |
|---|---:|---:|
| blind39.json | 46/80 | 15 |
| holdout39.json | 21/40 | 9 |

A wrong retry means the classifier suggested retry when the reference action was something else. The test executes no writes. These are one-step decisions on synthetic responses, separate from the six multi-step schedules.

[Scoring code](semantic39.py) · [Raw predictions, training counts and file hashes](semantic39-results.json)

## What was fixed before scoring?

The encoder weights stayed frozen. I used the 24 original phrases from recovery38.mjs and the additional 112 in model39.mjs to form one centroid per action. Each sentence vector is the mean of unmasked token embeddings, normalized to unit length. I averaged each class and normalized again. The class with highest cosine similarity wins. The classifier always chooses one of the four actions. It sees the full response, with no temporal filtering or confidence threshold. The script calculates both prediction arrays before comparing them with expected actions.

The encoder recognizes related language, but actions like finishing and retrying depend on the exact status of a specific write. These results give no reason to authorize a write from semantic similarity alone. The comparison covers this quantized encoder, pooling and classifier configuration. It cannot establish how other models would perform.

## Reproduce

Use Python 3.12 in an isolated environment on an AVX2-capable CPU. Run these commands from the repository root. The script checks both asset hashes before loading. The saved model and tokenizer remain outside this repository.

~~~sh
python -m pip install numpy==2.5.5 onnxruntime==1.32.0 tokenizers==1.0.1
mkdir -p ../work/semantic39
model=https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41
curl -fLsS "$model/onnx/model_quint8_avx2.onnx" -o ../work/semantic39/model.onnx
curl -fLsS "$model/tokenizer.json" -o ../work/semantic39/tokenizer.json
python semantic39.py ../work/semantic39
~~~

The encoder runs with ONNX Runtime on CPU using batches of 16. Quantized inference can be sensitive to batch composition and platform. Two local runs produced byte-identical result files.
