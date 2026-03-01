
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.preprocessing import LabelEncoder
import pickle
import sys
import os

dataset_path = sys.argv[1] if len(sys.argv) > 1 else "uploads/data.csv"
model_dir = "models"
os.makedirs(model_dir, exist_ok=True)


data = pd.read_csv(dataset_path, on_bad_lines='skip')
texts = data['text'].astype(str).tolist()
labels = data['label'].tolist()


le = LabelEncoder()
y_encoded = le.fit_transform(labels)


X_train, X_test, y_train, y_test = train_test_split(
    texts, y_encoded, test_size=0.2, random_state=42
)


vectorizer = CountVectorizer()
X_train_vec = vectorizer.fit_transform(X_train)
X_test_vec = vectorizer.transform(X_test)


model = LogisticRegression(max_iter=1000)
model.fit(X_train_vec, y_train)


y_pred = model.predict(X_test_vec)
acc = accuracy_score(y_test, y_pred)
print(f"[INFO] Training complete. Accuracy: {acc:.4f}")


with open(os.path.join(model_dir, "model.pkl"), "wb") as f:
    pickle.dump((vectorizer, model, le), f)

print(f"[INFO] Model saved to {os.path.join(model_dir, 'model.pkl')}")
