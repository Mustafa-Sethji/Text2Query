ALTER TABLE recent_databases ADD COLUMN conversationId CHAR(36);
ALTER TABLE query_history
 ADD COLUMN memoryKey VARCHAR(50),
 ADD INDEX conversation_history (userId, schemaId, memoryKey, id);
