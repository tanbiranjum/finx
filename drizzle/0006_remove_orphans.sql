-- Foreign keys were not enforced before, so deleting a wallet, person or debt
-- left its rows behind. Finish those deletes. Parents first, so the later
-- statements also catch rows that lose their parent here.
DELETE FROM `debts` WHERE `person_id` NOT IN (SELECT `id` FROM `persons`);--> statement-breakpoint
DELETE FROM `debt_payments` WHERE `debt_id` NOT IN (SELECT `id` FROM `debts`);--> statement-breakpoint
DELETE FROM `transactions` WHERE `wallet_id` NOT IN (SELECT `id` FROM `wallets`);--> statement-breakpoint
DELETE FROM `transfers` WHERE `from_wallet_id` NOT IN (SELECT `id` FROM `wallets`) OR `to_wallet_id` NOT IN (SELECT `id` FROM `wallets`);--> statement-breakpoint
DELETE FROM `recurring` WHERE `wallet_id` NOT IN (SELECT `id` FROM `wallets`);--> statement-breakpoint
UPDATE `debts` SET `wallet_id` = NULL WHERE `wallet_id` NOT IN (SELECT `id` FROM `wallets`);--> statement-breakpoint
UPDATE `debt_payments` SET `wallet_id` = NULL WHERE `wallet_id` NOT IN (SELECT `id` FROM `wallets`);
