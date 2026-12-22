ALTER TABLE `debts` ADD `due_date` integer;--> statement-breakpoint
ALTER TABLE `debts` ADD `carried_to` integer REFERENCES debts(id) ON DELETE set null;