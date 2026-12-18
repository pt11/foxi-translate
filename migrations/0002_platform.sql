-- Which app a chat is on: 'line' or 'telegram' (Telegram chat ids are stored as "tg:<id>" before hashing).
ALTER TABLE chats ADD COLUMN platform TEXT NOT NULL DEFAULT 'line';
