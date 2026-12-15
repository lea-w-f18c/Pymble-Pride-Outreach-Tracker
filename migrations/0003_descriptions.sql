-- A short description for each session and each group on the Projects page.
ALTER TABLE activities ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE activity_groups ADD COLUMN description TEXT NOT NULL DEFAULT '';
