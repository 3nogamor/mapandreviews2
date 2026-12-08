const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const app = express();
const db = new DatabaseSync('reviews.db');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Create a clean reviews table with the exact columns needed
db.exec(`
  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT NOT NULL,
    rating INTEGER NOT NULL,
    disabilities TEXT,
    review_text TEXT NOT NULL,
    likes INTEGER DEFAULT 0,
    dislikes INTEGER DEFAULT 0,
    owner_tokens TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Ensure all required columns exist if an older reviews.db file is present
const existingCols = db.prepare('PRAGMA table_info(reviews)').all().map(c => c.name);
if (!existingCols.includes('rating')) db.exec('ALTER TABLE reviews ADD COLUMN rating INTEGER DEFAULT 5');
if (!existingCols.includes('likes')) db.exec('ALTER TABLE reviews ADD COLUMN likes INTEGER DEFAULT 0');
if (!existingCols.includes('dislikes')) db.exec('ALTER TABLE reviews ADD COLUMN dislikes INTEGER DEFAULT 0');
if (!existingCols.includes('owner_tokens')) db.exec('ALTER TABLE reviews ADD COLUMN owner_tokens TEXT');

function parseTokens(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [String(parsed)];
  } catch {
    return [String(raw)];
  }
}

// GET reviews for a specific location
app.get('/api/reviews/:placeId', (req, res) => {
  try {
    const stmt = db.prepare(
      'SELECT id, place_id, rating, disabilities, review_text, likes, dislikes, owner_tokens, created_at FROM reviews WHERE place_id = ? ORDER BY id DESC'
    );
    const rows = stmt.all(req.params.placeId);

    const formatted = rows.map(row => {
      const tokens = parseTokens(row.owner_tokens);
      return {
        id: row.id,
        place_id: row.place_id,
        rating: row.rating,
        disabilities: row.disabilities ? JSON.parse(row.disabilities) : [],
        review_text: row.review_text,
        likes: row.likes,
        dislikes: row.dislikes,
        created_at: row.created_at,
        has_owner: tokens.length > 0
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error('GET /api/reviews error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST a new review
app.post('/api/reviews', (req, res) => {
  try {
    const { placeId, rating, disabilities, reviewText, ownerTokens } = req.body;

    if (!placeId || !rating || !reviewText || !reviewText.trim()) {
      return res.status(400).json({ error: 'Place ID, star rating, and review text are required.' });
    }

    const tokensArray = Array.isArray(ownerTokens)
      ? ownerTokens
      : ownerTokens
      ? [ownerTokens]
      : [];

    const stmt = db.prepare(
      'INSERT INTO reviews (place_id, rating, disabilities, review_text, owner_tokens) VALUES (?, ?, ?, ?, ?)'
    );
    const result = stmt.run(
      placeId,
      Number(rating),
      JSON.stringify(disabilities || []),
      reviewText.trim(),
      JSON.stringify(tokensArray)
    );

    res.status(201).json({ id: Number(result.lastInsertRowid) });
  } catch (err) {
    console.error('POST /api/reviews error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST to add an extra owner token to an existing review
app.post('/api/reviews/:id/tokens', (req, res) => {
  try {
    const reviewId = Number(req.params.id);
    const { newToken } = req.body;

    if (!newToken) return res.status(400).json({ error: 'newToken is required.' });

    const review = db.prepare('SELECT owner_tokens FROM reviews WHERE id = ?').get(reviewId);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const tokens = parseTokens(review.owner_tokens);
    if (!tokens.includes(newToken)) {
      tokens.push(newToken);
      db.prepare('UPDATE reviews SET owner_tokens = ? WHERE id = ?').run(JSON.stringify(tokens), reviewId);
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a helpful / not helpful vote
app.post('/api/reviews/:id/vote', (req, res) => {
  try {
    const { type } = req.body;
    const reviewId = Number(req.params.id);

    if (type === 'like') {
      db.prepare('UPDATE reviews SET likes = COALESCE(likes, 0) + 1 WHERE id = ?').run(reviewId);
    } else if (type === 'dislike') {
      db.prepare('UPDATE reviews SET dislikes = COALESCE(dislikes, 0) + 1 WHERE id = ?').run(reviewId);
    } else {
      return res.status(400).json({ error: 'Invalid vote type.' });
    }

    const updated = db.prepare('SELECT likes, dislikes FROM reviews WHERE id = ?').get(reviewId);
    res.json(updated);
  } catch (err) {
    console.error('POST /vote error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST to delete a review
app.post('/api/reviews/:id/delete', (req, res) => {
  try {
    const reviewId = Number(req.params.id);
    const { ownerTokens } = req.body || {};

    const review = db.prepare('SELECT owner_tokens FROM reviews WHERE id = ?').get(reviewId);
    if (!review) {
      return res.status(404).json({ error: 'Review not found.' });
    }

    const allowedTokens = parseTokens(review.owner_tokens);
    const providedTokens = Array.isArray(ownerTokens)
      ? ownerTokens
      : ownerTokens
      ? [ownerTokens]
      : [];

    const isAuthorized =
      allowedTokens.length === 0 ||
      providedTokens.some(token => allowedTokens.includes(token));

    if (!isAuthorized) {
      return res.status(403).json({ error: 'You do not have a valid owner token for this review.' });
    }

    db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
    res.json({ deleted: true });
  } catch (err) {
    console.error('DELETE error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});