import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template, request
from scipy import sparse
from sklearn.metrics.pairwise import cosine_similarity
from nlp_utils import clean_review
import os, json, urllib.parse, urllib.request

POSITIVE_THRESHOLD = 0.70
NEGATIVE_THRESHOLD = 0.30

TMDB_API_KEY = os.environ.get("TMDB_API_KEY", "")
_poster_cache = {}

def poster_url(title, year=None):
    """TMDB poster URL for a film, or "" if none is found.
    Empty is fine: the card keeps its gradient fallback."""
    if not TMDB_API_KEY:
        return ""
    key = (title, str(year))
    if key in _poster_cache:
        return _poster_cache[key]
    url = ""
    try:
        params = {"api_key": TMDB_API_KEY, "query": title}
        try:
            params["year"] = int(year)
        except (TypeError, ValueError):
            pass  # no year in the data -> search by title only
        api = "https://api.themoviedb.org/3/search/movie?" + urllib.parse.urlencode(params)
        with urllib.request.urlopen(api, timeout=3) as resp:
            results = json.load(resp).get("results", [])
        if results and results[0].get("poster_path"):
            url = "https://image.tmdb.org/t/p/w500" + results[0]["poster_path"]
    except Exception:
        url = "" 
    _poster_cache[key] = url
    return url



app = Flask(__name__)

# Load artifacts once at startup
tfidf_matrix = sparse.load_npz("artifacts/tfidf_matrix.npz")
movies = pd.read_csv("artifacts/movies_meta.csv")
movies["year"] = pd.to_datetime(movies["release_date"], errors="coerce").dt.year
gate_model = joblib.load("artifacts/gate_model.joblib")

candidate_mask = movies["candidate"].values
title_to_index = pd.Series(movies.index, index=movies["title"])
lower_to_title = {t.lower(): t for t in movies["title"]}


def resolve_title(raw):
    """Match a typed title case-insensitively; return the real title or None."""
    return lower_to_title.get((raw or "").strip().lower())

def recommend(title, n=5, genres=None, year_from=None, year_to=None,
              min_rating=None, sort="similarity"):
    idx = title_to_index[title]
    sims = cosine_similarity(tfidf_matrix[idx], tfidf_matrix).ravel()
    sims[idx] = -1
    sims[~candidate_mask] = -1
    order = np.argsort(sims)[::-1]

    # For rating/newest sorting, first collect a bigger pool of similar films
    pool_size = n if sort == "similarity" else n * 3
    selected = []
    for i in order:
        if len(selected) >= pool_size:
            break
        if sims[i] < 0:
            continue
        movie_genres = [g.strip() for g in str(movies.loc[i, "genres"]).split(",")]
        if genres and not set(genres).intersection(movie_genres):
            continue
        year = movies.loc[i, "year"]
        if year_from and (pd.isna(year) or year < year_from):
            continue
        if year_to and (pd.isna(year) or year > year_to):
            continue
        if min_rating and float(movies.loc[i, "vote_average"]) < min_rating:
            continue
        selected.append(i)

    if sort == "rating":
        selected.sort(key=lambda i: float(movies.loc[i, "vote_average"]), reverse=True)
    elif sort == "newest":
        selected.sort(key=lambda i: 0 if pd.isna(movies.loc[i, "year"])
                      else movies.loc[i, "year"], reverse=True)

    return [
        {
            "title": movies.loc[i, "title"],
            "genres": movies.loc[i, "genres"],
            "rating": round(float(movies.loc[i, "vote_average"]), 1),
            "similarity": round(float(sims[i]), 3),
            "year": None if pd.isna(movies.loc[i, "year"]) else int(movies.loc[i, "year"]),
            "overview": "" if pd.isna(movies.loc[i, "overview"])
                        else str(movies.loc[i, "overview"]).strip(),
            "poster": poster_url(movies.loc[i, "title"], int(movies.loc[i, "year"]) if pd.notna(movies.loc[i, "year"]) else None),
        }
        for i in selected[:n]
    ]

def classify_review(text):
    """Return (label, probability_of_positive) for a raw review."""
    prob = float(gate_model.predict_proba([clean_review(text)])[0][1])
    if prob >= POSITIVE_THRESHOLD:
        return "Positive", prob
    if prob <= NEGATIVE_THRESHOLD:
        return "Negative", prob
    return "Neutral", prob


@app.route("/")
def index():
    return render_template("index.html", titles=sorted(movies["title"].tolist()))

@app.route("/api/recommend", methods=["POST"])
def api_recommend():
    data = request.get_json(silent=True) or {}
    title = resolve_title(data.get("title"))
    if title is None:
        return jsonify({"error": "Movie not found. Pick one from the suggestions."}), 404

    def to_int(value):
        try:
            return int(value)
        except (TypeError, ValueError):
            return None

    n = to_int(data.get("n")) or 5
    if n not in (5, 10, 15):
        n = 5

    recommendations = recommend(
        title,
        n=n,
        genres=data.get("genres") or None,
        year_from=to_int(data.get("year_from")),
        year_to=to_int(data.get("year_to")),
        min_rating=data.get("min_rating") or None,
        sort=data.get("sort") or "similarity",
    )
    return jsonify({"title": title, "recommendations": recommendations})


@app.route("/api/review", methods=["POST"])
def api_review():
    data = request.get_json() or {}
    title = resolve_title(data.get("title"))
    review = data.get("review", "").strip()

    if title is None:
        return jsonify({"error": "Please pick a valid movie first."}), 404
    if not review:
        return jsonify({"error": "Please write a review first."}), 400

    label, prob = classify_review(review)
    decisions = {
        "Positive": f"RECOMMEND '{title}'. Similar movies you may like:",
        "Negative": f"DO NOT RECOMMEND '{title}'.",
        "Neutral": f"MAYBE WATCH '{title}'. Some alternatives:",
    }
    return jsonify({
        "sentiment": label,
        "probability": round(prob, 2),
        "decision": decisions[label],
        "recommendations": [] if label == "Negative" else recommend(title),
    })

if __name__ == "__main__":
    app.run(debug=True)