import re

import nltk
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer

nltk.download("stopwords", quiet=True)
nltk.download("wordnet", quiet=True)

NEGATIONS = {"not", "no", "nor", "never", "n't", "against"}
STOP_WORDS = set(stopwords.words("english")) - NEGATIONS
LEMMATIZER = WordNetLemmatizer()


def clean_review(text):
    """HTML/punctuation cleaning -> lowercase -> tokenize -> stopwords -> lemmatize."""
    text = re.sub(r"<.*?>", " ", text)
    text = text.lower()
    text = re.sub(r"n't\b", " not", text)
    text = re.sub(r"[^a-z\s]", " ", text)
    tokens = [t for t in text.split() if t not in STOP_WORDS and len(t) > 1]
    return " ".join(LEMMATIZER.lemmatize(t) for t in tokens)