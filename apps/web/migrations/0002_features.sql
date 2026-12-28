CREATE TABLE `catch_post` (
	`id` text PRIMARY KEY NOT NULL,
	`spot_id` text NOT NULL,
	`user_id` text NOT NULL,
	`caught_on` text NOT NULL,
	`species` text,
	`size_text` text,
	`count` integer,
	`body` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hidden_at` integer,
	`hidden_by` text,
	FOREIGN KEY (`spot_id`) REFERENCES `spot`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`hidden_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `catch_post_created_idx` ON `catch_post` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `catch_post_spot_created_idx` ON `catch_post` (`spot_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `catch_post_user_idx` ON `catch_post` (`user_id`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`user_id` text NOT NULL,
	`action` text NOT NULL,
	`day` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `action`, `day`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `report` (
	`id` text PRIMARY KEY NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`spot_id` text NOT NULL,
	`reason` text NOT NULL,
	`memo` text,
	`status` text DEFAULT 'open' NOT NULL,
	`reporter_id` text,
	`created_at` integer NOT NULL,
	`handled_at` integer,
	`handled_by` text,
	FOREIGN KEY (`spot_id`) REFERENCES `spot`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reporter_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`handled_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `report_created_idx` ON `report` (`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `spot` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`fee_status` text DEFAULT 'unknown' NOT NULL,
	`fee_note` text,
	`fee_source` text,
	`fee_source_note` text,
	`fee_source_url` text,
	`fee_checked_on` text,
	`fee_updated_by` text,
	`fishing_status` text DEFAULT 'unknown' NOT NULL,
	`fishing_note` text,
	`fishing_source` text,
	`fishing_source_note` text,
	`fishing_source_url` text,
	`fishing_checked_on` text,
	`fishing_updated_by` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`hidden_at` integer,
	`hidden_by` text,
	FOREIGN KEY (`fee_updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`fishing_updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`hidden_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `spot_change` (
	`id` text PRIMARY KEY NOT NULL,
	`spot_id` text NOT NULL,
	`field` text NOT NULL,
	`old_value` text,
	`new_value` text,
	`note` text,
	`changed_by` text,
	`changed_at` integer NOT NULL,
	FOREIGN KEY (`spot_id`) REFERENCES `spot`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`changed_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `spot_change_spot_changed_idx` ON `spot_change` (`spot_id`,`changed_at`,`id`);