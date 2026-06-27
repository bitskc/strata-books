-- Add a curated "collection" grouping to books so sets of titles can be
-- surfaced together in other apps. Used by the Haven integration to expose the
-- early-church public-domain texts (Didache, Shepherd of Hermas, etc.) via the
-- public /api/haven/catalog endpoint. Null = ungrouped standalone book.
ALTER TABLE books ADD COLUMN IF NOT EXISTS collection varchar(100);

CREATE INDEX IF NOT EXISTS books_collection_idx ON books (collection);
