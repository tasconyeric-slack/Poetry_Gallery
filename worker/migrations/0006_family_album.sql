CREATE TABLE IF NOT EXISTS family_photos (digest TEXT PRIMARY KEY, jpeg TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS family_albums (poem_id TEXT NOT NULL, version INTEGER NOT NULL, photos TEXT NOT NULL, PRIMARY KEY(poem_id, version));
