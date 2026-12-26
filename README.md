# CineMatch — Movie Recommendation System

**Students:** Syed Aahid Ali and Muhammad Muzammil Khan
**Course:** Generative AI — Bano Qabil

CineMatch recommends movies similar to one you like, and uses the sentiment of your review to decide whether to suggest them.

## How it works

- **Recommendations:** Each movie's genres and overview are converted into TF-IDF vectors. Cosine similarity finds the closest matches and ranks them.
- **Sentiment gate:** A sentiment model estimates how positive your review is. At 0.70 or above it recommends similar movies, at 0.30 or below it does not, and in between it shows alternatives with a "maybe" verdict.
- **Filters:** Genre, release year, minimum rating, Top 5 / 10 / 15 results, and sorting by similarity, rating, or newest.
- **Posters (optional):** If a TMDB API key is provided, recommendation cards show real movie posters. Without a key, cards use a gradient fallback and everything else works the same.

## Project structure

```text
MovieRecoSystem/
├── app.py                  # Flask backend
├── nlp_utils.py            # Review text cleaning
├── MovieRecoSystem.ipynb   # Data preparation and model training
├── requirements.txt
├── templates/index.html
├── static/
│   ├── css/style.css
│   ├── js/app.js
│   └── videos/             # Scroll-driven background video
└── artifacts/              # Trained model, movie data, TF-IDF matrix
```

## How to run

```bash
pip install -r requirements.txt
python app.py
```

Then open `http://127.0.0.1:5000` in your browser.

To enable posters, set your own TMDB API key before starting (PowerShell):

```powershell
$env:TMDB_API_KEY = "your-key-here"
python app.py
```

The key is read from the environment only — it is not stored in the code or the submission.

## Technologies

Python, Flask, scikit-learn, pandas, NumPy, SciPy, NLTK, HTML, CSS, JavaScript.
