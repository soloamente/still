-- One Steam account links to at most one Sense account (Steam sign-in looks the user up by steam_id).
CREATE UNIQUE INDEX IF NOT EXISTS "patron_steam_connection_steam_id_unique" ON "patron_steam_connection" USING btree ("steam_id");
