CREATE TABLE `records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`parent_id` integer,
	`transaction_id` integer,
	`amount` integer DEFAULT 0 NOT NULL,
	`date` integer NOT NULL,
	`data` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `transactions` ADD `fee` integer;--> statement-breakpoint
ALTER TABLE `transfers` ADD `fee_transaction_id` integer REFERENCES transactions(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `wallets` ADD `sms_balance` integer;