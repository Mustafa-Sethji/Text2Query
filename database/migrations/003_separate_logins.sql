-- Existing references follow the rename, preserving access to each workspace.
RENAME TABLE users TO accounts;

CREATE TABLE users (
 id INT PRIMARY KEY,
 name VARCHAR(90) NOT NULL,
 email VARCHAR(255) NOT NULL UNIQUE,
 passwordHash VARCHAR(255) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 version INT NOT NULL DEFAULT 0,
 createdAt DATETIME NOT NULL,
 updatedAt DATETIME NOT NULL,
 FOREIGN KEY (id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE TABLE admins LIKE users;
-- MySQL CREATE TABLE LIKE does not copy foreign keys.
ALTER TABLE admins ADD FOREIGN KEY (id) REFERENCES accounts(id) ON DELETE CASCADE;

INSERT INTO users (id, name, email, passwordHash, active, version, createdAt, updatedAt)
 SELECT id, name, email, passwordHash, active, version, createdAt, updatedAt
 FROM accounts WHERE role = 'user' OR role IS NULL;

INSERT INTO admins (id, name, email, passwordHash, active, version, createdAt, updatedAt)
 SELECT id, name, email, passwordHash, active, version, createdAt, updatedAt
 FROM accounts WHERE role = 'admin';

-- Keep only the shared ID allocator and original timestamps for workspace ownership.
ALTER TABLE accounts
 DROP COLUMN name, DROP COLUMN email, DROP COLUMN passwordHash,
 DROP COLUMN role, DROP COLUMN active, DROP COLUMN version;
