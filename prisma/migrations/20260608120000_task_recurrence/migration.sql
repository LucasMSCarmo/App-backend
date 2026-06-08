ALTER TABLE "Task" ADD COLUMN "recurrenceType" TEXT NOT NULL DEFAULT 'none';
ALTER TABLE "Task" ADD COLUMN "recurrenceWeekdays" TEXT;
