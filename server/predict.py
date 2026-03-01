

import sys
import json
import pickle
import os
import traceback
import warnings

from sklearn.exceptions import InconsistentVersionWarning


warnings.filterwarnings("ignore", category=UserWarning)
warnings.filterwarnings("ignore", category=InconsistentVersionWarning)

def eprint(*args, **kwargs):
    print(*args, file=sys.stderr, **kwargs)


if len(sys.argv) < 3:
    eprint("Usage: python predict.py <model_path> '<json_input>'")
    sys.exit(1)

model_path = sys.argv[1]

try:
    input_data = json.loads(sys.argv[2])
    if not isinstance(input_data, list) or not all("text" in item for item in input_data):
        raise ValueError("Input JSON must be a list of objects with a 'text' key")
except Exception as e:
    eprint(f" Error parsing input JSON: {e}")
    sys.exit(1)

eprint(" Prediction request received")
eprint(f" Number of texts to predict: {len(input_data)}")


if not os.path.exists(model_path):
    eprint(f" Model file not found: {model_path}")
    sys.exit(1)

try:
    with open(model_path, "rb") as f:
        vectorizer, model, le = pickle.load(f)
except Exception as e:
    eprint(f" Failed to load model: {e}")
    sys.exit(1)


try:
    texts = [item["text"] for item in input_data]
    eprint(f" Transforming {len(texts)} texts...")
    X_vec = vectorizer.transform(texts)

    eprint(" Running model prediction...")
    preds = model.predict(X_vec)

    eprint(" Mapping predictions to labels...")
    labels = le.inverse_transform(preds)

   
    output = {"predictions": labels.tolist()}
    print(json.dumps(output))
    eprint(" Prediction completed successfully")

except Exception as e:
    eprint(f" Python error during prediction: {e}")
    traceback.print_exc(file=sys.stderr)
    sys.exit(1)
